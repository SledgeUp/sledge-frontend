// Browser end-to-end check of on-chain parlays (localnet + burner wallets, about 5 minutes).
// The host creates a group and a friend joins by invite. The host creates a 3-leg parlay
// ("refund everyone" mode) and buys a ticket co-owned with the friend (6/4), and the friend
// pays their share. The friend also buys a solo ticket that misses a leg. After close the
// host records the leg results live and proposes them on-chain; the keeper finalizes, scores
// and pays out 12/8.
//
// Needs: local Supabase, solana-test-validator with the Sledge program, sledge-backend on
// port 4000 and this app on port 3200 (localnet env), plus playwright-core.
//   BACKEND_ENV=../sledge-backend/packages/server/.env.localnet CHROME=... node scripts/e2e-solana-parlay.mjs
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
const OUT = new URL("../.e2e-shots/parlay-", import.meta.url).pathname;
mkdirSync(new URL("../.e2e-shots/", import.meta.url).pathname, { recursive: true });
const APP = process.env.APP ?? "http://localhost:3200";
const API = process.env.API ?? "http://localhost:4000";
const ENV = Object.fromEntries(
  readFileSync(process.env.BACKEND_ENV ?? new URL("../../sledge-backend/packages/server/.env.local", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/\s+#.*$/, "")]),
);
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
let n = 0;
async function person(name) {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error" && !/401|Failed to load resource/.test(m.text())) console.log(`[${name}] console:`, m.text().slice(0, 240));
  });
  page.on("response", async (r) => {
    if (r.status() >= 400 && !/\/me$|\/groups$|\/wallets$/.test(r.url()))
      console.log(`[${name}] ${r.status()} ${r.request().method()} ${r.url().slice(0, 110)} ${(await r.text().catch(() => "")).slice(0, 200)}`);
  });
  page.on("pageerror", (e) => console.log(`[${name}] pageerror:`, e.message.slice(0, 240)));
  return { ctx, page, name };
}
const shot = async (p, label, full = false) => {
  const file = `${OUT}${String(++n).padStart(2, "0")}-${p.name}-${label}.png`;
  await p.page.screenshot({ path: file, fullPage: full });
  console.log("  shot", file.split("/").pop());
};
const dialog = (p) => p.page.locator("dialog[open]");
async function login(p) {
  await p.page.getByRole("button", { name: "Sign in" }).first().click();
  await p.page.getByRole("button", { name: /Local burner/ }).click();
  await p.page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 30000 });
  await p.page.waitForTimeout(1000);
}
async function pick(p, picks) {
  for (const [i, side] of picks.entries()) await dialog(p).getByRole("button", { name: `Leg ${i + 1} ${side}`, exact: true }).click();
}
const log = (s) => console.log(new Date().toISOString().slice(11, 19), s);

