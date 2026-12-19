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
    const page = await browser.newPage({ colorScheme: process.env.SLEDGE_QA_THEME || "light", viewport: { width, height: 850 } });
    await page.goto(origin + "/app", { waitUntil: "domcontentloaded" });
    await page.getByRole("navigation", { name: "Main navigation" }).waitFor();
    const login = page
      .getByRole("button", { name: "Sign in", exact: true })
      .and(page.locator("button:enabled"))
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
    await page.goto(new URL("/#/discover", origin).href);
    await page.getByRole("heading", { name: "Find your people." }).waitFor();
    const openMenu = page.getByRole("button", { name: "Open menu" });
    if (await openMenu.isVisible()) {
      await openMenu.press("Enter");
      await page.waitForFunction(() => !!document.activeElement?.closest("#sledge-navigation"));
      assert.equal(await openMenu.getAttribute("aria-expanded"), "true");
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-controls") === "sledge-navigation");
      assert.equal(await openMenu.getAttribute("aria-expanded"), "false");
    }
    // Browser Back should close the sheet while changing routes, just like in-app navigation.
    await login.press("Enter");
    await dialog.waitFor();
    await page.goBack();
    await dialog.waitFor({ state: "hidden" });
    await page.locator('.product-tabs button[aria-current="page"]').filter({ hasText: "Explore" }).waitFor();
    await page.close();
    console.log(
      `Guest layout, dialog focus and mobile menu keyboard checks passed at ${width}px`,
    );
  }
} finally {
  await browser.close();
}
