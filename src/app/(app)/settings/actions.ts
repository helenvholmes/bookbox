"use server";

import { revalidatePath } from "next/cache";
import { notInDemo } from "@/lib/demo";
import { cleanGoodreadsBook, fetchImportedCovers, findMatches, importGoodreadsBooks, parseGoodreadsCsv, type GoodreadsBook } from "@/lib/goodreads";
import { cleanLibbyBook, type LibbyBook } from "@/lib/libby";
import { fetchLibbyCovers, importLibbyBooks } from "@/lib/libby-import";
import { dismissHomeScreenPrompt, saveSettings } from "@/lib/settings";
import { track } from "@/lib/usage";

export type SettingsState = { savedAt?: number } | null;

export async function saveSettingsAction(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  await saveSettings({ ownerName: String(fd.get("owner_name") ?? "") });
  revalidatePath("/", "layout");
  return { savedAt: Date.now() };
}

/** Closing the "Add BookBox to your home screen" popup: it isn't shown again, on any device. */
export async function dismissHomeScreenPromptAction() {
  await dismissHomeScreenPrompt();
}

const KEY = /^[A-Za-z0-9]{16,64}$/;

export type SpotifyKeysState = { error?: string } | null;

/** Saves the Spotify app's keys from Settings. */
export async function saveSpotifyKeysAction(_prev: SpotifyKeysState, fd: FormData): Promise<SpotifyKeysState> {
  notInDemo();
  const { saveSpotifyCredentials } = await import("@/lib/spotify");
  const clientId = String(fd.get("client_id") ?? "").trim();
  const clientSecret = String(fd.get("client_secret") ?? "").trim();
  if (!KEY.test(clientId) || !KEY.test(clientSecret)) return { error: "Those don’t look like Spotify keys. Copy the Client ID and Client secret from your app’s settings." };
  await saveSpotifyCredentials({ clientId, clientSecret });
  revalidatePath("/settings");
  return null;
}

/** Forgets the app's keys (and disconnects, since the connection can't be refreshed without them). */
export async function removeSpotifyKeysAction() {
  notInDemo();
  const { disconnectSpotify, saveSpotifyCredentials } = await import("@/lib/spotify");
  await disconnectSpotify();
  await saveSpotifyCredentials(null);
  revalidatePath("/", "layout");
}

export type HardcoverTokenState = { error?: string } | null;

/** Saves the Hardcover API token from Settings, after checking Hardcover takes it. */
export async function saveHardcoverTokenAction(_prev: HardcoverTokenState, fd: FormData): Promise<HardcoverTokenState> {
  notInDemo();
  const { checkHardcoverToken, saveHardcoverToken, HardcoverError } = await import("@/lib/hardcover");
  const token = String(fd.get("token") ?? "").trim();
  if (token.length < 20 || /\s/.test(token.replace(/^bearer /i, ""))) return { error: "That doesn’t look like a Hardcover token. Copy it from hardcover.app/account/api." };
  try {
    await checkHardcoverToken(token);
  } catch (e) {
    return { error: e instanceof HardcoverError ? e.message : "Couldn’t reach Hardcover to check the token. Try again in a minute." };
  }
  await saveHardcoverToken(token);
  track("connect", { service: "hardcover" });
  revalidatePath("/", "layout");
  return null;
}

export async function removeHardcoverTokenAction() {
  notInDemo();
  const { saveHardcoverToken } = await import("@/lib/hardcover");
  await saveHardcoverToken(null);
  revalidatePath("/", "layout");
}

export type LibbyConnectState = { error?: string } | null;

/** Links Libby with the code from its Copy To Another Device screen, then runs the first sync. */
export async function connectLibbyAction(_prev: LibbyConnectState, fd: FormData): Promise<LibbyConnectState> {
  notInDemo();
  const { cleanTimeZone, connectLibby, LibbyError } = await import("@/lib/libby-sync");
  const code = String(fd.get("code") ?? "").replace(/\D/g, "");
  try {
    await connectLibby(code, cleanTimeZone(fd.get("time_zone")));
    track("connect", { service: "libby" });
  } catch (e) {
    return { error: e instanceof LibbyError ? e.message : "Couldn’t connect to Libby. Try again in a minute." };
  } finally {
    revalidatePath("/", "layout");
  }
  return null;
}

export async function syncLibbyNowAction() {
  notInDemo();
  const { syncLibby } = await import("@/lib/libby-sync");
  await syncLibby({ force: true }).catch(() => {}); // the error is saved and shown in Settings
  revalidatePath("/", "layout");
}

