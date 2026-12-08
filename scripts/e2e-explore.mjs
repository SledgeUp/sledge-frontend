// Browser end-to-end check of the public Explore feed (localnet + burner wallets, about 2 minutes).
// A host creates a PUBLIC group with a pool and a parlay. A signed-out visitor finds both on
// Explore, signs in from the pool card, stakes 3 on NO (joining the group in the same step), then
// opens the parlay from Explore and lands on its ticket builder inside the group.
//
//   BACKEND_ENV=../sledge-backend/packages/server/.env.localnet CHROME=... node scripts/e2e-explore.mjs
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT = new URL("../.e2e-shots/explore-", import.meta.url).pathname;
mkdirSync(new URL("../.e2e-shots/", import.meta.url).pathname, { recursive: true });
const APP = process.env.APP ?? "http://localhost:3200";
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
let n = 0;
async function person(name) {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 1100 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`[${name}] pageerror:`, e.message.slice(0, 240)));
  page.on("response", async (r) => {
    if (r.status() >= 400 && !/\/me$|\/groups$|\/wallets$|\/inbox/.test(r.url()))
      console.log(`[${name}] ${r.status()} ${r.request().method()} ${r.url().slice(0, 110)} ${(await r.text().catch(() => "")).slice(0, 200)}`);
  });
  return { ctx, page, name };
}
const shot = async (p, label) => {
  const file = `${OUT}${String(++n).padStart(2, "0")}-${p.name}-${label}.png`;
  await p.page.screenshot({ path: file });
  console.log("  shot", file.split("/").pop());
};
const dialog = (p) => p.page.locator("dialog[open]");
const log = (s) => console.log(new Date().toISOString().slice(11, 19), s);
const stamp = Date.now().toString().slice(-5);
const GROUP = `Open Nets ${stamp}`;

try {
  const host = await person("host");
  const visitor = await person("visitor");

  log("host signs in and creates a public group");
  await host.page.goto(APP + "/", { waitUntil: "networkidle" });
  await host.page.getByRole("button", { name: "Sign in" }).first().click();
  await host.page.getByRole("button", { name: /Local burner/ }).click();
  await host.page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 30000 });
  await host.page.getByRole("button", { name: "New group", exact: true }).click();
  await dialog(host).locator('input[name="name"]').fill(GROUP);
  await dialog(host).locator('textarea[name="description"]').fill("Anyone can join. Cricket calls all season.");
  await dialog(host).locator('input[name="visibility"][value="public"]').check();
  await dialog(host).getByRole("button", { name: /Create group/ }).click();
  await host.page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 20000 });
  await host.page.locator('.channel[data-channel="pools"]').click();
  await host.page.getByText("Pools · on Solana").waitFor({ timeout: 20000 });

  log("host creates a pool and a parlay in it");
  await host.page.getByRole("button", { name: "＋ New pool" }).click();
  await dialog(host).getByText("Use an optional sports template").click();
  await dialog(host).getByRole("button", { name: "Cricket · Team wins" }).click();
  await dialog(host).getByRole("button", { name: /Create pool/ }).click();
  await dialog(host).getByText("Back YES").waitFor({ timeout: 45000 });
  await dialog(host).getByRole("button", { name: "Close" }).click();
  await host.page.locator('.channel[data-channel="parlays"]').click();
  await host.page.getByRole("button", { name: "＋ New parlay" }).click();
  await dialog(host).getByLabel("Name", { exact: true }).fill("Weekend parlay");
  await dialog(host).getByText("Optional sports templates").click();
  await dialog(host).getByRole("button", { name: /Cricket · team wins/i }).click();
  await dialog(host).getByRole("button", { name: /Cricket · player 50\+/i }).click();
  await dialog(host).getByRole("button", { name: /Create parlay/ }).click();
  await dialog(host).getByText("Your ticket", { exact: true }).waitFor({ timeout: 45000 });
  await dialog(host).getByRole("button", { name: "Close" }).click();

  log("a signed-out visitor finds both on Explore");
  await visitor.page.goto(APP + "/", { waitUntil: "networkidle" });
  const poolItem = visitor.page.locator(".pm-card[data-pool-id]", { hasText: GROUP }).first();
  await poolItem.waitFor({ timeout: 30000 });
  const parlayCard = visitor.page.locator(".pm-parlay", { hasText: GROUP }).first();
  await parlayCard.waitFor({ timeout: 30000 });
  await poolItem.scrollIntoViewIfNeeded();
  await shot(visitor, "explore-signed-out");

  log("the pool card asks them to sign in; then they stake 3 on NO and join the group");
  await poolItem.locator(".pm-no").click();
  await visitor.page.getByRole("button", { name: /Local burner/ }).click();
  await visitor.page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 30000 });
  await visitor.page.waitForTimeout(1500);
  await visitor.page.locator(".pm-card[data-pool-id]", { hasText: GROUP }).first().locator(".pm-no").click();
  await dialog(visitor).getByRole("button", { name: /Stake 5\.00 on NO/ }).waitFor({ timeout: 20000 });
  await dialog(visitor).locator('input[aria-label="Amount"]').fill("3");
  await dialog(visitor).getByRole("button", { name: /Stake 3\.00 on NO/ }).click();
  await dialog(visitor).locator(".sledge-notice").waitFor({ timeout: 45000 });
  await visitor.page.waitForTimeout(1500);
  await shot(visitor, "staked");
  await dialog(visitor).getByRole("button", { name: "Close" }).click();

  log("the parlay card opens the parlay inside the group");
  await visitor.page.locator(".pm-parlay", { hasText: GROUP }).first().click();
  await dialog(visitor).getByText("Your ticket", { exact: true }).waitFor({ timeout: 30000 });
  await shot(visitor, "parlay");
  await dialog(visitor).getByRole("button", { name: "Close" }).click();
  await visitor.page.locator(`.rail-group[aria-label="${GROUP}"][data-role="member"]`).waitFor({ timeout: 20000 });
  console.log("E2E EXPLORE FLOW OK");
} catch (e) {
  console.log("FAILED:", e.message.split("\n")[0]);
  for (const ctx of browser.contexts())
    for (const pg of ctx.pages()) {
      const d = await pg.locator("dialog[open]").first().innerText({ timeout: 2000 }).catch(() => "(no dialog)");
      console.log("dialog:", d.replace(/\n+/g, " | ").slice(0, 800));
      await pg.screenshot({ path: OUT + `zz-failure-${browser.contexts().indexOf(ctx)}.png` });
    }
  process.exitCode = 1;
} finally {
  await browser.close();
}
