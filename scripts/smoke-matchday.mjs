// Isolated browser rehearsal. Mocked auth, API and RPC; no production data or real transactions.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
const origin = process.env.MATCHDAY_UI_ORIGIN ?? "http://127.0.0.1:3301";
assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
const browser = await chromium.launch({
  executablePath: process.env.MATCHDAY_CHROMIUM_PATH || undefined,
});
const host = { id: randomUUID(), displayName: "Maya", key: Keypair.generate() };
const friend = {
  id: randomUUID(),
  displayName: "Rohan",
  key: Keypair.generate(),
};
const gid = randomUUID(),
  publicId = randomUUID(),
  roomId = randomUUID(),
  poolId = randomUUID(),
  parlayId = randomUUID(),
  publicPoolId = randomUUID();
const poolAddress = Keypair.generate().publicKey.toBase58(),
  parlayAddress = Keypair.generate().publicKey.toBase58(),
  publicAddress = Keypair.generate().publicKey.toBase58();
const relayer = Keypair.generate(),
  blockhash = Keypair.generate().publicKey.toBase58();
const closeAt = new Date(Date.now() + 2 * 3600000).toISOString(),
  startsAt = new Date(Date.now() + 3600000).toISOString();
const room = {
  id: roomId,
  name: "Saturday derby",
  description: "Our match room",
  version: 1,
};
const baseGroup = {
  id: gid,
  name: "Weekend XI",
  description: "Friends who watch football",
  visibility: "private",
  version: 1,
  rooms: [room],
  teams: [],
};
const publicGroup = {
  id: publicId,
  name: "Public football",
  visibility: "public",
  version: 1,
  description: "",
  rooms: [],
  teams: [],
};
const privateSummary = {
  id: poolId,
  address: poolAddress,
  groupId: gid,
  roomId,
  question: "Will North win the derby?",
  category: "Football",
  kind: "standard",
  status: "open",
  outcome: "pending",
  closeAt,
  createdAt: new Date().toISOString(),
  yesTotal: "5000000",
  noTotal: "0",
  yesPeople: 1,
  noPeople: 0,
  shareUrl: origin + "/app#pool=" + poolAddress,
};
const publicSummary = {
  ...privateSummary,
  id: publicPoolId,
  groupId: publicId,
  address: publicAddress,
  roomId: null,
  question: "Will the public match have three goals?",
  shareUrl: origin + "/app#pool=" + publicAddress,
  groupName: publicGroup.name,
};
const parlay = {
  id: parlayId,
  groupId: gid,
  address: parlayAddress,
  title: "Derby double",
  mode: "perfect",
  legCount: 2,
  entryFee: "10000000",
  status: "open",
  settlement: "pending",
  closeAt,
  ticketCount: 0,
  pot: "0",
  shareUrl: origin + "/app#slip=" + parlayAddress,
};
let day = null,
  joined = false,
  publicJoined = false,
  stake = false,
  pendingStake = false,
  final = false,
  shared = false,
  removed = false,
  inviteUses = 0,
  privateReadBeforeJoin = 0,
  googleCount = 0,
  txCount = 0;
const inviteToken = "a".repeat(43),
  expiredToken = "b".repeat(43),
  invites = [],
  messages = [];
const errors = [];
const headers = {
  "access-control-allow-origin": origin,
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
};
const member = (a, role) => ({
  userId: a.id,
  displayName: a.displayName,
  role,
});
const groupFor = (a, id) =>
  id === publicId
    ? {
        ...publicGroup,
        role: publicJoined ? "member" : null,
        members: publicJoined ? [member(a, "member")] : [],
      }
    : {
        ...baseGroup,
        role: a === host ? "owner" : joined && !removed ? "member" : null,
        members: [
          member(host, "owner"),
          ...(joined && !removed ? [member(friend, "member")] : []),
        ],
      };