export async function disconnectLibbyAction() {
  notInDemo();
  const { disconnectLibby } = await import("@/lib/libby-sync");
  await disconnectLibby();
  revalidatePath("/", "layout");
}

// API keys for other apps (see src/lib/api-keys.ts).

export type ApiKeyState = { key?: string; name?: string; error?: string } | null;

/** Makes a key and hands it back once, to copy into the app. */
export async function createApiKeyAction(_prev: ApiKeyState, fd: FormData): Promise<ApiKeyState> {
  notInDemo();
  const { createApiKey, parseOrigins } = await import("@/lib/api-keys");
  const name = String(fd.get("name") ?? "").trim().slice(0, 60);
  if (!name) return { error: "Name the key after the app that will use it, like “Scriptable widget”." };
  const parsed = parseOrigins(String(fd.get("origins") ?? ""));
  if ("error" in parsed) return { error: parsed.error };
  const key = await createApiKey(name, parsed.origins);
  track("api_key", {});
  revalidatePath("/settings");
  return { key, name };
}

export type ApiKeyOriginsState = { error?: string; savedAt?: number } | null;

export async function saveApiKeyOriginsAction(_prev: ApiKeyOriginsState, fd: FormData): Promise<ApiKeyOriginsState> {
  notInDemo();
  const { parseOrigins, setApiKeyOrigins } = await import("@/lib/api-keys");
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id)) return { error: "That key is gone." };
  const parsed = parseOrigins(String(fd.get("origins") ?? ""));
  if ("error" in parsed) return { error: parsed.error };
  await setApiKeyOrigins(id, parsed.origins);
  revalidatePath("/settings");
  return { savedAt: Date.now() };
}

export async function deleteApiKeyAction(fd: FormData) {
  notInDemo();
  const { deleteApiKey } = await import("@/lib/api-keys");
  const id = Number(fd.get("id"));
  if (Number.isInteger(id)) await deleteApiKey(id);
  revalidatePath("/settings");
}

// Goodreads import (see src/lib/goodreads.ts). The browser drives it a batch at a time.

export async function previewGoodreadsAction(csv: string): Promise<{ books?: GoodreadsBook[]; error?: string }> {
  notInDemo();
  if (typeof csv !== "string" || csv.length > 9_000_000) return { error: "That file is too big." };
  const parsed = parseGoodreadsCsv(csv);
  if (typeof parsed === "string") return { error: parsed };
  if (!parsed.length) return { error: "There are no books in that file." };
  const matched = await findMatches(parsed);
  track("import_preview", { source: "goodreads", books: matched.length });
  return { books: matched };
}

export async function importGoodreadsAction(books: unknown[]): Promise<{ id: number; isbn13: string | null }[]> {
  notInDemo();
  const clean = (Array.isArray(books) ? books.slice(0, 50) : []).map(cleanGoodreadsBook).filter((b): b is GoodreadsBook => b !== null);
  const added = await importGoodreadsBooks(clean);
  track("import", { source: "goodreads", books: added.length });
  return added;
}

export async function goodreadsCoversAction(books: { id: number; isbn13: string }[]): Promise<number> {
  notInDemo();
  const clean = (Array.isArray(books) ? books.slice(0, 12) : []).filter((b) => Number.isInteger(b?.id) && typeof b.isbn13 === "string" && /^97[89]\d{10}$/.test(b.isbn13));
  return fetchImportedCovers(clean);
}

export async function finishImportAction() {
  notInDemo();
  revalidatePath("/", "layout");
}

// Libby import (see src/lib/libby.ts). The browser reads the file; these check and add the books.

export async function previewLibbyAction(books: unknown[]): Promise<{ books?: LibbyBook[]; error?: string }> {
  notInDemo();
  if (!Array.isArray(books) || books.length > 20_000) return { error: "That file is too big." };
  const clean = books.map(cleanLibbyBook).filter((b): b is LibbyBook => b !== null);
  if (!clean.length) return { error: "There are no books in that file." };
  const matched = await findMatches(clean);
  track("import_preview", { source: "libby", books: matched.length });
  return { books: matched };
}

export async function importLibbyAction(books: unknown[]): Promise<{ id: number; isbn13: string | null; coverUrl: string | null }[]> {
  notInDemo();
  const clean = (Array.isArray(books) ? books.slice(0, 50) : []).map(cleanLibbyBook).filter((b): b is LibbyBook => b !== null);
  const added = await importLibbyBooks(clean);
  track("import", { source: "libby", books: added.length });
  return added;
}

