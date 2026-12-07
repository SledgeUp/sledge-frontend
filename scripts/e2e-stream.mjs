// Browser end-to-end check of group live streams (localnet, burner wallets, LiveKit dev server,
// Chrome's fake camera; about 6 minutes).
// A host creates a public group, goes live and fires "Wicket this over?" (2 minutes). A signed-out
// visitor finds the stream on Explore and the video plays. They sign in from Back YES, stake
// (joining the group), chat and react, and the host sees both. A second viewer backs NO and
// chats; the host removes them, and they can't rejoin. After close the host calls YES on stream,
// the keeper settles, and the winner gets a win alert and tops the leaderboard. The host ends
// the stream and it leaves Explore.
//
//   LiveKit: docker run --rm -p 7880:7880 -p 7881:7881 -p 7882:7882/udp livekit/livekit-server:v1.13.11 --dev --bind 0.0.0.0 --node-ip 127.0.0.1
//   BACKEND_ENV=../sledge-backend/packages/server/.env.localnet CHROME=... node scripts/e2e-stream.mjs
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT = new URL("../.e2e-shots/stream-", import.meta.url).pathname;
mkdirSync(new URL("../.e2e-shots/", import.meta.url).pathname, { recursive: true });
const APP = process.env.APP ?? "http://localhost:3200";
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  headless: true,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
});
let n = 0;
async function person(name) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, permissions: ["camera", "microphone"] });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`[${name}] pageerror:`, e.message.slice(0, 240)));
  page.on("response", async (r) => {
    if (r.status() >= 400 && !/\/me$|\/groups$|\/wallets$|\/inbox|livekit/.test(r.url()))
      console.log(`[${name}] ${r.status()} ${r.request().method()} ${r.url().slice(0, 110)} ${(await r.text().catch(() => "")).slice(0, 200)}`);
  });
  return { ctx, page, name };
}
const shot = async (p, label) => {
  const file = `${OUT}${String(++n).padStart(2, "0")}-${p.name}-${label}.png`;
  await p.page.screenshot({ path: file });
  console.log("  shot", file.split("/").pop());
};
const dialog = (p) => p.page.locator("dialog[open]").last();
const log = (s) => console.log(new Date().toISOString().slice(11, 19), s);
const login = async (p) => {
  await p.page.getByRole("button", { name: /Local burner/ }).click();
  await p.page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 30000 });
  await p.page.waitForTimeout(1200);
};
const videoPlaying = (p, testId) =>
  p.page.waitForFunction((id) => {
    const v = document.querySelector(`[data-testid=${id}]`);
    return !!v && v.videoWidth > 0 && !v.paused;
  }, testId, { timeout: 45000 });
// The host's studio and the viewers' stream open in the main pane; stake sheets are dialogs.
const studio = (p) => p.page.locator('[data-testid="studio"]');
const viewer = (p) => p.page.locator('[data-testid="stream-pane"]');
const stamp = Date.now().toString().slice(-5);
const GROUP = `Watch Party ${stamp}`;
const TITLE = `Final over watch-along ${stamp}`;

