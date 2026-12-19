// Fixture-based browser smoke for the submission UI. Run against the testnet-mode
// frontend with the local fixture endpoints described in smoke-solana-wallet-link.mjs.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chromium } from "playwright-core";
import { winningPoolReturn } from "../src/lib/pool-return.ts";

const origin = process.env.WALLET_QA_ORIGIN ?? "http://localhost:3410";
const authOrigin = process.env.WALLET_QA_AUTH_ORIGIN ?? "http://127.0.0.1:3412";
const apiOrigin = process.env.WALLET_QA_API_ORIGIN ?? "http://127.0.0.1:3411";
const groupId = "5ed9e000-0000-4000-8000-000000000002";
const poolId = "5ed9e000-0000-4000-8000-000000000003";
const parlayId = "5ed9e000-0000-4000-8000-000000000004";
const teammateId = "5ed9e000-0000-4000-8000-000000000005";
const pool = {
  id: poolId, groupId, address: "11111111111111111111111111111111",
  question: "Will India score 10 or more in the next over?",
  category: "Cricket", groupName: "The Weekend XI", kind: "standard",
  status: "open", outcome: "pending", closeAt: new Date(Date.now() + 1_200_000).toISOString(),
  yesTotal: "9000000", noTotal: "6000000", yesPeople: 2, noPeople: 1, shareUrl: origin,
};
const parlay = {
  id: parlayId, groupId, groupName: pool.groupName, title: "Weekend picks",
  mode: "perfect", status: "open", settlement: "pending", closeAt: pool.closeAt,
  legCount: 2, entryFee: "10000000", ticketCount: 0, pot: "0", shareUrl: origin,
};
const legs = ["Will India win the match?", "Will India hit a six in the final over?"]
  .map((question, index) => ({ question, index, criteria: "Official scorecard.", result: "pending", stage: "pending" }));
