// Local browser QA with isolated auth, API and Solana responses.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import { chromium } from "playwright-core";

const origin = process.env.RUN_IT_BACK_UI_ORIGIN ?? "http://127.0.0.1:3312";
assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
const browser = await chromium.launch({ executablePath: process.env.RUN_IT_BACK_CHROMIUM_PATH });
const headers = {
  "access-control-allow-origin": origin,
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
};

async function rehearsal(role, viewport) {
  const uid = randomUUID(), gid = randomUUID(), roomId = randomUUID();
  const wallet = Keypair.generate(), relayer = Keypair.generate();
  const walletAddress = wallet.publicKey.toBase58();
  const blockhash = Keypair.generate().publicKey.toBase58();
  const signature = "1".repeat(64);
  const past = new Date(Date.now() - 3600_000).toISOString();
  const kickoff = new Date(Date.now() + 7200_000).toISOString();
  const member = { userId: uid, role, displayName: "Sam" };
  const group = {
    id: gid, name: "Weekend XI", visibility: "private", description: "", version: 1,
    rooms: [{ id: roomId, name: "Derby room", description: "", version: 1 }],
    teams: [], members: [member], role,
  };
  const link = (kind, address) => origin + "/app#" + (kind === "pools" ? "pool=" : "slip=") + address;
  const base = (kind) => {
    const address = Keypair.generate().publicKey.toBase58();
    return {
      id: randomUUID(), address, groupId: gid, shareUrl: link(kind, address),
      closeAt: past, createdAt: past, resolveBy: kickoff, objectionEndsAt: past,
      status: "final", settlement: "settled", cluster: "localnet",
      explorerUrl: "https://explorer.solana.com/address/" + address,
      creatorName: member.displayName, resolver: walletAddress, canPropose: false, canObject: false,
    };
  };
  const manualPool = {
    ...base("pools"), roomId, question: "Will North win the derby?", criteria: "Use the result after regulation.",
    source: "Official match report", category: "Football", kind: "standard", proposed: "yes", outcome: "yes",
    yesTotal: "12000000", noTotal: "4000000", yesPeople: 2, noPeople: 1, feeBps: 0,
    minStake: "2500000", maxStake: "25000005", positions: [], myStake: { yes: "0", no: "0" },
    paidOut: "16000000", resolution: null, resolutionEvents: [], history: [],
  };
  const automaticPool = {
    ...manualPool, ...base("pools"), question: "Will East beat West?", source: "football-data.org",
    resolution: {
      mode: "auto",
      rule: { type: "football_match_result", competition: "PL", matchId: 1, home: "East", away: "West", pick: "home", kickoff: past },
      source: "football-data.org", status: "proposed", description: "Official match result",
    },
  };
  const oldParlay = {
    ...base("parlays"), title: "Last matchday triple", mode: "closest", legCount: 3,
    entryFee: "10500001", maxTeam: 2, ticketCount: 1, pot: "10500001", legsHash: "0".repeat(64),
    legsVerified: false, legs: Array.from({ length: 3 }, (_, index) => ({
      index, question: "Old question " + index, criteria: "Old rule", result: "yes",
    })),
    canBuy: false, canSetResults: false, tickets: [], maxScore: null, winners: 1, paidOut: "10500001",
  };
  const pools = [manualPool, automaticPool];
  const parlays = [oldParlay];
  const prepared = [];
  const receipts = [];
  let signedCalls = 0;
  const errors = [];
  const user = { id: uid, aud: "authenticated", user_metadata: {}, app_metadata: {}, created_at: past };
  const session = { access_token: "fixture-" + uid, refresh_token: "fixture", expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: "bearer", user };
  const context = await browser.newContext({
    viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500,
    colorScheme: viewport.width < 500 ? "light" : "dark", permissions: ["clipboard-read", "clipboard-write"],
  });
  try {
    await context.addCookies([{ url: origin, name: "vertigo-consumer-auth",
      value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url") }]);
    await context.addInitScript((key) => sessionStorage.setItem("sledge-burner", JSON.stringify(key)), Array.from(wallet.secretKey));
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route("https://sledge-auth-fixture.test/**", (route) => route.fulfill({
      headers, json: route.request().url().endsWith("/settings") ? { external: { google: true } } : user,
    }));
    await page.route("https://sledge-api.vercel.app/api/v1/**", async (route) => {
      const date = new URL(route.request().url());
      const path = date.pathname.slice(7), method = route.request().method();
      const reply = (data, status = 200) => route.fulfill({
        headers, status, json: status === 200 ? { ok: true, data } : { ok: false, error: { code: "NOT_FOUND", message: "Unavailable" } },
      });
      if (method === "OPTIONS") return reply({});
      if (path === "/me") return reply({ id: uid, displayName: member.displayName });
      if (path === "/wallets") return reply([{ id: uid, namespace: "solana", network: "localnet", address: walletAddress }]);
      if (path === "/groups") return reply([group]);
      if (path === "/groups/" + gid) return reply(group);
      if (path === "/explore") return reply({ pools: [], parlays: [], streams: [], live: [], scores: [] });
      if (path === "/care/settings") return reply({ onboardingDismissed: true, notifications: true });
      if (path === "/transactions" || path === "/account/details" || path.endsWith("/payouts")) return reply(null, 404);
      if (path === "/resolution/fixtures") return reply({
        available: true, table: [], matches: [
          { matchId: 1, competition: "PL", home: "East", away: "West", kickoff, status: "SCHEDULED" },
          { matchId: 2, competition: "PL", home: "North", away: "South", kickoff, status: "SCHEDULED" },
        ],
      });
      const collection = path.match(/^\/groups\/[^/]+\/(pools|parlays)$/);
      if (collection) {
        const kind = collection[1];
        if (method === "GET") return reply(kind === "pools" ? pools : parlays);
        assert.notEqual(role, "member");
        const input = route.request().postDataJSON();
        assert.equal(input.wallet.address, walletAddress);
        const { id, address } = base(kind);
        prepared.push({ id, address, kind, input });
        const tx = new Transaction({ feePayer: relayer.publicKey, recentBlockhash: blockhash }).add(
          SystemProgram.transfer({ fromPubkey: wallet.publicKey, toPubkey: relayer.publicKey, lamports: 1 }),
        );
        tx.partialSign(relayer);
        return reply({ id, address, transaction: tx.serialize({ requireAllSignatures: false }).toString("base64"), faucet: false });
      }
      const market = path.match(/^\/(pools|parlays)\/([^/]+)(\/receipts)?$/);
      if (market) {
        const [, kind, id, receipt] = market;
        const rows = kind === "pools" ? pools : parlays;
        if (!receipt) return reply(rows.find((row) => row.id === id));
        const payload = route.request().postDataJSON();
        assert.equal(payload.kind, "create");
        assert.equal(payload.wallet.address, walletAddress);
        assert.equal(payload.signature, signature);
        const item = prepared.find((entry) => entry.id === id && entry.kind === kind);
        assert(item && !receipts.includes(id));
        receipts.push(id);
        const { input, address } = item;
        const saved = {
          ...(kind === "pools" ? manualPool : oldParlay), ...input, id, address, shareUrl: link(kind, address),
          explorerUrl: "https://explorer.solana.com/address/" + address,
          status: "open", settlement: "pending", objectionEndsAt: null,
          ...(kind === "pools" ? { yesTotal: "0", noTotal: "0", yesPeople: 0, noPeople: 0, proposed: "pending", outcome: "pending", resolution: null }
            : { pot: "0", ticketCount: 0, legCount: input.legs.length, legs: input.legs.map((leg, index) => ({ ...leg, index, result: "pending" })) }),
        };
        rows.push(saved);
        return reply(saved);
      }
      return reply([]);
    });
    await page.route("https://sledge-rpc-fixture.test/**", (route) => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ headers });
      const { id, method, params } = route.request().postDataJSON();
      let result;
      if (method === "sendTransaction") {
        const tx = Transaction.from(Buffer.from(params[0], "base64"));
        assert(tx.verifySignatures());
        assert(tx.signatures.some((entry) => entry.publicKey.equals(wallet.publicKey) && entry.signature));
        signedCalls++;
        result = signature;
      } else if (method === "getLatestBlockhash") result = { context: { slot: 30 }, value: { blockhash, lastValidBlockHeight: 100 } };
      else if (method === "getBlockHeight") result = 30;
      else if (method === "getSignatureStatuses") result = { context: { slot: 30 }, value: [{ slot: 30, confirmations: 2, err: null, confirmationStatus: "confirmed" }] };
      else throw new Error("Unexpected RPC method " + method);
      return route.fulfill({ headers, json: { jsonrpc: "2.0", id, result } });
    });
    await page.routeWebSocket("wss://sledge-rpc-fixture.test/**", (ws) =>
      ws.onMessage((raw) => {
        const { id, method } = JSON.parse(String(raw));
        ws.send(JSON.stringify({ jsonrpc: "2.0", id, result: method === "signatureSubscribe" ? 1 : true }));
        if (method === "signatureSubscribe") setTimeout(() => ws.send(JSON.stringify({
          jsonrpc: "2.0", method: "signatureNotification",
          params: { subscription: 1, result: { context: { slot: 30 }, value: { err: null } } },
        })), 30);
      }),
    );

    const dialog = page.getByRole("dialog");
    const close = () => dialog.getByRole("button", { name: "Close", exact: true }).click();
    const button = (name) => dialog.getByRole("button", { name, exact: true });
    const choose = async (field, option) => {
      await button(field).click();
      await page.getByRole("option", { name: option, exact: typeof option === "string" }).click();
    };
    const fits = async () => assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await page.goto(origin + "/app#/g/" + gid + "/pools");
    await page.getByRole("button", { name: manualPool.question, exact: true }).click();
    await dialog.getByRole("heading", { name: manualPool.question }).waitFor();
    if (role === "member") {
      assert.equal(await button("Run it back").count(), 0);
      await page.goto(origin + "/app#/g/" + gid + "/parlays");
      await page.getByRole("button", { name: /Last matchday triple/ }).click();
      await dialog.getByRole("heading", { name: oldParlay.title }).waitFor();
      assert.equal(await button("Reuse parlay format").count(), 0);
      assert.equal(prepared.length, 0);
      return;
    }
    await button("Run it back").click();
    await dialog.getByRole("heading", { name: "Pool rematch" }).waitFor();
    await fits();
    assert.equal(prepared.length, 0);
    assert.equal(await dialog.getByLabel("Question", { exact: true }).inputValue(), manualPool.question);
    assert.equal(await dialog.getByLabel("Result source").inputValue(), manualPool.source);
    assert.equal(await dialog.getByLabel("Min stake").inputValue(), "2.5");
    assert.equal(await dialog.getByLabel("Max stake").inputValue(), "25.000005");
    assert.equal(await button("Room").innerText(), "Derby room");
    await dialog.getByRole("button", { name: /Connect wallet to create/ }).click();
    const createPool = button("Create pool");
    await createPool.waitFor();
    const review = dialog.getByRole("checkbox", { name: /checked the question/ });
    await review.check();
    assert(await createPool.isDisabled());
    await choose("Entries close in", "30 min");
    await dialog.getByLabel("Question", { exact: true }).fill("Will North win the next derby?");
    assert(await createPool.isDisabled());
    await review.check();
    await createPool.click();
    await dialog.getByRole("heading", { name: "Will North win the next derby?" }).waitFor();
    assert.equal(prepared[0].input.roomId, roomId);
    assert.equal(prepared[0].input.minStake, manualPool.minStake);
    assert.equal(prepared[0].input.maxStake, manualPool.maxStake);
    assert.equal(prepared[0].input.category, "Football");
    assert(Date.parse(prepared[0].input.closeAt) > Date.now() + 29 * 60_000);
    assert(!("resolution" in prepared[0].input));
    assert.equal(await dialog.getByRole("link", { name: "On-chain ↗" }).getAttribute("href"), "https://explorer.solana.com/address/" + prepared[0].address);
    await close();

    await page.getByRole("button", { name: automaticPool.question, exact: true }).click();
    await button("Run it back").click();
    await button("Fixture").waitFor();
    assert(await button("Create pool").isDisabled());
    await button("Fixture").click();
    assert.equal(await page.getByRole("option", { name: /East v West/ }).count(), 0);
    await page.getByRole("option", { name: /North v South/ }).click();
    await button("Create pool").click();
    await dialog.getByRole("heading", { name: "Will North beat South?" }).waitFor();
    assert.equal(prepared[1].input.resolution.rule.matchId, 2);
    assert.equal(prepared[1].input.closeAt, kickoff);
    await close();

    await page.goto(origin + "/app#/g/" + gid + "/parlays");
    await page.getByRole("button", { name: /Last matchday triple/ }).click();
    await button("Reuse parlay format").click();
    await dialog.getByRole("heading", { name: "Parlay from format" }).waitFor();
    await fits();
    assert.equal(await dialog.getByLabel("Name", { exact: true }).inputValue(), "");
    assert.equal(await dialog.getByLabel("Ticket price").inputValue(), "10.500001");
    assert.equal(await button("Owners per ticket").innerText(), "Up to 2");
    assert.equal(await dialog.getByRole("button", { name: /Closest ticket wins/ }).getAttribute("aria-pressed"), "true");
    for (let n = 1; n <= 3; n++) {
      assert.equal(await dialog.getByRole("textbox", { name: "Leg " + n + " question" }).inputValue(), "");
      assert.equal(await dialog.getByRole("textbox", { name: "Leg " + n + " rule" }).inputValue(), "");
    }
    await close();
    await dialog.getByRole("heading", { name: oldParlay.title }).waitFor();
    assert.equal(prepared.length, 2);
    await button("Reuse parlay format").click();
    await dialog.getByLabel("Name", { exact: true }).fill("Next matchday triple");
    await choose("Choose group pool", "Will North win the next derby?");
    await button("Add pool as leg").click();
    for (let n = 2; n <= 3; n++) {
      await dialog.getByRole("textbox", { name: "Leg " + n + " question" }).fill("Will the new team " + n + " win?");
      await dialog.getByRole("textbox", { name: "Leg " + n + " rule" }).fill("Use the official result.");
    }
    const createParlay = button("Create parlay");
    assert(await createParlay.isDisabled());
    await choose("Tickets close in", "1 h");
    assert(await createParlay.isDisabled());
    await choose("Tickets close in", "10 min");
    await createParlay.click();
    await dialog.getByRole("heading", { name: "Next matchday triple" }).waitFor();
    assert.equal(prepared[2].input.mode, "closest");
    assert.equal(prepared[2].input.maxTeam, 2);
    assert.equal(prepared[2].input.entryFee, "10500001");
    assert.equal(prepared[2].input.legs[0].question, "Will North win the next derby?");
    assert(prepared[2].input.legs.every((leg) => Object.keys(leg).length === 2));
    assert.equal(receipts.length, 3);
    assert.equal(signedCalls, 3);
    assert.equal(manualPool.status, "final");
    assert.equal(oldParlay.ticketCount, 1);
    assert.deepEqual(errors, []);
    console.log(role + " at " + viewport.width + "px passed manual and official rematches and parlay reuse through signed receipts");
  } finally {
    await context.close();
  }
}
try {
  await rehearsal("owner", { width: 1280, height: 900 });
  await rehearsal("host", { width: 390, height: 844 });
  await rehearsal("member", { width: 390, height: 844 });
  console.log("Non-host actions are hidden. Run it back local QA passed.");
} finally {
  await browser.close();
}
