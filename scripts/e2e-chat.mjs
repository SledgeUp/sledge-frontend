// Browser end-to-end check of group chat channels (localnet + burner wallets, about 2 minutes):
// two people chat in #general; a new pool posts a Sledge card into the chat and the friend backs
// YES from the card; the host deletes a message; a room gets its own channel.
//
//   BACKEND_ENV=../sledge-backend/packages/server/.env.localnet CHROME=... node scripts/e2e-chat.mjs
// Needs: local Supabase, solana-test-validator with the Sledge program, sledge-backend on port
// 4000 and this app on port 3200 (localnet env), plus playwright-core.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT = new URL("../.e2e-shots/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const APP = process.env.APP ?? "http://localhost:3200";
const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true });
let n = 0;
async function person(name) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
  const page = await ctx.newPage();
  page.on("response", async (r) => {
    if (r.status() >= 400 && !/\/me$|\/groups$|\/wallets$/.test(r.url()))
      console.log(`[${name}] ${r.status()} ${r.request().method()} ${r.url().slice(0, 110)} ${(await r.text().catch(() => "")).slice(0, 200)}`);
  });
  page.on("pageerror", (e) => console.log(`[${name}] pageerror:`, e.message.slice(0, 240)));
  return { ctx, page, name };
}
const shot = async (p, label) => {
  const file = `${OUT}chat-${String(++n).padStart(2, "0")}-${p.name}-${label}.png`;
  await p.page.screenshot({ path: file });
  console.log("  shot", file.split("/").pop());
};
const dialog = (p) => p.page.locator("dialog[open]");
async function login(p) {
  await p.page.getByRole("button", { name: "Sign in" }).first().click();
  await p.page.getByRole("button", { name: /Local burner/ }).click();
  await p.page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 30000 });
  await p.page.waitForTimeout(1000);
}
const say = async (p, channel, text) => {
  const box = p.page.getByLabel(`Message #${channel}`);
  await box.fill(text);
  await box.press("Enter");
};
const msg = (p, text) => p.page.locator(".chat-msg", { hasText: text });
const log = (s) => console.log(new Date().toISOString().slice(11, 19), s);
const stamp = Date.now().toString().slice(-5);
const GROUP = `Chat Club ${stamp}`;

try {
  const host = await person("host");
  const friend = await person("friend");

  log("host signs in, creates a private group and lands in #general");
  await host.page.goto(APP + "/", { waitUntil: "networkidle" });
  await login(host);
  await host.page.getByRole("button", { name: "New group", exact: true }).click();
  await dialog(host).locator('input[name="name"]').fill(GROUP);
  await dialog(host).locator('textarea[name="description"]').fill("Banter, calls and receipts.");
  await dialog(host).getByRole("button", { name: /Create group/ }).click();
  await host.page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 20000 });
  await host.page.locator('.channel[data-channel="general"][aria-current="page"]').waitFor({ timeout: 20000 });
  await host.page.locator(`.rail-group[aria-label="${GROUP}"][data-role="owner"]`).waitFor({ timeout: 20000 });

  log("host says hello");
  await say(host, "general", "Morning lads 🏏");
  await msg(host, "Morning lads 🏏").waitFor({ timeout: 10000 });

  log("host invites a friend from the group menu");
  await host.page.locator(".group-header").click();
  await host.page.getByRole("menuitem", { name: "Invite people" }).click();
  await dialog(host).getByRole("button", { name: "Generate invite" }).click();
  const invite = await dialog(host).locator(".invite-link input").inputValue({ timeout: 20000 });
  await dialog(host).getByRole("button", { name: "Close" }).click();

  log("friend accepts, sees the message and replies; the host sees the reply");
  await friend.page.goto(invite, { waitUntil: "networkidle" });
  await login(friend);
  await friend.page.getByRole("button", { name: "Accept invite" }).click();
  await msg(friend, "Morning lads 🏏").waitFor({ timeout: 15000 });
  await say(friend, "general", "gm");
  await msg(host, "gm").waitFor({ timeout: 15000 });
  await host.page.locator(".members .member-row", { hasText: "(you)" }).waitFor({ timeout: 10000 });
  await shot(host, "general");

  log("host opens a pool; Sledge posts it into #general");
  await host.page.locator('.channel[data-channel="pools"]').click();
  await host.page.getByRole("button", { name: "＋ New pool" }).click();
  await dialog(host).getByText("Use an optional sports template").click();
  await dialog(host).getByRole("button", { name: "Cricket · Team wins" }).click();
  await dialog(host).getByRole("button", { name: /Create pool/ }).click();
  await dialog(host).getByText("Back YES").waitFor({ timeout: 45000 });
  await dialog(host).getByRole("button", { name: "Close" }).click();
  await host.page.locator(".pm-card").first().waitFor({ timeout: 20000 });
  await shot(host, "pools");

  log("friend backs YES straight from the chat card");
  const card = friend.page.locator('.chat-embed[data-kind="pool"]').first();
  await card.waitFor({ timeout: 20000 });
  await card.locator(".pm-yes").click();
  await dialog(friend).getByRole("button", { name: /Stake 5\.00 on YES/ }).click();
  await dialog(friend).locator(".sledge-notice").waitFor({ timeout: 45000 });
  await dialog(friend).getByRole("button", { name: "Close" }).click();
  await friend.page.waitForFunction(
    () => [...document.querySelectorAll('.chat-embed[data-kind="pool"] .pm-vol')].some((e) => /^5 /.test(e.textContent ?? "")),
    null,
    { timeout: 20000 },
  );
  await shot(friend, "card-staked");

  log("host deletes the friend's message; it disappears for the friend");
  await host.page.locator('.channel[data-channel="general"]').click();
  const gm = msg(host, "gm").filter({ hasNotText: "Morning" }).last();
  await gm.hover();
  await gm.getByRole("button", { name: "Delete message" }).click();
  await friend.page.waitForFunction(() => ![...document.querySelectorAll(".chat-text")].some((e) => e.textContent === "gm"), null, { timeout: 15000 });

  log("host creates a room; it gets its own channel");
  await host.page.locator(".group-header").click();
  await host.page.getByRole("menuitem", { name: "Create room" }).click();
  await dialog(host).locator('input[name="name"]').fill("final-over");
  await dialog(host).getByRole("button", { name: /Create room/ }).click();
  await host.page.getByLabel("Message #final-over").waitFor({ timeout: 20000 });
  await say(host, "final-over", "Six this over?");
  await msg(host, "Six this over?").waitFor({ timeout: 10000 });
  await friend.page.locator(`.rail-group[aria-label="${GROUP}"]`).click();
  await friend.page.locator(".channel", { hasText: "final-over" }).click();
  await msg(friend, "Six this over?").waitFor({ timeout: 15000 });
  await friend.page.locator('.channel[data-channel="general"]').click();
  await msg(friend, "Morning lads").waitFor({ timeout: 15000 });
  if (await msg(friend, "Six this over?").count()) throw new Error("room message leaked into #general");
  await shot(friend, "general-after");
  console.log("E2E CHAT FLOW OK");
} catch (e) {
  console.log("FAILED:", e.message.split("\n")[0]);
  for (const ctx of browser.contexts())
    for (const pg of ctx.pages()) {
      const d = await pg.locator("dialog[open]").last().innerText({ timeout: 2000 }).catch(() => "(no dialog)");
      console.log("dialog:", d.replace(/\n+/g, " | ").slice(0, 600));
      await pg.screenshot({ path: OUT + `zz-chat-failure-${browser.contexts().indexOf(ctx)}.png` });
    }
  process.exitCode = 1;
} finally {
  await browser.close();
}
