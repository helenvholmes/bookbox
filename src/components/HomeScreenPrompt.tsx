"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { dismissHomeScreenPromptAction } from "@/app/(app)/settings/actions";
import { HomeScreenSteps, useInstalled } from "./HomeScreenHelp";

// Also kept on this device, so a page the service worker saved before the popup was closed doesn't bring it back.
const DISMISSED_KEY = "bookbox:home-screen-prompt-dismissed";
const TOAST_MS = 6000;

const dismissedHere = () => {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * Once, the next time BookBox opens in a browser: how to add it to the home screen. Closing it (×, Escape or
 * the backdrop) saves that with the library so it never comes back, and a note says the steps are in Settings.
 * Not shown when BookBox is already open from the home screen.
 */
export function HomeScreenPrompt() {
  const installed = useInstalled();
  const ref = useRef<HTMLDialogElement>(null);
  const [stage, setStage] = useState<"prompt" | "toast" | "done">("prompt");

  useEffect(() => {
    const d = ref.current;
    if (d && stage === "prompt" && !installed && !dismissedHere() && !d.open) d.showModal();
  }, [installed, stage]);

  useEffect(() => {
    if (stage !== "toast") return;
    const t = setTimeout(() => setStage("done"), TOAST_MS);
    return () => clearTimeout(t);
  }, [stage]);

  function dismiss() {
    setStage("toast");
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {}
    // Offline, it's saved here only, and the next visit online asks the server once more.
    dismissHomeScreenPromptAction().catch(() => {});
  }

  if (stage === "done") return null;
  if (stage === "toast")
    return (
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 md:bottom-4 md:left-56">
        <p className="card pointer-events-auto flex items-center gap-3 px-4 py-2 text-xs text-muted shadow-xl shadow-shadow">
          <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
          <span>
            Changed your mind? The steps are in{" "}
            <Link href="/settings#home-screen" className="text-ink underline" onClick={() => setStage("done")}>
              Settings
            </Link>
            .
          </span>
        </p>
      </div>
    );

  return (
    <dialog
      ref={ref}
      onClose={dismiss}
      // A click on the backdrop (the dialog element itself, outside its content) closes it.
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      aria-labelledby="home-screen-prompt-title"
      className="m-auto max-h-[min(90dvh,40rem)] w-[min(92vw,28rem)] overflow-y-auto rounded-2xl border border-line bg-card p-0 text-ink backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      {/* Focus starts on the popup, not its × (which would show a focus ring straight away). */}
      <div autoFocus tabIndex={-1} className="space-y-4 p-6 text-sm outline-none">
        <div className="flex items-start gap-4">
          <h2 id="home-screen-prompt-title" className="display flex-1 text-2xl leading-tight">
            Add BookBox to your home screen
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="Close"
            className="-mt-1.5 -mr-2 flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-raised hover:text-ink"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <p className="text-muted">It opens like an app: full screen, straight away, and even with no signal.</p>
        <HomeScreenSteps />
        <p className="text-xs text-faint">The app keeps its own sign-in, so you&rsquo;ll sign in once more inside it.</p>
      </div>
    </dialog>
  );
}
