// Browser rehearsal against a locally built app. Every API and auth call is intercepted.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

const origin = process.env.ACTIVITY_UI_ORIGIN ?? "http://127.0.0.1:3304";
assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
const browser = await chromium.launch({
  executablePath: process.env.ACTIVITY_CHROMIUM_PATH || undefined,
});
const host = { id: randomUUID(), displayName: "Maya", role: "owner" };
const friend = { id: randomUUID(), displayName: "Rohan", role: "member" };
const groupId = randomUUID(),
  draftId = randomUUID(),
  inviteId = randomUUID(),
  poolId = randomUUID();
const poolAddress = "1".repeat(32),
  sig = "2".repeat(87),
  stamp = new Date().toISOString();
const parlayId = randomUUID();
const groupPath = `/groups/${groupId}`;
const group = {
  id: groupId,
  name: "Derby day",
  description: "Match predictions with friends",
  visibility: "private",
  version: 1,
  rooms: [],
  teams: [],
};
const draft = {
  id: draftId,
  groupId,
  name: "Derby double",
  ownerId: host.id,
  revision: 1,
  collaboratorIds: [friend.id],
  picks: [],
};
const closeAt = new Date(Date.now() - 60000).toISOString();
const pool = {
  id: poolId,
  address: poolAddress,
  groupId,
  roomId: null,
  creatorName: host.displayName,
  question: "Will North win?",
  criteria: "Official result",
  source: "Official report",
  category: "Football",
  kind: "standard",
  status: "final",
  proposed: "yes",
  outcome: "yes",
  closeAt,
  resolveBy: closeAt,
  createdAt: stamp,
  yesTotal: "5000000",
  noTotal: "5000000",
  yesPeople: 1,
  noPeople: 1,
  feeBps: 0,
  minStake: "1000000",
  maxStake: "25000000",
  cluster: "localnet",
  myStake: { yes: "5000000", no: "0" },
  canPropose: false,
  canObject: false,
  positions: [],
  resolution: null,
  resolutionEvents: [],
  history: [],
  settlement: "settled",
  paidOut: "10000000",
  explorerUrl: "https://explorer.solana.com/address/" + poolAddress,
  shareUrl: origin + "/app#pool=" + poolAddress,
};
const headers = {
  "access-control-allow-origin": origin,
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
};
let sent = false,
  joined = false,
  approved = false,
  funded = false,
  paid = false,
  revoked = false;
