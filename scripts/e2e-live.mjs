// Browser end-to-end check of live match rooms (localnet + burner wallet, about 5 minutes).
// Starts a cricket replay (45 s per over) and a football replay (3 s per minute). A signed-out
// visitor sees both rooms on Explore with the score moving, opens the cricket room, signs in
// from "Back YES", stakes on the open micro-pool (joining the public Sledge Live group on the
// way), and the keeper ticker (LIVE_TICK_SECONDS on the backend) closes, proposes, finalizes
// and pays it with no human resolver. The football room resolves its window pools the same way.
//
//   BACKEND_ENV=../sledge-backend/packages/server/.env.localnet CHROME=... node scripts/e2e-live.mjs
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
const OUT = new URL("../.e2e-shots/live-", import.meta.url).pathname;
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
async function startReplay(body) {
  const res = await fetch(`${API}/api/v1/internal/live/start`, {
    method: "POST",
    headers: { authorization: `Bearer ${ENV.CONSUMER_JOB_SECRET}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(json));
  return json.data.id;
}

try {
  log("start a cricket and a football replay");
  await startReplay({ fixture: "cricsheet-1415755", overSeconds: 45, startIndex: 34 });
  await startReplay({ fixture: "statsbomb-3869685", secondsPerMinute: 3, startIndex: 70 });
  const fan = await person("fan");

  log("a signed-out visitor sees both rooms on Explore, and the score moves");
  await fan.page.goto(APP + "/", { waitUntil: "networkidle" });
  const cricket = fan.page.locator(".live-card", { hasText: "T20 World Cup final 2024" }).first();
  const football = fan.page.locator(".live-card", { hasText: "FIFA World Cup final 2022" }).first();
  await cricket.waitFor({ timeout: 30000 });
  await football.waitFor({ timeout: 30000 });
  const before = await cricket.locator(".live-score").innerText();
  await shot(fan, "explore-signed-out");
  let after = before;
  for (let i = 0; i < 40 && after === before; i++) {
    await fan.page.waitForTimeout(2000);
    after = await cricket.locator(".live-score").innerText();
  }
  if (after === before) throw new Error("cricket score did not advance");
  log(`  score moved: "${before}" -> "${after}"`);

  log("open the cricket room; Back YES asks a signed-out visitor to sign in");
  await cricket.click();
  await dialog(fan).getByText("Micro-pools").waitFor({ timeout: 20000 });
  await dialog(fan).getByRole("button", { name: "Back YES" }).waitFor({ timeout: 60000 });
  await shot(fan, "room-signed-out");
  await dialog(fan).getByRole("button", { name: "Back YES" }).click();
  await fan.page.getByRole("button", { name: /Local burner/ }).click();
  await fan.page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 30000 });
  await fan.page.waitForTimeout(1500);

  log("signed in: open the room again and stake 5 on YES (joins Sledge Live)");
  await cricket.click();
  await dialog(fan).getByRole("button", { name: "Back YES" }).waitFor({ timeout: 60000 });
  await dialog(fan).getByRole("button", { name: "Back YES" }).click();
  await dialog(fan).getByRole("button", { name: /Stake 5\.00 on YES/ }).waitFor({ timeout: 20000 });
  await dialog(fan).getByRole("button", { name: /Stake 5\.00 on YES/ }).click();
  await dialog(fan).locator(".sledge-notice").waitFor({ timeout: 45000 });
  const question = await dialog(fan).locator(".sledge-question").innerText();
  log(`  staked on "${question}"`);
  await shot(fan, "staked");

  log("the keeper closes, proposes, finalizes and pays the pool with no human resolver");
  await dialog(fan).getByText(/YES won|NO won|refunded/).waitFor({ timeout: 300000 });
  await fan.page.waitForTimeout(2000);
  await shot(fan, "settled");
  console.log("  result:", (await dialog(fan).locator(".sledge-result h4").innerText()).trim());

  log("the football room resolves its 10-minute window pools from the goals");
  // Closing the pool sheet returns to the match room; close that too.
  await dialog(fan).getByRole("button", { name: "Close" }).click();
  await dialog(fan).getByText("Micro-pools").waitFor({ timeout: 10000 });
  await dialog(fan).getByRole("button", { name: "Close" }).click();
  await fan.page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 10000 });
  await football.click();
  await dialog(fan).getByText("Micro-pools").waitFor({ timeout: 20000 });
  await dialog(fan).locator(".live-history b.yes, .live-history b.no").first().waitFor({ timeout: 240000 });
  await shot(fan, "football-room");
  await dialog(fan).getByRole("button", { name: "Close" }).click();

  log("the visitor is now a member of the public Sledge Live group");
  await fan.page.getByRole("button", { name: /Groups/ }).first().click();
  await fan.page.locator(".group-list").getByText("Sledge Live").waitFor({ timeout: 20000 });
  await fan.page.locator(".group-list", { hasText: "member" }).first().waitFor({ timeout: 20000 });
  await shot(fan, "groups");
  console.log("E2E LIVE FLOW OK");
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
