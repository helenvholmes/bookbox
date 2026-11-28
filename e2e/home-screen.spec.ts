import path from "node:path";
import { createClient } from "@libsql/client";
import { expect, test, type Page } from "./test";

test.use({ homeScreenPrompt: "keep" });

/** Forgets that the peek was closed: another test may have closed it, as the tests share one library (see serve.mjs). */
async function showPromptAgain() {
  const library = createClient({ url: `file:${path.join(__dirname, ".data", "bookbox.db")}` });
  // The app makes the table when it first opens the library, which may not have happened yet.
  await library.execute("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  await library.execute("DELETE FROM settings WHERE key = 'home_screen_prompt_dismissed'");
  library.close();
}

const peekOf = (page: Page) => page.getByRole("region", { name: "Add BookBox to your home screen" });

test("offers to add BookBox to the home screen once, then points to Settings", async ({ page }) => {
  await showPromptAgain();
  await page.goto("/library");
  const peek = peekOf(page);
  await expect(peek).toBeVisible();

  await peek.getByRole("button", { name: "Close" }).click();
  await expect(peek).toBeHidden();
  const toast = page.getByRole("status").filter({ hasText: "Changed your mind?" });
  await expect(toast).toBeVisible();
  // It goes by itself.
  await expect(toast).toBeHidden({ timeout: 10_000 });

  // Saved with the library, so not again here, nor in a browser with nothing saved on it: the page comes without it.
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(1500); // past the moment it would arrive
  await expect(peek).toHaveCount(0);
});

test("swiping the peek up closes it, and the note's link opens the steps in Settings", async ({ page }) => {
  await showPromptAgain();
  await page.goto("/library");
  const peek = peekOf(page);
  await expect(peek).toBeVisible();
  await page.waitForTimeout(1200); // let it finish dropping in

  const box = (await peek.getByText("Opens like an app").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const dy of [10, 25, 45, 70]) await page.mouse.move(x, y - dy);
  await page.mouse.up();
  await expect(peek).toBeHidden();

  await page.getByRole("status").getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings#home-screen$/);
  await expect(page.getByRole("heading", { name: "Home screen" })).toBeVisible();
});

test("the peek's Show me opens the steps", async ({ page }) => {
  await showPromptAgain();
  await page.goto("/library");
  await peekOf(page).getByRole("link", { name: "Show me" }).click();
  await expect(page).toHaveURL(/\/home-screen$/);
  await expect(page.getByRole("heading", { name: "Add BookBox to your home screen" })).toBeVisible();
  await expect(page.getByText("Add to Home Screen", { exact: true })).toBeVisible();
  await expect(peekOf(page)).toHaveCount(0);
});