let failRefresh = false;
const marks = new Map();
const errors = [];
const slipTarget = { kind: "slip", groupId, draftId };
const notice = (id, kind, title, detail, target, needsAction = false) => ({
  id,
  kind,
  title,
  detail,
  target,
  needsAction,
  readAt: marks.get(id) ?? null,
  occurredAt: stamp,
});
const readFeed = (actor) => {
  if (actor === host) return { items: [], partial: false };
  if (!sent) return { items: [], partial: false };
  if (!joined)
    return {
      items: [
        notice(
          "invite:" + inviteId,
          "invite",
          group.name,
          "Maya invited you to join.",
          revoked ? null : { kind: "invite", inviteId },
          !revoked,
        ),
      ],
      partial: false,
    };
  const items = [
    notice(
      "approval:" + draftId + ":1",
      "approval",
      draft.name,
      approved
        ? "You've approved this review."
        : "Review the picks and your share.",
      slipTarget,
      !approved,
    ),
    notice(
      "result:pool:" + poolId,
      "result",
      pool.question,
      "Final result: YES.",
      { kind: "pool", address: poolAddress },
    ),
  ];
  if (approved)
    items.unshift(
      notice(
        "funding:" + draftId + ":1",
        "funding",
        draft.name,
        funded
          ? "Your 4 test USDC share is funded."
          : "Your 4 test USDC share is due.",
        slipTarget,
        !funded,
      ),
    );
  if (paid)
    items.push(
      notice(
        "payout:" + poolId + ":paid",
        "payout",
        pool.question,
        "Payout confirmed: 10 test USDC.",
        { kind: "receipt", signature: sig, network: "devnet" },
      ),
    );
  return { items, partial: false };
};
async function person(actor, width, theme) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    colorScheme: process.env.SLEDGE_QA_THEME ?? (theme),
  });
  const user = {
    id: actor.id,
    aud: "authenticated",
    user_metadata: {},
    app_metadata: {},
    created_at: stamp,
  };
  const session = {
    access_token: "fixture-" + actor.id,
    refresh_token: "fixture-token",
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
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://sledge-auth-fixture.test/**", (r) =>
    r.fulfill({ json: user, headers }),
  );
  await page.route("https://sledge-api.vercel.app/api/v1/**", async (r) => {
    const req = r.request(),
      path = new URL(req.url()).pathname.slice(7),
      method = req.method(),
      payload = req.postDataJSON();
    const reply = (data, status = 200, code = "UNAVAILABLE") =>
      r.fulfill({
        status,
        headers,
        json:
          status < 300
            ? { ok: true, data }
            : { ok: false, error: { code, message: data } },
      });
    if (method === "OPTIONS") return reply(null);
    if (path === "/me")
      return reply({ id: actor.id, displayName: actor.displayName });
    if (path === "/activity") {
      if (failRefresh && actor === friend)
        return reply("Activity temporarily unavailable", 500, "INTERNAL");
      return reply(readFeed(actor));
    }
    if (path === "/activity/read") {
      assert.equal(actor, friend);
      for (const id of payload.ids) marks.set(id, stamp);
      return reply({ readAt: stamp });
    }
    if (path === groupPath + "/activity-invites") {
      assert.equal(actor, host);
      if (method === "POST") {
        assert.equal(payload.username, "rohan");
        sent = true;
        revoked = false;
        return reply({ id: inviteId }, 201);
      }
      return reply(
        sent
          ? [
              {
                id: inviteId,
                username: "rohan",
                expiresAt: new Date(Date.now() + 86400000).toISOString(),
                status: joined ? "accepted" : revoked ? "revoked" : "pending",
              },
            ]
          : [],
      );
    }
    if (path === groupPath + "/activity-invites/" + inviteId + "/revoke") {
      assert.equal(actor, host);
      revoked = true;
      return reply({ id: inviteId });
    }
    if (path === `/activity/invites/${inviteId}/respond`) {
      assert.equal(actor, friend);
      assert(payload.accept);
      assert(sent && !revoked);
      joined = true;
      return reply({ groupId });
    }
    const member = actor === host || joined;
    const detail = {
      ...group,
      role: actor.role,
      members: [host, ...(joined ? [friend] : [])].map((m) => ({
        userId: m.id,
        displayName: m.displayName,
        role: m.role,
      })),
    };
    if (path === "/groups") return reply(member ? [detail] : []);
    if (path === groupPath)
      return member
        ? reply(detail)
        : reply("Group not found", 404, "NOT_FOUND");
    if (path === groupPath + "/drafts") return reply([draft]);
    if (path === "/drafts/" + draftId)
      return member ? reply(draft) : reply("Draft not found", 404, "NOT_FOUND");
    if (path === `/drafts/${draftId}/shared-parlay`)
      return reply({
        draft,
        parlay: {
          id: parlayId,
          groupId,
          address: poolAddress,
          title: "Derby parlay",
          mode: "perfect",
          closeAt: new Date(Date.now() + 3600000).toISOString(),
          status: "open",
          canBuy: true,
          legsVerified: true,
          maxTeam: 2,
          legsHash: "test",
          entryFee: "10000000",
          legs: [
            {
              index: 0,
              question: "Will North win?",
              criteria: "Official report",
              result: "pending",
              stage: "pending",
            },
            {
              index: 1,
              question: "Will South score?",
              criteria: "Official report",
              result: "pending",
              stage: "pending",
            },
          ],
        },
        reviewNumber: 1,
        review: null,
        approvals: {},
        ticket: null,
        entryAddress: null,
        canLaunch: false,
        ticketConflict: false,
      });
    if (path === "/markets/by-address/" + poolAddress)
      return reply({ id: poolId, groupId });
    if (path === "/pools/" + poolId)
      return member ? reply(pool) : reply("Pool not found", 404, "NOT_FOUND");
    if (path === "/explore")
      return reply({
        streams: [],
        live: [],
        scores: [],
        parlays: [],
        pools: [],
      });
    if (path === "/catalog") return reply({ provenance: "fixture", items: [] });
    if (path === "/care/settings")
      return reply({
        onboardingDismissed: true,
        notifications: true,
        operator: false,
      });
    if (path === "/transactions" || path.endsWith("/payouts"))
      return reply("Not found", 404, "NOT_FOUND");
    if (path.endsWith("/streams/current")) return reply(null);
    if (path.endsWith("/messages"))
      return reply({ messages: [], removed: [], cursor: 0, canPost: true });
    return reply([]);
  });
  return page;
}
const activity = (page) =>
  page.getByRole("region", { name: "Notifications", exact: true });
const hasText = (page, text) =>
  activity(page).getByText(text, { exact: true }).waitFor();
