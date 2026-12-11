// Run against a local Next build configured with fixture Auth and localnet, as documented in README.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
const origin = process.env.SHARED_PARLAY_UI_ORIGIN ?? "http://127.0.0.1:3290";
assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
const browser = await chromium.launch({
  executablePath: process.env.SHARED_PARLAY_CHROMIUM_PATH || undefined,
});
const host = {
  id: "16098800-1111-4000-8000-121212121211",
  displayName: "Elena",
  key: Keypair.generate(),
};
const friend = {
  id: "16098800-1111-4000-8000-121212121212",
  displayName: "Jordan",
  key: Keypair.generate(),
};
const actors = [host, friend];
const groupId = "16098800-1111-4000-8000-121212121213",
  draftId = "16098800-1111-4000-8000-121212121214",
  parlayId = "16098800-1111-4000-8000-121212121215";
const parlayAddress = Keypair.generate().publicKey.toBase58(),
  entryAddress = Keypair.generate().publicKey.toBase58();
const relayer = Keypair.generate(),
  blockhash = Keypair.generate().publicKey.toBase58();
const closeAt = new Date(Date.now() + 3600000).toISOString(),
  criteria = "Official result at full time.",
  hash = "a".repeat(64),
  sourceId = "sledge-parlay:" + parlayId;
const summary = {
  id: parlayId,
  address: parlayAddress,
  groupId,
  title: "Weekend match",
  mode: "perfect",
  legCount: 2,
  entryFee: "10000000",
  status: "open",
  settlement: "pending",
  closeAt,
  ticketCount: 0,
  pot: "0",
  shareUrl: `${origin}/app#slip=${parlayAddress}`,
};
const draft = {
  id: draftId,
  groupId,
  name: "Saturday ticket",
  revision: 1,
  digest: "1",
  picks: [],
  ownerId: host.id,
  collaboratorIds: [],
};
let created = false,
  chosen = false,
  approvals = {},
  review = null,
  reviewNumber = 0,
  issued = false,
  fundMask = 0,
  finalized = false,
  failReceipt = true;