try {
  const host = await person("host");
  const friend = await person("friend");

  log("host signs in and creates a group");
  await host.page.goto(APP + "/", { waitUntil: "networkidle" });
  await login(host);
  await host.page.getByRole("button", { name: "New group", exact: true }).click();
  await dialog(host).locator('input[name="name"]').fill("Parlay Club");
  await dialog(host).locator('textarea[name="description"]').fill("Weekend parlays with the boys");
  await dialog(host).getByRole("button", { name: /Create group/ }).click();
  await host.page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 20000 });
  await host.page.locator('.channel[data-channel="parlays"]').click();
  await host.page.getByText("Parlays · on Solana").waitFor({ timeout: 20000 });

  log("friend joins by invite (signing in verifies their Solana wallet)");
  await host.page.locator(".group-header").click();
  await host.page.getByRole("menuitem", { name: "Invite people" }).click();
  await dialog(host).getByRole("button", { name: "Generate invite" }).click();
  const invite = await dialog(host).locator(".invite-link input").inputValue({ timeout: 20000 });
  await dialog(host).getByRole("button", { name: "Close" }).click();
  await friend.page.goto(invite, { waitUntil: "networkidle" });
  await login(friend);
  await friend.page.getByRole("button", { name: "Accept invite" }).click();
  await friend.page.locator('.channel[data-channel="parlays"]').click();
  await friend.page.getByText("Parlays · on Solana").waitFor({ timeout: 20000 });
  // Reopen the group from the rail (refetches it) so the host's member list includes the
  // friend. A full reload would disconnect the burner wallet.
  await host.page.locator('.rail-group[aria-label="Parlay Club"]').click();
  await host.page.getByText("Parlays · on Solana").waitFor({ timeout: 20000 });

  log("host creates a 3-leg parlay (refund everyone if nobody is perfect)");
  await host.page.getByRole("button", { name: "＋ New parlay" }).click();
  await dialog(host).getByLabel("Name", { exact: true }).fill("Weekend parlay");
  await dialog(host).getByText("Optional sports templates").click();
  for (const template of ["Cricket · team wins", "Cricket · player 50+", "Cricket · total runs"]) {
    await dialog(host).getByRole("button", { name: "＋ " + template, exact: true }).click();
  }
  await dialog(host).getByRole("button", { name: "Tickets close in" }).click();
  await dialog(host).getByRole("option", { name: "2 min", exact: true }).click();
  await dialog(host).getByRole("button", { name: "Objection window" }).click();
  await dialog(host).getByRole("option", { name: "1 min", exact: true }).click();
  await shot(host, "create");
  await dialog(host).getByRole("button", { name: /Create parlay/ }).click();
  await dialog(host).getByText("Your ticket", { exact: true }).waitFor({ timeout: 45000 });
  await dialog(host).getByText(/match the fingerprint stored on Solana/).waitFor({ timeout: 20000 });

  log("host buys a ticket co-owned with the friend: YES/YES/NO, split 6/4");
  await pick(host, ["yes", "yes", "no"]);
  await dialog(host).getByLabel("Add a co-owner").selectOption({ index: 1 });
  await dialog(host).getByLabel("Co-owner share").fill("4");
  await shot(host, "ticket-builder");
  await dialog(host).getByRole("button", { name: /Buy ticket · pay 6\.00/ }).click();
  await dialog(host).locator(".sledge-notice").waitFor({ timeout: 45000 });
  await dialog(host).getByText("Waiting for owners to pay").waitFor({ timeout: 20000 });
  await shot(host, "ticket-bought");

  log("friend pays their 4 share, then buys a solo ticket YES/NO/NO");
  await friend.page.waitForTimeout(8500);
  await friend.page.locator(".sledge-card", { hasText: "Weekend parlay" }).click();
  await dialog(friend).getByRole("button", { name: /Pay my share · 4\.00/ }).click();
  await dialog(friend).getByText(/Share paid/).waitFor({ timeout: 45000 });
  await dialog(friend).getByText("Still alive").first().waitFor({ timeout: 20000 });
  await pick(friend, ["yes", "no", "no"]);
  await dialog(friend).getByRole("button", { name: /Buy ticket · pay 10\.00/ }).click();
  await dialog(friend).locator(".sledge-notice").waitFor({ timeout: 45000 });
  await friend.page.waitForTimeout(1500);
  await shot(friend, "two-tickets");

  log("wait for tickets to close (2 min from creation), then record results live");
  await dialog(host).getByText(/Record each leg/).waitFor({ timeout: 180000 });
  await dialog(host).getByRole("button", { name: "Leg 1 yes", exact: true }).click();
  await dialog(host).getByText("Leg 1: YES.").waitFor({ timeout: 20000 });
  await dialog(host).getByRole("button", { name: "Leg 2 yes", exact: true }).click();
  await dialog(host).getByText("Leg 2: YES.").waitFor({ timeout: 20000 });
  await friend.page.waitForTimeout(6000);
  await dialog(friend).getByText("Busted").waitFor({ timeout: 20000 });
  await shot(friend, "live-busted");
  await dialog(host).getByRole("button", { name: "Leg 3 no", exact: true }).click();
  await dialog(host).getByText("Leg 3: NO.").waitFor({ timeout: 20000 });
  await shot(host, "results-recorded");
  await dialog(host).getByRole("button", { name: "Propose results on-chain" }).click();
  await dialog(host).getByText(/Objections close in|Finalizing/).waitFor({ timeout: 45000 });
  await shot(host, "proposed");

  log("wait out the 1 minute objection window, then run the keeper");
  await host.page.waitForTimeout(65000);
  const res = await fetch(API + "/api/v1/internal/jobs/drain", { method: "POST", headers: { authorization: `Bearer ${ENV.CONSUMER_JOB_SECRET}` } });
  console.log("  keeper:", res.status, (await res.text()).slice(0, 500));
  await dialog(host).getByText(/1 winning ticket/).waitFor({ timeout: 30000 });
  await dialog(host).getByText(/Calculated payout: 12\.00/).waitFor({ timeout: 30000 });
  await shot(host, "settled");
  await dialog(friend).getByText(/Calculated payout: 8\.00/).waitFor({ timeout: 30000 });
  await shot(friend, "settled");

  log("predictions tab shows parlay receipts");
  await dialog(host).getByRole("button", { name: "Close" }).click();
  await host.page.getByRole("button", { name: "Sledge home", exact: true }).click();
  await host.page.getByRole("button", { name: /My predictions/ }).first().click();
  await host.page.getByText("Solana parlays").waitFor({ timeout: 20000 });
  await host.page.waitForTimeout(1500);
  await shot(host, "receipts");
  console.log("E2E PARLAY FLOW OK");
} catch (e) {
  console.log("FAILED:", e.message.split("\n")[0]);
  for (const ctx of browser.contexts())
    for (const pg of ctx.pages()) {
      const d = await pg.locator("dialog[open]").innerText({ timeout: 2000 }).catch(() => "(no dialog)");
      console.log("dialog:", d.replace(/\n+/g, " | ").slice(0, 800));
      await pg.screenshot({ path: OUT + `zz-failure-${browser.contexts().indexOf(ctx)}.png` });
    }
  process.exitCode = 1;
} finally {
  await browser.close();
}