export async function libbyCoversAction(books: { id: number; isbn13: string | null; coverUrl: string | null }[]): Promise<number> {
  notInDemo();
  const clean = (Array.isArray(books) ? books.slice(0, 12) : [])
    .filter((b) => Number.isInteger(b?.id))
    .map((b) => ({
      id: b.id,
      isbn13: typeof b.isbn13 === "string" && /^97[89]\d{10}$/.test(b.isbn13) ? b.isbn13 : null,
      coverUrl: typeof b.coverUrl === "string" ? b.coverUrl.slice(0, 2000) : null,
    }));
  return fetchLibbyCovers(clean);
}

export type AccountState = { error?: string; savedAt?: number } | null;

/** Checks the signed-in account's current password, for changes that need it. */
async function accountWithPassword(fd: FormData) {
  const { passwordHashFor } = await import("@/lib/accounts");
  const { verifyPassword } = await import("@/lib/passwords");
  const { currentAccount } = await import("@/lib/session");
  const account = await currentAccount();
  if (!account) return { error: "You’re signed out. Sign in again to change this." };
  const hash = await passwordHashFor(account.id);
  if (!hash || !(await verifyPassword(String(fd.get("current_password") ?? ""), hash))) return { error: "Your current password isn’t right." };
  return { account };
}

export async function changeEmailAction(_prev: AccountState, fd: FormData): Promise<AccountState> {
  notInDemo();
  const { emailTaken, looksLikeEmail, setEmail } = await import("@/lib/accounts");
  const email = String(fd.get("email") ?? "").trim();
  if (!looksLikeEmail(email)) return { error: "That doesn’t look like an email address." };
  const { account, error } = await accountWithPassword(fd);
  if (!account) return { error };
  if (await emailTaken(email, account.id)) return { error: "Another account already uses that email." };
  await setEmail(account.id, email);
  revalidatePath("/settings");
  return { savedAt: Date.now() };
}

/** Changes the password, signs out every other device, and keeps this one signed in. */
export async function changePasswordAction(_prev: AccountState, fd: FormData): Promise<AccountState> {
  notInDemo();
  const { setPassword } = await import("@/lib/accounts");
  const { hashPassword, MIN_PASSWORD_LENGTH } = await import("@/lib/passwords");
  const { startSession } = await import("@/lib/session");
  const next = String(fd.get("new_password") ?? "");
  if (next.length < MIN_PASSWORD_LENGTH) return { error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  if (next !== String(fd.get("confirm_password") ?? "")) return { error: "The new passwords don’t match." };
  const { account, error } = await accountWithPassword(fd);
  if (!account) return { error };
  const now = Date.now();
  await setPassword(account.id, await hashPassword(next), now);
  await startSession(account.id, now);
  return { savedAt: now };
}

/** Turns usage sharing on or off for the signed-in person (see src/lib/usage.ts). Off deletes what was recorded. */
export async function setUsageSharingAction(fd: FormData) {
  notInDemo();
  const { currentAccount } = await import("@/lib/session");
  const { canShareUsage, setSharesUsage } = await import("@/lib/usage");
  const account = await currentAccount();
  if (!canShareUsage(account)) return;
  await setSharesUsage(account.id, fd.get("share") === "on");
  // The layout adds or removes the tracker.
  revalidatePath("/", "layout");
}

export type InviteState = { error?: string; link?: string } | null;

/** The signed-in account when it owns the main library (only the owner manages invites), or null. */
async function ownerAccount() {
  const { isOwner } = await import("@/lib/accounts");
  const { currentAccount } = await import("@/lib/session");
  const account = await currentAccount();
  return account && isOwner(account) ? account : null;
}

export async function createInviteAction(_prev: InviteState, fd: FormData): Promise<InviteState> {
  notInDemo();
  const account = await ownerAccount();
  if (!account) return { error: "Only the owner of this BookBox can invite people." };
  const { createInvite } = await import("@/lib/invites");
  const { headers } = await import("next/headers");
  const code = await createInvite(account.id, String(fd.get("note") ?? ""));
  const h = await headers();
  revalidatePath("/settings");
  return { link: `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/join/${code}` };
}

export async function revokeInviteAction(fd: FormData) {
  notInDemo();
  if (!(await ownerAccount())) return;
  const { revokeInvite } = await import("@/lib/invites");
  await revokeInvite(String(fd.get("id") ?? ""));
  revalidatePath("/settings");
}