const errors = [];
const workspace = (actor) => {
  const parlay = chosen
    ? {
        ...summary,
        legsHash: hash,
        legsVerified: true,
        canBuy: !finalized,
        status: finalized ? "final" : "open",
        settlement: finalized ? "settled" : "pending",
        maxTeam: 2,
        explorerUrl: `https://explorer.solana.com/address/${parlayAddress}?cluster=devnet`,
        legs: [
          {
            index: 0,
            question: "Will North win?",
            criteria,
            result: finalized ? "yes" : "pending",
            stage: finalized ? "final" : "pending",
          },
          {
            index: 1,
            question: "Will there be two goals?",
            criteria,
            result: finalized ? "no" : "pending",
            stage: finalized ? "final" : "pending",
          },
        ],
      }
    : null;
  const ticket = fundMask
    ? {
        address: entryAddress,
        locked: fundMask === 3,
        picks: ["yes", "no"],
        owners: actors.map((a, i) => ({
          wallet: a.key.publicKey.toBase58(),
          label: a.displayName,
          share: i ? "4000000" : "6000000",
          funded: !!(fundMask & (1 << i)),
          paid: finalized,
          payout: finalized ? (i ? "8000000" : "12000000") : null,
          mine: actor.id === a.id,
        })),
        canFund: actor === friend && fundMask === 1,
      }
    : null;
  return {
    draft,
    parlay,
    reviewNumber,
    review,
    approvals,
    ticket,
    entryAddress: issued ? entryAddress : null,
    canLaunch:
      actor === host && Object.keys(approvals).length === 2 && !fundMask,
    ticketConflict: false,
  };
};
const makeTx = (actor) => {
  const tx = new Transaction({
    feePayer: relayer.publicKey,
    recentBlockhash: blockhash,
  });
  tx.add(
    SystemProgram.transfer({
      fromPubkey: actor.key.publicKey,
      toPubkey: relayer.publicKey,
      lamports: 1,
    }),
  );
  tx.partialSign(relayer);
  return tx
    .serialize({ requireAllSignatures: false, verifySignatures: false })
    .toString("base64");
};
const headers = {
  "access-control-allow-origin": origin,
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
};
async function person(actor, width, theme) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    colorScheme: theme,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  const user = {
    id: actor.id,
    aud: "authenticated",
    user_metadata: {},
    app_metadata: {},
    created_at: new Date().toISOString(),
  };
  const session = {
    access_token: "local-fixture",
    refresh_token: "fixture",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    expires_in: 3600,
    token_type: "bearer",
    user,
  };
  await context.addCookies([
    {
      name: "vertigo-consumer-auth",
      value:
        "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
      url: origin,
    },
  ]);
  await context.addInitScript(
    (key) => sessionStorage.setItem("sledge-burner", JSON.stringify(key)),
    Array.from(actor.key.secretKey),
  );
  await page.route("https://sledge-auth-fixture.test/**", (r) =>
    r.fulfill({ json: user, headers }),
  );
  await page.route("https://sledge-api.vercel.app/api/v1/**", async (r) => {
    const path = new URL(r.request().url()).pathname.slice(7),
      method = r.request().method();
    const payload = r.request().postDataJSON();
    const reply = (data, status = 200) =>
      r.fulfill({
        status,
        json:
          status === 200
            ? { ok: true, data }
            : { ok: false, error: { code: "UNAVAILABLE", message: data } },
        headers,
      });
    if (method === "OPTIONS") return r.fulfill({ status: 200, headers });
    if (path === "/me")
      return reply({ id: actor.id, displayName: actor.displayName });
    if (path === "/wallets")
      return reply([
        {
          id: actor.id,
          namespace: "solana",
          network: "localnet",
          address: actor.key.publicKey.toBase58(),
        },
      ]);
    if (path === "/groups" || path === `/groups/${groupId}`) {
      const group = {
        id: groupId,
        name: "Match room",
        description: "Friends",
        role: actor === host ? "owner" : "member",
        version: 1,
        visibility: "private",
        rooms: [],
        teams: [],
        members: actors.map((a) => ({
          userId: a.id,
          displayName: a.displayName,
          role: a === host ? "owner" : "member",
        })),
      };
      return reply(path === "/groups" ? [group] : group);
    }
    if (path === "/care/settings")
      return reply({
        onboardingDismissed: true,
        notifications: true,
        operator: false,
      });
    if (path === "/explore")
      return reply({
        pools: [],
        parlays: [],
        live: [],
        streams: [],
        scores: [],
      });
    if (path === `/groups/${groupId}/drafts`)
      return reply(
        created && (actor === host || draft.collaboratorIds.includes(actor.id))
          ? [draft]
          : [],
      );
    if (path === `/groups/${groupId}/parlays`) return reply([summary]);
    if (path === "/drafts" && method === "POST") {
      created = true;
      return reply({ id: draftId });
    }
    if (path === `/drafts/${draftId}`) return reply(draft);
    if (path.endsWith("/collaborators")) {
      draft.collaboratorIds.push(payload.userId);
      return reply({ id: draftId });
    }
    if (path.endsWith("/shared-parlay")) {
      if (method === "POST") {
        if (payload.action === "choose") chosen = true;
        if (payload.action === "pick") {
          draft.picks = draft.picks.filter(
            (p) => p.marketId !== String(payload.index),
          );
          if (payload.outcome)
            draft.picks.push({
              marketId: String(payload.index),
              sourceId,
              criteriaVersion: hash,
              outcomeId: payload.outcome,
              contributorId: actor.id,
            });
          draft.revision++;
          review = null;
          approvals = {};
        }
        if (payload.action === "review") {
          assert.deepEqual(
            payload.shares.map((s) => s.share),
            ["6000000", "4000000"],
          );
          review = {
            revision: draft.revision,
            picks: ["yes", "no"],
            owners: payload.shares,
            digest: String(draft.revision),
            label: draft.name,
          };
          reviewNumber++;
        }
        if (payload.action === "approve")
          approvals[actor.id] = payload.wallet.address;
      }
      return reply(workspace(actor));
    }
    if (path.endsWith("/shared-parlay/ticket") || path.endsWith("/fund")) {
      assert.equal(payload.wallet.address, actor.key.publicKey.toBase58());
      issued = true;
      return reply({
        entry: entryAddress,
        address: parlayAddress,
        transaction: makeTx(actor),
        faucet: false,
      });
    }
    if (path.endsWith("/receipts") && method === "POST") {
      if (actor === host && failReceipt) {
        failReceipt = false;
        return reply("Receipt store temporarily unavailable.", 503);
      }
      return reply(workspace(actor).parlay);
    }
    if (path === "/inbox") return reply([]);
    return reply([]);
  });
  await page.route("https://sledge-rpc-fixture.test/**", async (r) => {
    if (r.request().method() === "OPTIONS")
      return r.fulfill({ status: 200, headers });
    const { id, method } = r.request().postDataJSON();
    const success = { context: { slot: 30 }, value: null };
    let result = success;
    if (method === "sendTransaction") {
      fundMask |= actor === host ? 1 : 2;
      result = "1".repeat(63) + (actor === host ? "1" : "2");
    }
    if (method === "getLatestBlockhash")
      result = {
        context: { slot: 30 },
        value: { blockhash, lastValidBlockHeight: 100 },
      };
    if (method === "getBlockHeight") result = 30;
    if (method === "getSignatureStatuses")
      result = {
        context: { slot: 30 },
        value: [
          {
            slot: 30,
            confirmations: 2,
            err: null,
            confirmationStatus: "confirmed",
            status: { Ok: null },
          },
        ],
      };
    return r.fulfill({ json: { jsonrpc: "2.0", id, result }, headers });
  });
  await page.routeWebSocket("wss://sledge-rpc-fixture.test/**", (ws) => {
    ws.onMessage((raw) => {
      const { id, method } = JSON.parse(String(raw));
      ws.send(
        JSON.stringify({
          jsonrpc: "2.0",
          id,
          result: method === "signatureSubscribe" ? 1 : true,
        }),
      );
      if (method === "signatureSubscribe")
        setTimeout(
          () =>
            ws.send(
              JSON.stringify({
                jsonrpc: "2.0",
                method: "signatureNotification",
                params: {
                  subscription: 1,
                  result: { context: { slot: 30 }, value: { err: null } },
                },
              }),
            ),
          30,
        );
    });
  });
  return { page, context };
}
try {
  const { page: a } = await person(host, 1280, "dark");
  const { page: b } = await person(friend, 390, "light");
  const slips = `${origin}/app#/g/${groupId}/slips`;
  await a.goto(slips);
  const area = (p) =>
    p.getByRole("region", { name: "Collaborative parlay workspace" });
  await area(a)
    .getByRole("textbox", { name: "Slip name" })
    .fill("Saturday ticket");
  await area(a).getByRole("button", { name: "Create shared slip" }).click();
  await area(a)
    .getByRole("button", { name: "Open group parlay", exact: true })
    .click();
  await a.getByRole("option", { name: /Weekend match/ }).click();
  await area(a).getByRole("button", { name: "Use parlay" }).click();
  await area(a)
    .getByRole("group", { name: "Will North win?" })
    .getByRole("button", { name: "Yes", exact: true })
    .click();
  await area(a).getByRole("button", { name: "Choose a co-owner" }).click();
  await a.getByRole("option", { name: "Jordan", exact: true }).click();
  await area(a).getByRole("button", { name: "Add friend" }).click();
  await area(a).getByRole("button", { name: "Copy slip link" }).click();
  await area(a)
    .getByText(/Slip link copied/)
    .waitFor();
  const link = await a.evaluate(() => navigator.clipboard.readText());
  assert.match(link, /app#parlay=/);
  await b.goto(link);
  await area(b).getByRole("heading", { name: "Saturday ticket" }).waitFor();
  assert.equal(
    await area(b).getByRole("group", { name: "Will North win?" }).count(),
    0,
  );
  await area(b)
    .getByRole("group", { name: "Will there be two goals?" })
    .getByRole("button", { name: "No", exact: true })
    .click();
  await area(a).getByLabel("Elena’s share").fill("6");
  await area(a).getByLabel("Jordan’s share").fill("4");
  await area(a).getByRole("button", { name: "Send for approval" }).click();
  await area(a)
    .getByRole("button", { name: /Approve 6.00/ })
    .click();
  await area(b)
    .getByRole("button", { name: /Approve 4.00/ })
    .click();
  await area(a).getByText("2 of 2 approved").waitFor();
  assert.equal(fundMask, 0, "Approval must not broadcast payment");
  await area(a)
    .getByRole("button", { name: "Connect wallet", exact: true })
    .click();
  await area(a)
    .getByRole("button", { name: /Pay my share · 6.00/ })
    .click();
  await area(a)
    .getByText("Your payment was confirmed. Retry saving the receipt below.", {
      exact: true,
    })
    .waitFor({ timeout: 12000 })
    .catch(async (e) => {
      console.error(await area(a).innerText());
      throw e;
    });
  await area(a).getByRole("button", { name: "Retry receipt" }).click();
  await area(a).getByText("Receipt saved.", { exact: true }).waitFor();
  await area(b)
    .getByRole("button", { name: "Connect wallet", exact: true })
    .click();
  await area(b)
    .getByRole("button", { name: /Pay my share · 4.00/ })
    .click();
  await area(b).getByText("Every share is funded.", { exact: false }).waitFor();
  finalized = true;
  await area(b).getByText("Paid 8.00 test USDC", { exact: true }).waitFor();
  await area(a).getByText("Paid 12.00 test USDC", { exact: true }).waitFor();
  await area(b).getByText("Result NO · Correct", { exact: true }).waitFor();
  assert.equal(
    await b.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  if (process.env.SHARED_PARLAY_SCREENSHOTS) {
    await area(a).screenshot({
      path:
        process.env.SHARED_PARLAY_SCREENSHOTS + "/sledge-shared-desktop.png",
    });
    await area(b).screenshot({
      path: process.env.SHARED_PARLAY_SCREENSHOTS + "/sledge-shared-mobile.png",
    });
  }
  assert.deepEqual(errors, []);
  console.log(
    "Two-browser collaborative parlay passed on desktop and mobile, including receipt retry and settlement tracking.",
  );
} finally {
  await browser.close();
}