const hash = createHash("sha256").update("sledge-legs-v1\0");
for (const leg of legs) {
  const bytes = Buffer.from(leg.question + "\n" + leg.criteria);
  const size = Buffer.alloc(2);
  size.writeUInt16LE(bytes.length);
  hash.update(size).update(bytes);
}
const legsHash = hash.digest("hex");
const feed = { streams: [], live: [], scores: [], pools: [pool], parlays: [parlay] };
const profile = { id: "3b85e3f4-cd31-44c6-9637-b1bbc1341332", displayName: "Submission QA" };
const user = { id: profile.id, aud: "authenticated", user_metadata: {}, app_metadata: {}, created_at: new Date().toISOString() };
const session = { access_token: "submission-local-fixture", refresh_token: "submission-local-refresh", expires_at: Math.floor(Date.now()/1000) + 3600, expires_in: 3600, token_type: "bearer", user };
assert.equal(winningPoolReturn(5_000_000n, 14_000_000n, 6_000_000n, 100), 7_121_428n);
assert.equal(winningPoolReturn(9_000_000n, 9_000_000n, 6_000_000n, 100), 14_940_000n);
assert.equal(winningPoolReturn(1n, 3n, 2n, 0), 1n);
const browser = await chromium.launch({ headless: true, executablePath: process.env.B4_CHROMIUM_PATH || undefined });
try {
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({ colorScheme: process.env.SLEDGE_QA_THEME || "light", viewport: { width, height: 900 } });
    const errors = [];
    let validTerms = true;
    await page.addInitScript(() => {
      const account = {address:"11111111111111111111111111111111", publicKey:new Uint8Array(32), chains:["solana:devnet"], features:["solana:signMessage","solana:signTransaction"]};
      window.addEventListener("wallet-standard:app-ready", ({detail}) => detail.register({
        name:"QA Solana Wallet", version:"1.0.0", icon:"", chains:account.chains, accounts:[account],
        features:{
          "standard:connect": {version:"1.0.0", connect:async () => ({accounts:[account]})},
          "solana:signMessage": {version:"1.0.0", signMessage:async () => { throw Error("Unexpected signature"); }},
          "solana:signTransaction": {version:"1.0.0", signTransaction:async () => { throw Error("Unexpected transaction"); }},
        },
      }));
    });
    page.on("pageerror", error => errors.push(error.message));
    await page.route(authOrigin + "/auth/**", (route) => route.fulfill({
      status: 200, json: user, headers: { "access-control-allow-origin": origin, "access-control-allow-headers": "*" },
    }));
    await page.route(apiOrigin + "/api/v1/**", (route) => {
      const path = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, "");
      const authenticated = !!route.request().headers().authorization;
      const missingAuth = path === "/me" && !authenticated;
      const data = path === "/explore" ? feed : path === "/catalog" ? { provenance: "fixture", items: [] }
        : path === "/me" ? profile
        : path === "/care/settings" ? { onboardingDismissed: true }
        : path === `/groups/${groupId}` ? {
          id: groupId, name: pool.groupName, description: "UI fixture", visibility: "public", version: 1, role: "member",
          members: [{userId:profile.id, displayName:profile.displayName, role:"member"}, {userId:teammateId, displayName:"Sam", role:"member"}],
          rooms: [], teams: [],
        }
        : path === `/groups/${groupId}/parlays` ? [parlay]
        : path === `/parlays/${parlayId}` ? {
          ...parlay, legs, legsHash, legsVerified: validTerms,
          maxTeam: 3, tickets: [], canBuy:true, creatorName:"QA Host", paidOut:"0",
          explorerUrl:"https://explorer.solana.com/",
        }
        : path === `/pools/${poolId}` ? {
          ...pool, creatorName: "QA Host", minStake: "2000000", maxStake: "25000000", feeBps: 100,
          positions: [], myStake: { yes: "0", no: "0" }, settlement: "pending", paidOut: "0",
          criteria: "Use the official scorecard.", source: "Fixture", explorerUrl: "https://explorer.solana.com/",
          history: [
            { at: new Date(Date.now() - 3600000).toISOString(), side: "yes", amount: "5000000", yes: "5000000", no: "0" },
            { at: new Date(Date.now() - 1800000).toISOString(), side: "no", amount: "6000000", yes: "5000000", no: "6000000" },
            { at: new Date(Date.now() - 900000).toISOString(), side: "yes", amount: "4000000", yes: "9000000", no: "6000000" },
          ],
        } : [];
      return route.fulfill({
        status: route.request().method() === "OPTIONS" ? 200 : missingAuth ? 401 : 200,
        json: missingAuth ? { ok: false, error: { code: "AUTH_REQUIRED", message: "Sign in." } } : { ok: true, data },
        headers: { "access-control-allow-origin": origin, "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, OPTIONS" },
      });
    });
    await page.goto(origin + "/app", { waitUntil: "domcontentloaded" });
    const card = page.locator(`[data-pool-id="${poolId}"]`);
    await card.waitFor();
    if (process.env.SLEDGE_QA_SCREENSHOTS) {
      await page.screenshot({ path: `${process.env.SLEDGE_QA_SCREENSHOTS}/sledge-explore-${width}.png`, fullPage: true });
    }
    assert.ok(await page.evaluate(() => {
      const pane = document.querySelector(".chan-body");
      return document.documentElement.scrollWidth <= innerWidth + 1 && (!pane || pane.scrollWidth <= pane.clientWidth + 1);
    }), `Explore overflows at ${width}px`);
    const bookmark = card.getByRole("button", { name: /Save pool/ });
    await bookmark.click();
    await page.getByRole("button", { name: "Saved 1", exact: true }).click();
    await page.getByRole("heading", { name: "Saved pools" }).waitFor();
    await card.waitFor();
    await page.reload({waitUntil:"domcontentloaded"});
    await card.waitFor();
    assert.equal(await bookmark.getAttribute("aria-pressed"), "true");
    const search = page.getByRole("searchbox", {name: "Search pools"});
    await search.fill("does not exist");
    await page.getByText("No open pools match this search.").waitFor();
    await search.fill("India");
    await card.waitFor();
    await search.clear();
    assert.equal(await card.locator(".pm-yes strong").textContent(),"60%");
    await card.getByRole("button", { name: /Back NO on/ }).click();
    const dialog = page.getByRole("dialog", { name: "Welcome to Sledge" });
    await dialog.getByText("Sign in to continue with your No pick.", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem("sledge-public-intent")).side), "no");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => sessionStorage.getItem("sledge-public-intent")), null);
    await card.getByRole("button", { name: /Back NO on/ }).click();
    await dialog.waitFor();
    await page.context().addCookies([{name: "vertigo-consumer-auth", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), url: origin}]);
    await page.reload({waitUntil:"domcontentloaded"});
    const poolSheet = page.getByRole("dialog", { name: "Pool", exact: true });
    await poolSheet.getByRole("heading", {name:pool.question}).waitFor();
    assert.equal(await poolSheet.getByRole("button", {name:"Back NO", exact:true}).getAttribute("aria-pressed"), "true");
    await poolSheet.getByRole("textbox", {name:"Amount"}).fill("1");
    assert.equal(await poolSheet.getByRole("textbox", {name:"Amount"}).getAttribute("aria-invalid"), "true");
    await poolSheet.getByRole("textbox", {name:"Amount"}).fill("2.000001");
    await poolSheet.getByText("2.000001 test USDC", {exact:true}).waitFor();
    await poolSheet.getByRole("textbox", {name:"Amount"}).fill("5");
    await poolSheet.getByText("9.05 test USDC", {exact:true}).waitFor();
    await poolSheet.getByRole("img", { name: "Stake split: Yes 60%, No 40%" }).waitFor();
    await poolSheet.getByRole("heading", { name: "Yes stake share" }).waitFor();
    await poolSheet.getByText("How this pool is decided").waitFor();
    assert.ok(await poolSheet.evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth + 1), `Pool detail overflows at ${width}px`);
    const order = await poolSheet.getByRole("complementary", { name: "Your stake" }).boundingBox();
    const cover = await poolSheet.locator(".pool-detail-cover").boundingBox();
    const chart = await poolSheet.locator(".pool-detail-history").boundingBox();
    if (width < 760) {
      assert.ok(order.y >= cover.y + cover.height);
      assert.ok(chart.y >= order.y + order.height);
    } else {
      assert.ok(order.x >= cover.x + cover.width);
    }
    if (process.env.SLEDGE_QA_SCREENSHOTS) {
      await poolSheet.evaluate(dialog => dialog.scrollTop = 0);
      await page.screenshot({ path: `${process.env.SLEDGE_QA_SCREENSHOTS}/sledge-pool-${width}-${process.env.SLEDGE_QA_THEME || "light"}.png` });
    }
    await poolSheet.getByRole("button", { name: "Close" }).click();
    await page.waitForURL(/#\/g\/.*\/matchdays/);
    await page.goto(origin + "/app#/explore", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Open parlay: Weekend picks", exact: true }).click();
    const parlaySheet = page.getByRole("dialog", {name:"Parlay", exact:true});
    await parlaySheet.getByText(/match the rules recorded on Solana/).waitFor();
    await parlaySheet.getByRole("heading", { name: "Weekend picks" }).waitFor();
    await parlaySheet.getByText("Per ticket", {exact:true}).waitFor();
    const desk = await parlaySheet.getByRole("complementary", { name: "Ticket desk" }).boundingBox();
    const parlayCover = await parlaySheet.locator(".prediction-cover").boundingBox();
    const legsPanel = await parlaySheet.getByRole("region", { name: "Parlay legs" }).boundingBox();
    if (width < 760) {
      assert.ok(desk.y >= parlayCover.y + parlayCover.height);
      assert.ok(legsPanel.y >= desk.y + desk.height);
    } else {
      assert.ok(desk.x >= parlayCover.x + parlayCover.width);
    }
    await parlaySheet.getByRole("button", {name:/Connect wallet to buy/}).click();
    // A single installed wallet connects directly, without a second picker.
    await parlaySheet.getByRole("button", {name:"Leg 1 yes",exact:true}).click();
    await parlaySheet.getByRole("button", {name:"Leg 2 no",exact:true}).click();
    await parlaySheet.getByRole("button", {name:"Add a co-owner"}).click();
    await page.getByRole("option",{name:"Sam"}).click();
    await parlaySheet.getByLabel("Co-owner share").fill("4");
    await parlaySheet.getByRole("button", {name:/Buy ticket · pay 6\.00/}).waitFor();
    assert.ok(await parlaySheet.evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth + 1), `Parlay detail overflows at ${width}px`);
    if (process.env.SLEDGE_QA_SCREENSHOTS) {
      await parlaySheet.evaluate(dialog => dialog.scrollTop = 0);
      await page.screenshot({path:`${process.env.SLEDGE_QA_SCREENSHOTS}/sledge-parlay-${width}-${process.env.SLEDGE_QA_THEME || "light"}.png`});
    }
    validTerms = false;
    await parlaySheet.getByText(/Ticket payments are unavailable/).waitFor();
    assert.equal(await parlaySheet.getByRole("button", {name:/Buy ticket/}).count(),0);
    console.log("Shared ticket funding and invalid terms protection passed");
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`Explore, market labels, and preserved sign-in intent passed at ${width}px`);
  }
} finally {
  await browser.close();
}
