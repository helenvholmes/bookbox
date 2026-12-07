import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { db } from "./db";

/**
 * Preferences you change on the Settings page, kept in the database with the rest of your
 * library. (What has to exist before you can sign in, like the password and database keys, stays in
 * the host's environment variables instead.)
 */

export type Settings = {
  /** Your first name: "Hello, Samantha" in the library, "A reading list from Samantha" on share pages. Empty for neutral wording. */
  ownerName: string;
};

const DEFAULTS: Settings = { ownerName: "" };
const KEYS: Record<keyof Settings, string> = { ownerName: "owner_name" };

export const getSettings = cache(async (): Promise<Settings> => {
  const rows = (await db.prepare("SELECT key, value FROM settings").all()) as { key: string; value: string }[];
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  return {
    ownerName: byKey.get(KEYS.ownerName) ?? DEFAULTS.ownerName,
  };
});

export async function saveSettings(s: Settings) {
  const set = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  await set.run(KEYS.ownerName, s.ownerName.trim().slice(0, 60));
}

/** Your name, or null for neutral wording. */
export async function ownerName(): Promise<string | null> {
  return (await getSettings()).ownerName || null;
}

// Whether the "Add BookBox to your home screen" popup was closed. Kept apart from Settings, as the form there doesn't edit it.
const HOME_SCREEN_PROMPT = "home_screen_prompt_dismissed";

/** Whether you've closed the home-screen popup, so it's never shown again (the steps stay in Settings). */
export async function homeScreenPromptDismissed(): Promise<boolean> {
  // Rendered by the layout around every page, so without this a static page (like /authors) would
  // try to read it at build time, with no request to say whose library it is.
  await connection();
  return !!(await db.prepare("SELECT 1 FROM settings WHERE key = ?").get(HOME_SCREEN_PROMPT));
}

export async function dismissHomeScreenPrompt() {
  await db.prepare("INSERT INTO settings (key, value) VALUES (?, '1') ON CONFLICT(key) DO NOTHING").run(HOME_SCREEN_PROMPT);
}