const poolFor = (a, id) => {
  const summary =
    id === poolId
      ? {
          ...privateSummary,
          noTotal: stake ? "5000000" : "0",
          noPeople: stake ? 1 : 0,
          status: final ? "final" : "open",
          outcome: final ? "no" : "pending",
        }
      : publicSummary;
  const mine = id === poolId && a === friend && stake;
  return {
    ...summary,
    creatorName: "Maya",
    criteria:
      "YES if North wins in regulation. NO otherwise. VOID for cancellation.",
    source: "Official match report",
    cluster: "localnet",
    explorerUrl: "https://explorer.solana.com/address/" + summary.address,
    proposed: final ? "no" : "pending",
    settlement: final ? "settled" : "pending",
    objectionEndsAt: null,
    resolveBy: closeAt,
    feeBps: 0,
    minStake: "1000000",
    maxStake: "25000000",
    resolver: host.key.publicKey.toBase58(),
    canPropose: false,
    canObject: false,
    positions: mine
      ? [{ label: "You", side: "no", stake: "5000000", mine: true }]
      : [],
    myStake: { yes: "0", no: mine ? "5000000" : "0" },
    paidOut: final ? "10000000" : "0",
    resolution: null,
    resolutionEvents: [],
    history: [],
  };
};
const user = (a) => ({
  id: a.id,
  aud: "authenticated",
  user_metadata: {},
  app_metadata: {},
  created_at: new Date().toISOString(),
});
const session = (a) => ({
  access_token: "fixture-" + a.id,
  refresh_token: "fixture",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  expires_in: 3600,
  token_type: "bearer",
  user: user(a),
});
const cookie = (a) => ({
  name: "vertigo-consumer-auth",
  value:
    "base64-" + Buffer.from(JSON.stringify(session(a))).toString("base64url"),
  url: origin,
});
function makeTx(a) {
  const tx = new Transaction({
    feePayer: relayer.publicKey,
    recentBlockhash: blockhash,
  });
  tx.add(
    SystemProgram.transfer({
      fromPubkey: a.key.publicKey,
      toPubkey: relayer.publicKey,
      lamports: 1,
    }),
  );
  tx.partialSign(relayer);
  return tx
    .serialize({ requireAllSignatures: false, verifySignatures: false })
    .toString("base64");
}
async function person(a, width, theme, signedIn = false) {
  const context = await browser.newContext({
    viewport: { width, height: 920 },
    colorScheme: process.env.SLEDGE_QA_THEME ?? (theme),
    permissions: ["clipboard-read", "clipboard-write"],
  });
  if (signedIn) await context.addCookies([cookie(a)]);
  await context.addInitScript(
    (key) => sessionStorage.setItem("sledge-burner", JSON.stringify(key)),
    Array.from(a.key.secretKey),
  );
  await context.addInitScript(() => Object.defineProperty(document, "hidden", { get: () => false }));
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://sledge-auth-fixture.test/**", async (r) => {
    const url = new URL(r.request().url());
    if (r.request().method() === "OPTIONS")
      return r.fulfill({ status: 200, headers });
    if (url.pathname.endsWith("/settings"))
      return r.fulfill({ json: { external: { google: true } }, headers });
    if (url.pathname.endsWith("/authorize")) {
      googleCount++;
      // Simulate Google returning to /app with the session that the real callback exchanges.
      await context.addCookies([cookie(a)]);
      return r.fulfill({
        status: 302,
        headers: { ...headers, location: origin + "/app" },
      });
    }
    if (url.pathname.endsWith("/token"))
      return r.fulfill({ json: session(a), headers });
    return r.fulfill({ json: user(a), headers });
  });
  await page.route("https://sledge-api.vercel.app/api/v1/**", async (r) => {
    const req = r.request(),
      url = new URL(req.url()),
      path = url.pathname.slice(7),
      method = req.method(),
      payload = req.postDataJSON();
    const auth = !!req.headers().authorization;
    const reply = (data, status = 200, code = "UNAVAILABLE") =>
      r.fulfill({
        status,
        json:
          status < 300
            ? { ok: true, data }
            : { ok: false, error: { code, message: data } },
        headers,
      });
    if (method === "OPTIONS") return r.fulfill({ status: 200, headers });
    if (path === "/me")
      return auth
        ? reply({ id: a.id, displayName: a.displayName })
        : reply("Sign in to continue.", 401, "AUTH_REQUIRED");
    if (path === "/catalog") return reply({ provenance: "fixture", items: [] });
    if (path === "/explore")
      return reply({
        streams: [],
        live: [],
        scores: [],
        pools: [publicSummary],
        parlays: [],
      });
    if (path === "/groups")
      return reply([
        ...(a === host || (joined && !removed) ? [groupFor(a, gid)] : []),
        ...(publicJoined ? [groupFor(a, publicId)] : []),
      ]);
    if (path === "/resolution/fixtures")
      return reply({
        available: true,
        matches: [
          {
            matchId: 123,
            competition: "PL",
            home: "North",
            away: "South",
            kickoff: startsAt,
            status: "SCHEDULED",
          },
        ],
        table: [],
      });
    if (path.includes("/invites/") && path.endsWith("/preview"))
      return path.includes(expiredToken)
        ? reply("This invite is expired, used or revoked.", 410, "EXPIRED")
        : reply({ name: baseGroup.name });
    if (path.includes("/invites/") && path.endsWith("/accept")) {
      if (!auth) return reply("Sign in", 401, "AUTH_REQUIRED");
      if (path.includes(expiredToken) || removed)
        return reply(
          "This invite is expired, used or revoked.",
          410,
          "EXPIRED",
        );
      if (!joined) {
        joined = true;
        inviteUses++;
      }
      return reply({ id: gid });
    }
    if (path === "/wallets")
      return reply([
        {
          id: a.id,
          namespace: "solana",
          network: "localnet",
          address: a.key.publicKey.toBase58(),
        },
      ]);
    if (path === "/care/settings")
      return reply({
        onboardingDismissed: true,
        notifications: true,
        operator: false,
      });
    if (path === "/transactions") return reply("Not found", 404, "NOT_FOUND");
    if (path.startsWith("/markets/by-address/") && path.endsWith(publicAddress))
      return reply({ id: publicPoolId, groupId: publicId });
    if (path === `/groups/${publicId}/join`) {
      publicJoined = true;
      return reply({ id: publicId });
    }
    if (path === `/groups/${publicId}`) return reply(groupFor(a, publicId));
    if (
      path === `/groups/${publicId}/invites` ||
      path === `/groups/${publicId}/drafts`
    )
      return reply([]);
    if (
      (path.startsWith("/groups/" + gid) ||
        path.startsWith("/pools/" + poolId)) &&
      a === friend &&
      (!joined || removed)
    ) {
      privateReadBeforeJoin++;
      return reply("Group not found.", 404, "NOT_FOUND");
    }
    if (path === `/groups/${gid}`) return reply(groupFor(a, gid));
    if (path === `/groups/${gid}/invites`) {
      if (method === "POST") {
        assert.equal(a, host);
        invites.push({
          id: randomUUID(),
          expiresAt: closeAt,
          maxUses: 5,
          uses: 0,
          revoked: false,
        });
        return reply({ token: inviteToken });
      }
      return reply(invites);
    }
    if (path === `/groups/${gid}/matchdays`) {
      if (method === "POST") {
        assert.equal(a, host);
        assert.equal(payload.existingRoomId, roomId);
        assert.deepEqual(payload.parlayIds, [parlayId]);
        const { existingRoomId, ...input } = payload;
        day = { ...input, roomId, version: 1, poolIds: [poolId] };
        room.name = day.name;
        room.description = day.description;
        return reply({ roomId }, 201);
      }
      return reply(day ? [day] : []);
    }
    if (path === `/groups/${gid}/matchdays/${roomId}` && method === "PATCH") {
      assert.equal(a, host);
      assert.equal(payload.version, day.version);
      day = { ...day, ...payload, version: day.version + 1 };
      return reply({ roomId });
    }
    if (path.endsWith("/recap-ranks")) return reply([]);
    if (path.endsWith("/rematch")) return reply(null);
    if (path.endsWith("/score"))
      return reply({
        title: "North vs South",
        scoreline: "1 – 0",
        status: "IN_PLAY",
        source: "football-data.org",
        updatedAt: new Date().toISOString(),
      });
    if (path.endsWith("/calls")) {
      if (method === "POST") {
        assert.equal(a, friend);
        assert(stake);
        assert.equal(payload.poolId, poolId);
        assert.equal(payload.side, "no");
        shared = true;
        return reply({ shared: true });
      }
      return reply({
        shared: shared
          ? [
              {
                poolId,
                userId: friend.id,
                displayName: friend.displayName,
                side: "no",
              },
            ]
          : [],
        eligible:
          a === friend && stake && !final ? [{ poolId, side: "no" }] : [],
      });
    }
    if (path === `/groups/${gid}/pools`) return reply([poolFor(a, poolId)]);
    if (path === `/groups/${gid}/parlays`) return reply([parlay]);
    if (path === `/groups/${publicId}/pools`) return reply([publicSummary]);
    if (path === `/groups/${publicId}/parlays`) return reply([]);
    if (path === `/pools/${poolId}` || path === `/pools/${publicPoolId}`)
      return reply(poolFor(a, path.includes(poolId) ? poolId : publicPoolId));
    if (path === `/pools/${poolId}/stake`) {
      assert.equal(a, friend);
      assert.equal(payload.side, "no");
      assert.equal(payload.amount, "5000000");
      assert.equal(payload.wallet.address, a.key.publicKey.toBase58());
      pendingStake = true;
      return reply({
        address: poolAddress,
        transaction: makeTx(a),
        faucet: false,
      });
    }
    if (path === `/pools/${poolId}/receipts`) {
      assert(pendingStake);
      assert.equal(payload.kind, "stake");
      stake = true;
      return reply(poolFor(a, poolId));
    }
    if (path.endsWith("/messages")) {
      if (method === "POST") {
        assert.equal(payload.roomId, roomId);
        const m = {
          id: randomUUID(),
          seq: messages.length + 1,
          groupId: gid,
          roomId,
          kind: "text",
          author: member(a, a === host ? "owner" : "member"),
          body: payload.body,
          refId: null,
          embed: null,
          createdAt: new Date().toISOString(),
          canDelete: true,
        };
        messages.push(m);
        return reply(m);
      }
      const after = Number(url.searchParams.get("after") ?? 0);
      return reply({
        messages: messages.filter((m) => m.seq > after),
        removed: [],
        cursor: messages.length,
        canPost: true,
      });
    }
    if (path === "/account/details" || path === "/account/portfolio")
      return reply("Not enabled", 503, "UNAVAILABLE");
    return reply([]);
  });
  await page.route("https://sledge-rpc-fixture.test/**", async (r) => {
    if (r.request().method() === "OPTIONS")
      return r.fulfill({ status: 200, headers });
    const { id, method } = r.request().postDataJSON();
    let result = { context: { slot: 30 }, value: null };
    if (method === "sendTransaction") {
      txCount++;
      result = "1".repeat(64);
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
  await page.routeWebSocket("wss://sledge-rpc-fixture.test/**", (ws) =>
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
    }),
  );
  return { page, context };
}
try {
  const { page: a } = await person(host, 1280, "dark", true);
  const { page: b } = await person(friend, 390, "light");
  const hub = (p) => p.getByRole("region", { name: "Matchday hub" });
  const entry = (p) =>
    p.getByRole("region", { name: "Invitation and prediction" });
  await a.goto(origin + "/app#/g/" + gid + "/matchdays");
  await hub(a)
    .getByRole("button", { name: "New matchday", exact: true })
    .click();
  const dialog = a.getByRole("dialog");
  // Select an existing group room, then pick the linked football fixture.
  await dialog
    .getByRole("button", { name: /Use a room|Create a new room/ })
    .click();
  await a.getByRole("option", { name: "Saturday derby" }).click();
  await dialog
    .getByRole("button", { name: /Official fixture|No linked score/ })
    .click();
  await a.getByRole("option", { name: /North vs South/ }).click();
  await dialog.getByRole("checkbox", { name: /Derby double/ }).check();
  await dialog
    .getByRole("button", { name: "Create matchday", exact: true })
    .click();
  await hub(a)
    .getByRole("heading", { name: "North vs South", exact: true })
    .waitFor();
  await hub(a).getByText("1 – 0", { exact: true }).waitFor();
  await hub(a).getByText("Derby double", { exact: true }).waitFor();
  await hub(a).getByRole("button", { name: "Edit matchday" }).click();
  await a
    .getByRole("dialog")
    .getByLabel("Message to your group (optional)")
    .fill("Bring your predictions before kickoff.");
  await a
    .getByRole("dialog")
    .getByRole("button", { name: "Save matchday" })
    .click();
  await hub(a)
    .getByText("Bring your predictions before kickoff.", { exact: true })
    .waitFor();
  assert.equal(day.version, 2);
  await hub(a).getByRole("button", { name: "Invite to this pool" }).click();
  await a
    .getByRole("dialog")
    .getByRole("button", { name: "Generate invite" })
    .click();
  const input = a.getByRole("dialog").locator(".invite-link input");
  await input.waitFor();
  const link = await input.inputValue();
  assert(link.includes("to=pool") && link.includes(poolId));
  await a
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await b.goto(link);
  await entry(b).getByRole("heading", { name: "Join Weekend XI" }).waitFor();
  assert.equal(
    privateReadBeforeJoin,
    0,
    "Private data must not be requested before acceptance",
  );
  assert.equal(
    await b.getByText(privateSummary.question, { exact: true }).count(),
    0,
  );
  if (process.env.MATCHDAY_SCREENSHOTS) {
    await b.screenshot({
      path: process.env.MATCHDAY_SCREENSHOTS + "/invite-mobile.png",
    });
    await a.evaluate(() => {
      const el = document.querySelector(".chan-body");
      if (el) el.scrollTop = 0;
    });
    await a.screenshot({
      path: process.env.MATCHDAY_SCREENSHOTS + "/matchday-hero-desktop.png",
    });
  }
  await entry(b).getByRole("button", { name: "Sign in to continue" }).click();
  await b
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await b.reload();
  await entry(b).getByRole("heading", { name: "Join Weekend XI" }).waitFor();
  await entry(b).getByRole("button", { name: "Sign in to continue" }).click();
  await b
    .getByRole("dialog")
    .getByRole("button", { name: /Continue with Google/ })
    .click();
  const pool = b.getByRole("dialog", { name: "Pool" });
  await pool.getByRole("heading", { name: privateSummary.question }).waitFor();
  assert.equal(googleCount, 1);
  assert.equal(inviteUses, 1);
  assert.equal(privateReadBeforeJoin, 0);
  // Refresh before funding: same destination must recover without accepting or paying twice.
  await pool.getByRole("button", { name: "Back NO", exact: true }).click();
  await pool.getByLabel("Amount", { exact: true }).fill("5.0");
  await b.reload();
  await pool.getByRole("heading", { name: privateSummary.question }).waitFor();
  assert.equal(
    await pool
      .getByRole("button", { name: "Back NO", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    await pool.getByLabel("Amount", { exact: true }).inputValue(),
    "5.0",
  );
  await pool.getByRole("button", { name: /Connect wallet to stake/ }).click();
  await pool.getByRole("button", { name: /Stake 5.00 on NO/ }).click();
  await pool
    .getByText("You backed NO with 5 test USDC.", { exact: true })
    .waitFor();
  assert(stake);
  assert.equal(txCount, 1);
  await pool.getByRole("button", { name: "Close", exact: true }).click();
  await hub(b)
    .getByRole("heading", { name: "North vs South", exact: true })
    .waitFor();
  await hub(b)
    .getByRole("button", { name: "Share my NO call", exact: true })
    .click();
  await hub(a).getByText("Rohan", { exact: true }).first().waitFor();
  assert(shared);
  await hub(b).getByRole("button", { name: "Chat", exact: true }).click();
  const composer = hub(b).locator("textarea").last();
  await composer.fill("Come on South!");
  await hub(b).getByRole("button", { name: "Send message" }).click();
  await hub(b).getByText("Come on South!", { exact: true }).waitFor();
  await hub(a).getByRole("button", { name: "Chat", exact: true }).click();
  await hub(a).getByText("Come on South!", { exact: true }).waitFor();
  final = true;
  await hub(a).getByRole("button", { name: "Results & rankings" }).click();
  await hub(a).getByText("100%", { exact: true }).waitFor();
  await hub(b).getByRole("button", { name: "Results & rankings" }).click();
  await hub(b).getByText("1/1 correct", { exact: true }).waitFor();
  assert.equal(
    await b.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  if (process.env.MATCHDAY_SCREENSHOTS) {
    await a.screenshot({
      path: process.env.MATCHDAY_SCREENSHOTS + "/matchday-desktop.png",
    });
    await b.screenshot({
      path: process.env.MATCHDAY_SCREENSHOTS + "/matchday-mobile.png",
    });
  }
  await b.setViewportSize({ width: 320, height: 850 });
  assert.equal(
    await b.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  // Expired invite must be readable and must not request private data or accept it.
  const { page: guest } = await person(friend, 390, "dark");
  await guest.goto(origin + "/app#invite=" + expiredToken);
  await entry(guest)
    .getByRole("alert")
    .filter({ hasText: "expired" })
    .waitFor();
  assert(
    await entry(guest)
      .getByRole("button", { name: "Sign in to continue" })
      .isDisabled(),
  );
  await guest.goto(origin + "/app#pool=" + publicAddress + "&side=no");
  await entry(guest)
    .getByRole("heading", { name: publicSummary.question })
    .waitFor();
  assert.equal(
    await entry(guest)
      .getByRole("button", { name: /No 0.00 staked/ })
      .getAttribute("aria-pressed"),
    "true",
  );
  await entry(guest)
    .getByRole("button", { name: "Sign in to continue" })
    .click();
  await guest
    .getByRole("dialog")
    .getByRole("button", { name: /Local.*wallet|Burner/i })
    .click();
  await guest
    .getByRole("dialog", { name: "Pool" })
    .getByRole("heading", { name: publicSummary.question })
    .waitFor();
  assert(publicJoined);
  removed = true;
  await b.goto(origin + "/app?removed=1#/g/" + gid + "/matchdays/" + roomId);
  await b.getByRole("alert").filter({ hasText: "Group not found" }).waitFor();
  assert.equal(
    await b.getByText(privateSummary.question, { exact: true }).count(),
    0,
  );
  assert.equal(txCount, 1, "Viewing or joining must not send a transaction");
  assert.deepEqual(errors, []);
  console.log(
    "PASS: host schedule, fixture selection, attached parlay, private invite, canceled sign-in/reload, Google return, target pool recovery, one confirmed prediction, opt-in calls, chat, final rankings, expired invite, public wallet sign-in and responsive desktop/mobile.",
  );
} finally {
  await browser.close();
}