try {
  const host = await person("host");
  const fan = await person("fan");
  const heckler = await person("heckler");

  log("host creates a public group and goes live with the camera");
  await host.page.goto(APP + "/", { waitUntil: "networkidle" });
  await host.page.getByRole("button", { name: "Sign in" }).first().click();
  await login(host);
  await host.page.getByRole("button", { name: "New group", exact: true }).click();
  await dialog(host).locator('input[name="name"]').fill(GROUP);
  await dialog(host).locator('textarea[name="description"]').fill("Live watch-alongs and quick bets.");
  await dialog(host).locator('input[name="visibility"][value="public"]').check();
  await dialog(host).getByRole("button", { name: /Create group/ }).click();
  await host.page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 20000 });
  await host.page.locator('.channel[data-channel="live"]').click();
  await host.page.getByRole("button", { name: "🔴 Go live" }).click();
  await videoPlaying(host, "studio-preview");
  await studio(host).getByLabel(/Stream title/).fill(TITLE);
  await studio(host).getByRole("button", { name: /Go live/ }).click();
  await studio(host).getByText("Fire a quick bet").waitFor({ timeout: 30000 });
  await shot(host, "live");

  log('host fires "Wicket this over?" for 2 minutes');
  await studio(host).getByRole("button", { name: "Fire bet" }).click();
  await studio(host).getByText(/Bet fired/).waitFor({ timeout: 45000 });
  const firedAt = Date.now();

  log("a signed-out visitor finds the stream on Explore and the video plays");
  await fan.page.goto(APP + "/", { waitUntil: "networkidle" });
  const card = fan.page.locator(".stream-card", { hasText: TITLE }).first();
  await card.waitFor({ timeout: 30000 });
  await card.click();
  await videoPlaying(fan, "stream-video");
  await viewer(fan).getByText("Sign in to chat and react.").waitFor({ timeout: 10000 });
  await viewer(fan).getByText("Wicket this over?").first().waitFor({ timeout: 20000 });
  await shot(fan, "watching-signed-out");

  log("Yes asks them to sign in; the stream keeps playing, then they stake 5 on YES (joining the group)");
  await viewer(fan).locator(".pm-yes").click();
  await login(fan);
  await videoPlaying(fan, "stream-video");
  await viewer(fan).locator(".pm-yes").click();
  await dialog(fan).getByRole("button", { name: /Stake 5\.00 on YES/ }).click();
  await dialog(fan).locator(".sledge-notice").waitFor({ timeout: 45000 });
  await dialog(fan).getByRole("button", { name: "Close" }).click();
  await videoPlaying(fan, "stream-video");

  log("the fan chats and reacts; the host sees both");
  await viewer(fan).getByLabel("Chat message").fill("Bumrah to bowl, wicket incoming!");
  await viewer(fan).getByRole("button", { name: "Send" }).click();
  await studio(host).getByText("Bumrah to bowl, wicket incoming!").waitFor({ timeout: 20000 });
  await viewer(fan).getByRole("button", { name: "React 🔥" }).click();
  await host.page.waitForFunction(() => document.querySelectorAll(".stream-bursts span").length > 0, null, { timeout: 10000 });
  await shot(host, "chat-and-reaction");

  log("a second viewer backs NO and heckles; the host removes them");
  await heckler.page.goto(APP + "/", { waitUntil: "networkidle" });
  await heckler.page.getByRole("button", { name: "Sign in" }).first().click();
  await login(heckler);
  await heckler.page.locator(".stream-card", { hasText: TITLE }).first().click();
  await videoPlaying(heckler, "stream-video");
  await viewer(heckler).locator(".pm-no").click();
  await dialog(heckler).getByRole("button", { name: /Stake 5\.00 on NO/ }).waitFor({ timeout: 20000 });
  await dialog(heckler).locator('input[aria-label="Amount"]').fill("3");
  await dialog(heckler).getByRole("button", { name: /Stake 3\.00 on NO/ }).click();
  await dialog(heckler).locator(".sledge-notice").waitFor({ timeout: 45000 });
  await dialog(heckler).getByRole("button", { name: "Close" }).click();
  await viewer(heckler).getByLabel("Chat message").fill("No chance, this host is clueless");
  await viewer(heckler).getByRole("button", { name: "Send" }).click();
  const heckle = studio(host).locator(".stream-chat-list p", { hasText: "this host is clueless" });
  await heckle.waitFor({ timeout: 20000 });
  await heckle.getByRole("button", { name: /Remove/ }).click();
  await studio(host).getByText(/was removed from the stream/).waitFor({ timeout: 20000 });
  await heckler.page.getByRole("button", { name: "Sledge home", exact: true }).click();
  await heckler.page.locator(".stream-card", { hasText: TITLE }).first().click();
  await viewer(heckler).getByText("The host removed you from this stream.").waitFor({ timeout: 20000 });
  await shot(heckler, "removed");

  log("after the bet closes, the host calls YES on stream");
  await host.page.waitForTimeout(Math.max(0, firedAt + 125_000 - Date.now()));
  await studio(host).getByRole("button", { name: "Result: YES" }).click({ timeout: 60000 });
  await studio(host).getByText(/Called YES/).waitFor({ timeout: 45000 });
  await shot(host, "called");

  log("the keeper settles after the objection window; the winner gets an alert and tops the leaderboard");
  await viewer(fan).locator(".stream-alert", { hasText: "won" }).waitFor({ timeout: 180000 });
  await viewer(fan).getByText("Top this stream").waitFor({ timeout: 20000 });
  await shot(fan, "win-alert");

  log("the host ends the stream and it leaves Explore");
  await studio(host).getByRole("button", { name: "End stream" }).first().click();
  await viewer(fan).getByText("Ended").first().waitFor({ timeout: 30000 });
  await fan.page.goto(APP + "/", { waitUntil: "networkidle" });
  await fan.page.getByText("Live now").waitFor({ timeout: 30000 });
  if (await fan.page.locator(".stream-card", { hasText: TITLE }).count()) throw new Error("ended stream still listed on Explore");
  console.log("E2E STREAM FLOW OK");
} catch (e) {
  console.log("FAILED:", e.message.split("\n")[0]);
  for (const ctx of browser.contexts())
    for (const pg of ctx.pages()) {
      const d = await pg.locator("dialog[open], [data-testid=studio], [data-testid=stream-pane]").last().innerText({ timeout: 2000 }).catch(() => "(no dialog)");
      console.log("dialog:", d.replace(/\n+/g, " | ").slice(0, 900));
      await pg.screenshot({ path: OUT + `zz-failure-${browser.contexts().indexOf(ctx)}.png` });
    }
  process.exitCode = 1;
} finally {
  await browser.close();
}
