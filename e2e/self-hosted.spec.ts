import { expect, test } from "./test";

test("a self-hosted copy opens on sign-in, and the first sign-in opens the library", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();

  await page.getByLabel("Email").fill("katie@example.com");
  await page.getByLabel("Password").fill("e2e-self-hosted-passphrase");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/library/);
});
