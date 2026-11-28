"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { dismissHomeScreenPromptAction } from "@/app/(app)/settings/actions";
import { useInstalled } from "./HomeScreenHelp";

// Also kept on this device, so a page the service worker saved before the peek was closed doesn't bring it back.
const DISMISSED_KEY = "bookbox:home-screen-prompt-dismissed";
const TOAST_MS = 6000;
const LEAVE_MS = 220;
// How far up (px), or how fast (px/ms), a swipe has to go to send it away rather than spring back.
const SWIPE_DISTANCE = 36;
const SWIPE_SPEED = 0.5;

const dismissedHere = () => {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
};
const noSubscribe = () => () => {};

function remember() {
  try {
    localStorage.setItem(DISMISSED_KEY, "1");
  } catch {}
  // Offline, it's saved here only, and the next visit online asks the server once more.
  dismissHomeScreenPromptAction().catch(() => {});
}

/**
 * Once, the next time BookBox opens in a browser: a peek from the top of the screen offering to add it to the home
 * screen, linking to the steps (/home-screen). Swiping it up (or Escape) saves that with the library so it never comes
 * back, and a note says the steps are in Settings. Never shown once BookBox is on the home screen.
 */
export function HomeScreenPrompt() {
  const installed = useInstalled();
  // The server can't know, so it sends nothing and the peek arrives once the page has loaded.
  const dismissed = useSyncExternalStore(noSubscribe, dismissedHere, () => true);
  const [stage, setStage] = useState<"peek" | "leaving" | "toast" | "done">("peek");
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  // Chrome on Android can tell that BookBox is on the home screen even in a browser tab (see related_applications in
  // manifest.ts). Null until it has answered; other browsers answer no straight away.
  const [onHomeScreen, setOnHomeScreen] = useState<boolean | null>(null);

  useEffect(() => {
    const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> };
    Promise.resolve(nav.getInstalledRelatedApps?.() ?? [])
      .then((apps) => setOnHomeScreen(apps.length > 0))
      .catch(() => setOnHomeScreen(false));
  }, []);

  // Already on the home screen: never offer it, here or in a browser tab later (it's saved with the library, and
  // Safari can't tell otherwise). Opening BookBox from the home screen once is enough.
  useEffect(() => {
    if (!dismissed && (installed || onHomeScreen)) remember();
  }, [dismissed, installed, onHomeScreen]);

  // With the × gone, Escape closes it too, for a keyboard.
  useEffect(() => {
    if (stage !== "peek" || dismissed || installed || onHomeScreen !== false) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const drag = useRef<{ y: number; t: number; moved: boolean } | null>(null);

  useEffect(() => {
    if (stage === "leaving") {
      const t = setTimeout(() => setStage("toast"), LEAVE_MS);
      return () => clearTimeout(t);
    }
    if (stage === "toast") {
      const t = setTimeout(() => setStage("done"), TOAST_MS);
      return () => clearTimeout(t);
    }
  }, [stage]);

  function close() {
    remember();
    setStage("leaving");
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    drag.current = { y: e.clientY, t: e.timeStamp, moved: false };
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dy) < 6) return;
    if (!d.moved) {
      // Only once it's a swipe, so a tap still reaches the link.
      d.moved = true;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    // Up freely; down only a little, to feel it held in place.
    setDragY(dy < 0 ? dy : dy * 0.2);
  }
  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    setDragging(false);
    const dy = e.clientY - d.y;
    const speed = dy / Math.max(1, e.timeStamp - d.t);
    if (dy < -SWIPE_DISTANCE || speed < -SWIPE_SPEED) close();
    else setDragY(0);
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
  if (installed || dismissed || onHomeScreen !== false) return null;

  const leaving = stage === "leaving";
  return (
    <section
      aria-label="Add BookBox to your home screen"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))] motion-safe:animate-[peek-in_450ms_cubic-bezier(0.2,0.9,0.3,1)_600ms_backwards] md:left-56"
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{
          transform: leaving ? "translateY(calc(-100% - 2rem))" : `translateY(${dragY}px)`,
          opacity: leaving ? 0 : 1,
          transition: dragging ? "none" : `transform ${LEAVE_MS}ms ease-out, opacity ${LEAVE_MS}ms ease-out`,
        }}
        className="card pointer-events-auto relative flex w-full max-w-md touch-none items-center gap-3 px-3 pt-2.5 pb-3.5 shadow-xl shadow-shadow select-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static icon */}
        <img src="/icons/icon-192.png" alt="" width={36} height={36} className="size-9 shrink-0 rounded-[0.55rem]" draggable={false} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug">Add to home screen</p>
          <Link
            href="/home-screen"
            onClick={() => {
              remember();
              setStage("done");
            }}
            className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
          >
            Show me <span aria-hidden>→</span>
          </Link>
        </div>
        {/* A handle, to say it can be swiped away. */}
        <span className="absolute bottom-1 left-1/2 h-1 w-8 -translate-x-1/2 rounded-full bg-line" aria-hidden />
      </div>
    </section>
  );
}