try {
  const a = await person(host, 1280, "dark"),
    b = await person(friend, 390, "light");
  await a.goto(origin + `/app#/g/${groupId}/matchdays`);
  await b.goto(origin + "/app#/activity");
  await hasText(b, "You're all caught up.");
  await a.getByRole("button", { name: "Invite people", exact: true }).click();
  const invites = a.getByRole("region", { name: "Invite by username" });
  await invites
    .getByRole("textbox", { name: "Sledge username" })
    .fill("@rohan");
  await invites
    .getByRole("button", { name: "Send invite", exact: true })
    .click();
  await invites.getByText("Invitation sent.", { exact: true }).waitFor();
  await activity(b)
    .getByRole("button", { name: "Refresh", exact: true })
    .click();
  await hasText(b, "Maya invited you to join.");
  assert.equal(
    await b.locator(".product-header .product-count").textContent(),
    "1",
  );
  await activity(b)
    .getByRole("button", { name: "Accept invite", exact: true })
    .click();
  await b
    .getByRole("heading", { name: "Your matchdays", exact: true })
    .waitFor();
  assert(joined);
  // Navigate from the group using the app's hash route, then follow a same-tab slip deep link.
  await b.goto(origin + "/app?qa=activity#/activity");
  await activity(b)
    .getByRole("button", { name: "Needs action", exact: true })
    .click();
  await activity(b)
    .getByRole("link", { name: "Review slip", exact: true })
    .click();
  await b
    .getByRole("region", { name: "Collaborative parlay workspace" })
    .getByRole("heading", { name: draft.name, exact: true })
    .waitFor();
  await b.locator(".shared-review-heading:focus").waitFor();
  assert(marks.has("approval:" + draftId + ":1"));
  approved = true;
  await b.goto(origin + "/app?qa=funding#/activity");
  await activity(b)
    .getByRole("link", { name: "Open funding", exact: true })
    .click();
  await b
    .getByRole("region", { name: "Collaborative parlay workspace" })
    .getByRole("heading", { name: draft.name, exact: true })
    .waitFor();
  await b.locator(".shared-review-heading:focus").waitFor();
  funded = true;
  paid = true;
  await b.goto(origin + "/app?qa=results#/activity");
  await hasText(b, "Your 4 test USDC share is funded.");
  assert.equal(
    await activity(b)
      .getByRole("link", { name: "Open funding", exact: true })
      .count(),
    0,
  );
  await activity(b)
    .getByRole("button", { name: "Results", exact: true })
    .click();
  await activity(b)
    .getByRole("link", { name: "View result", exact: true })
    .click();
  const market = b.getByRole("dialog", { name: "Pool", exact: true });
  await market
    .getByRole("heading", { name: pool.question })
    .waitFor()
    .catch(async (error) => {
      console.error(
        "After result link",
        b.url(),
        errors,
        (await b.locator("body").innerText()).slice(0, 1800),
      );
      throw error;
    });
  await market.getByRole("button", { name: "Close", exact: true }).click();
  await b.goto(origin + "/app?qa=payout#/activity");
  await activity(b)
    .getByRole("button", { name: "Payouts", exact: true })
    .click();
  await hasText(b, "Payout confirmed: 10 test USDC.");
  assert.equal(
    await activity(b)
      .getByRole("link", { name: /View transaction/ })
      .getAttribute("href"),
    "https://explorer.solana.com/tx/" + sig + "?cluster=devnet",
  );
  await activity(b)
    .getByRole("button", { name: "Mark all read", exact: true })
    .click();
  await activity(b)
    .getByRole("button", { name: "Mark all read", exact: true })
    .waitFor({ state: "hidden" });
  await b.reload();
  await hasText(b, "Payout confirmed: 10 test USDC.");
  assert.equal(await b.locator(".product-header .product-count").count(), 0);
  failRefresh = true;
  await activity(b)
    .getByRole("button", { name: "Refresh", exact: true })
    .click();
  await activity(b)
    .getByRole("alert")
    .filter({ hasText: "Activity temporarily unavailable" })
    .waitFor();
  await hasText(b, "Payout confirmed: 10 test USDC.");
  failRefresh = false;
  await activity(b)
    .getByRole("button", { name: "Refresh", exact: true })
    .click();
  await activity(b).getByRole("alert").waitFor({ state: "hidden" });
  for (const width of [390, 320]) {
    await b.setViewportSize({ width, height: 850 });
    assert.equal(
      await b.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  if (process.env.ACTIVITY_SCREENSHOTS) {
    await activity(b).getByRole("button", { name: "All", exact: true }).click();
    await b.setViewportSize({ width: 390, height: 850 });
    await b.screenshot({
      path: process.env.ACTIVITY_SCREENSHOTS + "/activity-mobile.png",
    });
    await b.setViewportSize({ width: 1280, height: 920 });
    await b.screenshot({
      path: process.env.ACTIVITY_SCREENSHOTS + "/activity-desktop.png",
    });
  }
  assert.deepEqual(errors, []);
  console.log(
    "Activity browser rehearsal passed: addressed invite, acceptance, direct slip links, funding cleared, final pool link, payout receipt link, read state, retry and 1280/390/320 widths.",
  );
} finally {
  await browser.close();
}
