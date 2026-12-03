// Guest-only layout and keyboard smoke against a running local Sledge frontend.
// No wallet signatures, authentication credentials, or real transactions.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = process.env.B4_UI_ORIGIN ?? "http://localhost:3200";
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.B4_CHROMIUM_PATH || undefined,
});
try {
  for (const width of [320, 375, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.goto(origin);
    await page.getByRole("heading", { name: /Big calls/ }).waitFor();
    const login = page
      .getByRole("button", { name: "Sign in", exact: true })
      .filter({ visible: true })
      .first();
    await login.waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      `Page overflow at ${width}px`,
    );
    await login.focus();
    await login.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Welcome to Sledge" });
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.ok(
      await login.evaluate((el) => el === document.activeElement),
      `Dialog did not return focus at ${width}px`,
    );
    await page.close();
    console.log(
      `B4 guest layout, dialog label and Escape focus passed at ${width}px`,
    );
  }
} finally {
  await browser.close();
}
