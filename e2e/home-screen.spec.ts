import path from "node:path";
import { createClient } from "@libsql/client";
import { expect, test } from "./test";

test.use({ homeScreenPrompt: "keep" });

/** Forgets that the popup was closed: another test may have closed it, as the tests share one library (see serve.mjs). */
async function showPromptAgain() {
  const library = createClient({ url: `file:${path.join(__dirname, ".data", "bookbox.db")}` });
  // The app makes the table when it first opens the library, which may not have happened yet.
  await library.execute("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  await library.execute("DELETE FROM settings WHERE key = 'home_screen_prompt_dismissed'");
  library.close();
}

test("shows how to add BookBox to the home screen once, then points to Settings", async ({ page }) => {
  await showPromptAgain();

  await page.goto("/library");
  const dialog = page.getByRole("dialog", { name: "Add BookBox to your home screen" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Add to Home Screen");

  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
  const toast = page.getByRole("status").filter({ hasText: "Changed your mind?" });
  await expect(toast).toBeVisible();
  // It goes by itself.
  await expect(toast).toBeHidden({ timeout: 10_000 });

  // Saved with the library, so not again here, nor in a browser with nothing saved on it: the page comes without it.
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await expect(page.locator("#home-screen-prompt-title")).toHaveCount(0);
});

test("closing it with Escape counts too, and the note's link opens the steps in Settings", async ({ page }) => {
  await showPromptAgain();

  await page.goto("/library");
  const dialog = page.getByRole("dialog", { name: "Add BookBox to your home screen" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("status").getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings#home-screen$/);
  await expect(page.getByRole("heading", { name: "Home screen" })).toBeVisible();
});
