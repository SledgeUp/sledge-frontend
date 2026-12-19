// Local-only QA for the four community features. Auth, API and chain results are fixtures.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Keypair } from "@solana/web3.js";
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
const origin = process.env.COMMUNITY_UI_ORIGIN ?? "http://127.0.0.1:3316";
assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
const browser = await chromium.launch({
  executablePath: process.env.COMMUNITY_CHROMIUM_PATH,
});
const shots = process.env.COMMUNITY_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const headers = {
  "access-control-allow-origin": origin,
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
};

async function run(width, theme) {
  const uid = randomUUID(),
    gid = randomUUID(),
    pid = randomUUID(),
    roomId = randomUUID(),
    poolId = randomUUID(),
    parlayId = randomUUID();
  const address = Keypair.generate().publicKey.toBase58(),
    parlayAddr = Keypair.generate().publicKey.toBase58();
  const wallet = Keypair.generate().publicKey.toBase58();
  const stamp = new Date().toISOString(),
    close = new Date(Date.now() + 86400000).toISOString();
  const user = {
    id: uid,
    aud: "authenticated",
    user_metadata: {},
    app_metadata: {},
    created_at: stamp,
  };
  const session = {
    access_token: "fixture-" + uid,
    refresh_token: "fixture",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    expires_in: 3600,
    token_type: "bearer",
    user,
  };
  const cookie = {
    url: origin,
    name: "vertigo-consumer-auth",
    value:
      "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
  };
  const member = { userId: uid, displayName: "Maya", role: "owner" };
  let joined = false,
    authenticated = false,
    failStats = false;
  let group = {
    id: gid,
    name: "Friday Football Club",
    description: "Our weekly derby predictions",
    visibility: "public",
    version: 1,
    role: null,
    rooms: [],
    teams: [],
    members: [],
  };
  const privateGroup = {
    ...group,
    id: pid,
    name: "Private friends",
    visibility: "private",
    role: "owner",
  };
  const day = {
    roomId,
    name: "Derby Night",
    description: "Watch the match together",
    sport: "football",
    startsAt: close,
    score: null,
    version: 1,
    poolIds: [poolId],
    parlayIds: [parlayId],
  };
  let days = [day],
    templates = [];
  const receipts = [
    {
      id: randomUUID(),
      poolId,
      address,
      groupId: gid,
      question: "Will North win the derby?",
      side: "yes",
      amount: "5000000",
      signature: "1".repeat(64),
      explorerUrl: "https://explorer.solana.com/tx/" + "1".repeat(64),
      status: "final",
      outcome: "yes",
      createdAt: stamp,
    },
  ];
  const pool = {
    id: poolId,
    address,
    groupId: gid,
    roomId,
    question: receipts[0].question,
    category: "Football",
    kind: "standard",
    status: "final",
    outcome: "yes",
    closeAt: stamp,
    yesTotal: "12000000",
    noTotal: "4000000",
    yesPeople: 2,
    noPeople: 1,
    shareUrl: origin + "/app#pool=" + address,
    createdAt: stamp,
    creatorName: "Maya",
    criteria: "Use the official result",
    source: "Official report",
    cluster: "localnet",
    explorerUrl: "https://explorer.solana.com/address/" + address,
    proposed: "yes",
    settlement: "settled",
    objectionEndsAt: stamp,
    resolveBy: close,
    feeBps: 0,
    minStake: "1000000",
    maxStake: "25000000",
    resolver: wallet,
    canPropose: false,
    canObject: false,
    positions: [],
    myStake: { yes: "5000000", no: "0" },
    paidOut: "16000000",
    resolution: null,
    resolutionEvents: [],
    history: [],
  };
  const parlay = {
    id: parlayId,
    address: parlayAddr,
    groupId: gid,
    title: "Derby double",
    mode: "perfect",
    legCount: 2,
    entryFee: "10000000",
    status: "final",
    settlement: "settled",
    closeAt: stamp,
    ticketCount: 1,
    pot: "10000000",
    shareUrl: origin + "/app#slip=" + parlayAddr,
    creatorName: "Maya",
    cluster: "localnet",
    explorerUrl: "https://explorer.solana.com/address/" + parlayAddr,
    legsHash: "0".repeat(64),
    legsVerified: false,
    legs: [
      {
        index: 0,
        question: "North win?",
        criteria: "Official result",
        result: "yes",
      },
      {
        index: 1,
        question: "Two goals?",
        criteria: "Official result",
        result: "yes",
      },
    ],
    maxTeam: 2,
    objectionEndsAt: null,
    resolveBy: close,
    resolver: wallet,
    canBuy: false,
    canSetResults: false,
    canPropose: false,
    canObject: false,
    tickets: [
      {
        address: Keypair.generate().publicKey.toBase58(),
        label: "Our shared ticket",
        picks: ["yes", "no"],
        owners: [
          {
            label: "Maya",
            wallet,
            share: "6000000",
            funded: true,
            mine: true,
            payout: "6000000",
          },
        ],
        locked: true,
        correct: 1,
        alive: false,
        score: 1,
        estimate: null,
        mine: true,
        canFund: false,
      },
    ],
    maxScore: 2,
    winners: 1,
    paidOut: "10000000",
    createdAt: stamp,
  };
  const context = await browser.newContext({
    viewport: { width, height: width > 600 ? 900 : 844 },
    isMobile: width < 500,
    hasTouch: width < 500,
    colorScheme: process.env.SLEDGE_QA_THEME ?? (theme),
    permissions: ["clipboard-read", "clipboard-write"],
    acceptDownloads: true,
  });
  const errors = [],
    calls = [];
  try {
    const page = await context.newPage();
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    await page.route("**/*", (r) =>
      new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
    );
    await page.route("https://sledge-auth-fixture.test/**", async (r) => {
      const url = new URL(r.request().url());
      if (url.pathname.endsWith("/settings"))
        return r.fulfill({ headers, json: { external: { google: true } } });
      if (url.pathname.endsWith("/authorize")) {
        authenticated = true;
        await context.addCookies([cookie]);
        return r.fulfill({
          status: 302,
          headers: { ...headers, location: origin + "/app" },
        });
      }
      return r.fulfill({ headers, json: user });
    });
    const dto = (g) => ({
      ...g,
      members: g.id === gid ? (joined ? 5 : 4) : 1,
      activity7d: 12,
      openPools: 1,
      openParlays: 1,
      categories: g.id === gid ? ["Football"] : ["Cricket"],
      nextMatchday: { name: day.name, startsAt: close },
    });
    await page.route("https://sledge-api.vercel.app/api/v1/**", async (r) => {
      const req = r.request(),
        url = new URL(req.url()),
        path = url.pathname.slice(7),
        method = req.method(),
        body = req.postDataJSON();
      const auth = !!req.headers().authorization;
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
        return auth
          ? reply({ id: uid, displayName: "Maya" })
          : reply("Sign in", 401, "AUTH_REQUIRED");
      if (path === "/groups")
        return reply([group, ...(auth ? [privateGroup] : [])]);
      if (path === "/groups/" + gid) return reply(group);
      if (path === "/groups/" + gid + "/join") {
        assert(auth);
        joined = true;
        group = {
          ...group,
          role: "owner",
          members: [member],
          rooms: [
            {
              id: roomId,
              name: day.name,
              description: day.description,
              version: 1,
            },
          ],
        };
        return reply({ id: gid });
      }
      if (path === "/community/groups") {
        const q = url.searchParams;
        calls.push(
          "directory:" +
            q.get("scope") +
            ":" +
            q.get("category") +
            ":" +
            q.get("sort"),
        );
        const groups =
          q.get("scope") === "mine"
            ? [...(joined ? [group] : []), privateGroup]
            : [group];
        return reply({
          groups: groups
            .map(dto)
            .filter(
              (g) =>
                (q.get("category") === "all" ||
                  g.categories.includes(q.get("category"))) &&
                g.name.toLowerCase().includes(q.get("q").toLowerCase()),
            ),
          nextOffset: null,
        });
      }
      if (path === "/community/groups/" + gid)
        return reply({
          group: dto(group),
          pools: [
            {
              question: "Will North win the next game?",
              address,
              category: "Football",
              closeAt: close,
            },
          ],
          parlays: [
            {
              title: parlay.title,
              address: parlayAddr,
              legCount: 2,
              closeAt: close,
            },
          ],
          matchdays: [{ name: day.name, startsAt: close, sport: "football" }],
        });
      if (path === "/account/prediction-stats") {
        assert(auth);
        const period = url.searchParams.get("period");
        calls.push("stats:" + period);
        return failStats
          ? reply("Unavailable", 503)
          : reply({
              period,
              pools: {
                total: 4,
                correct: 2,
                incorrect: 1,
                pending: 1,
                unscored: 0,
                unavailable: 0,
              },
              categories: [{ category: "Football", correct: 2, incorrect: 1 }],
              parlays: {
                total: 2,
                pending: 1,
                resolved: 1,
                incomplete: 0,
                unavailable: 0,
                correctLegs: 3,
                scoredLegs: 4,
              },
            });
      }
      if (path === "/markets/receipts") return reply(auth ? receipts : []);
      if (path === "/markets/parlay-receipts")
        return reply(
          auth
            ? [
                {
                  id: randomUUID(),
                  parlayId,
                  address: parlayAddr,
                  groupId: gid,
                  title: parlay.title,
                  kind: "fund",
                  entry: null,
                  amount: "4000000",
                  signature: "2".repeat(64),
                  explorerUrl:
                    "https://explorer.solana.com/tx/" + "2".repeat(64),
                  status: "final",
                  settlement: "settled",
                  createdAt: stamp,
                },
              ]
            : [],
        );
      if (path === "/explore")
        return reply({
          pools: [],
          parlays: [],
          streams: [],
          live: [],
          scores: [],
        });
      if (path === "/catalog")
        return reply({ provenance: "fixture", items: [] });
      if (path === "/care/settings")
        return reply({ onboardingDismissed: true, notifications: true });
      if (path === "/activity") return reply({ unread: 0, items: [] });
      if (path === "/groups/" + gid + "/matchdays") return reply(days);
      if (path === "/groups/" + gid + "/pools") return reply([pool]);
      if (path === "/groups/" + gid + "/parlays") return reply([parlay]);
      if (path === "/pools/" + poolId) return reply(pool);
      if (path === "/parlays/" + parlayId) return reply(parlay);
      if (path.endsWith("/messages"))
        return reply({ messages: [], removed: [], cursor: 0, canPost: true });
      if (path.endsWith("/rematch")) return reply(null);
      if (path.endsWith("/calls")) return reply({ shared: [], eligible: [] });
      if (path.endsWith("/score")) return reply(null);
      if (path === "/resolution/fixtures")
        return reply({ available: true, table: [], matches: [] });
      if (path === "/groups/" + gid + "/matchday-templates") {
        assert(auth && joined);
        if (method === "POST") {
          const t = { id: randomUUID(), ...body };
          templates.push(t);
          return reply(t, 201);
        }
        return reply(templates);
      }
      const m = path.match(/\/matchday-templates\/([^/]+)\/(schedule|delete)$/);
      if (m) {
        assert(auth && joined);
        const t = templates.find((t) => t.id === m[1]);
        assert(t);
        if (m[2] === "delete") {
          templates = templates.filter((t) => t.id !== m[1]);
          return reply({ id: m[1] });
        }
        assert.equal(body.startsAt.length, 2);
        assert.equal(
          Date.parse(body.startsAt[1]) - Date.parse(body.startsAt[0]),
          7 * 86400000,
        );
        const added = body.startsAt.map((startsAt) => ({
          roomId: randomUUID(),
          name: t.name,
          description: t.description,
          sport: t.sport,
          startsAt,
          score: null,
          version: 1,
          poolIds: [],
          parlayIds: [],
        }));
        days.push(...added);
        group = {
          ...group,
          rooms: [
            ...group.rooms,
            ...added.map((d) => ({
              id: d.roomId,
              name: d.name,
              description: d.description,
              version: 1,
            })),
          ],
        };
        return reply({ roomIds: added.map((d) => d.roomId) }, 201);
      }
      if (
        path === "/account/details" ||
        path === "/transactions" ||
        path.endsWith("/payouts")
      )
        return reply("Unavailable", 404, "NOT_FOUND");
      return reply([]);
    });
    const snap = async (name) => {
      if (shots)
        await page.screenshot({
          path: shots + "/" + name + "-" + width + "-" + theme + ".png",
        });
    };
    const fit = async (locator) =>
      assert(
        await locator.evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
      );
    await page.goto(origin + "/app#/discover");
    const directory = page.getByRole("region", { name: "Group discovery" });
    await directory
      .getByRole("button", { name: "Friday Football Club", exact: true })
      .waitFor();
    await snap("directory");
    await fit(directory);
    await directory
      .getByRole("searchbox", { name: "Search groups" })
      .fill("no match");
    await directory.getByText("No matching communities").waitFor();
    await directory
      .getByRole("searchbox", { name: "Search groups" })
      .fill("Friday");
    await directory
      .getByRole("button", { name: "Football", exact: true })
      .click();
    await directory.getByRole("button", { name: "Sort groups" }).click();
    await page
      .getByRole("option", { name: "Upcoming matchdays", exact: true })
      .click();
    await directory
      .getByRole("button", { name: "Friday Football Club", exact: true })
      .click();
    const preview = page.getByRole("region", { name: "Group preview" });
    await preview
      .getByRole("heading", { name: "Friday Football Club" })
      .waitFor();
    await preview
      .getByRole("link", { name: /Will North win the next game/ })
      .waitFor();
    await snap("preview");
    await fit(preview);
    await preview.getByRole("button", { name: "Copy group link" }).click();
    assert.match(
      await page.evaluate(() => navigator.clipboard.readText()),
      /\/app#\/g\/.*\/general$/,
    );
    await preview.getByRole("button", { name: "Sign in to join" }).click();
    await page.getByRole("button", { name: /Continue with Google/ }).click();
    await preview
      .getByRole("button", { name: "Join group", exact: true })
      .waitFor();
    assert(authenticated);
    await preview
      .getByRole("button", { name: "Join group", exact: true })
      .click();
    await page.waitForFunction(
      () => !document.querySelector(".community-preview"),
    );
    assert(joined);
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button", { name: "Groups", exact: true })
      .click();
    await directory.getByRole("button", { name: /My groups/ }).click();
    await directory
      .getByRole("button", { name: "Private friends", exact: true })
      .waitFor();

    await page.goto(origin + "/app#/predictions");
    const stats = page.getByRole("region", {
      name: "Personal prediction statistics",
    });
    await stats.getByText("66.7%", { exact: true }).waitFor();
    await stats.getByText("75%", { exact: true }).waitFor();
    await snap("stats");
    await fit(stats);
    await stats.getByRole("button", { name: "30 days" }).click();
    await stats.getByText("66.7%", { exact: true }).waitFor();
    assert(calls.includes("stats:30"));
    failStats = true;
    await stats.getByRole("button", { name: "90 days" }).click();
    await stats
      .getByText("Couldn’t load your prediction statistics.")
      .waitFor();
    failStats = false;
    await stats.getByRole("button", { name: "Retry" }).click();
    await stats.getByText("66.7%", { exact: true }).waitFor();

    const predictions = page.getByRole("group", { name: "Filter predictions" });
    const poolReceipt = page.locator(".prediction-receipt").filter({ hasText: receipts[0].question });
    await predictions.getByRole("button", { name: "In play" }).click();
    await poolReceipt.waitFor({ state: "hidden" });
    await page.getByText("No receipts in this view.", { exact: true }).first().waitFor();
    await predictions.getByRole("button", { name: "Finished" }).click();
    await poolReceipt.getByText("Resolved · YES", { exact: true }).waitFor();
    await predictions.getByRole("button", { name: "All", exact: true }).click();
    await poolReceipt.waitFor();
    await stats.getByText("66.7%", { exact: true }).waitFor();
    await fit(page.locator(".my-picks"));
    await snap("predictions");

    const receipt = page
      .locator(".practice-receipt")
      .filter({ hasText: receipts[0].question });
    await receipt.locator("summary").first().click();
    await receipt.getByText("Share result card", { exact: true }).click();
    const card = receipt.locator(".share-card");
    assert.equal(await card.getByText("My call: YES").count(), 0);
    assert.equal(await card.locator(".share-card-preview").getByText(receipts[0].question).count(),0);
    await card.getByRole("checkbox",{name:/Include question/}).check();
    await card.getByRole("checkbox", { name: /Include my pick/ }).check();
    await card.getByText("My call: YES", { exact: true }).waitFor();
    await snap("share");
    await fit(card);
    await card.getByRole("button", { name: "Copy share text" }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert(
      copied.includes("My call: YES") &&
        copied.includes("Final result: YES") &&
        copied.includes(address) &&
        !copied.includes("5000000"),
    );
    const downloadPromise = page.waitForEvent("download");
    await card.getByRole("button", { name: "Save image" }).click();
    const download = await downloadPromise;
    const png = readFileSync(await download.path());
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 800);
    const parlayReceipt = page
      .locator(".practice-receipt")
      .filter({ hasText: parlay.title });
    await parlayReceipt.locator("summary").first().click();
    await parlayReceipt.getByText("Share result card", { exact: true }).click();
    assert.match(
      await parlayReceipt
        .getByRole("textbox", { name: "Share link" })
        .inputValue(),
      /slip=/,
    );

    await page.goto(origin + "/app#/g/" + gid + "/parlays");
    await page.getByRole("button", { name: /Derby double/ }).click();
    const ticket = page
      .locator(".parlay-ticket")
      .filter({ hasText: "Our shared ticket" });
    await ticket.getByText("Share result card", { exact: true }).click();
    await ticket
      .getByRole("checkbox", { name: "Include my ticket picks" })
      .check();
    await ticket
      .locator(".share-card")
      .getByText("1 YES", { exact: true })
      .waitFor();
    await ticket
      .locator(".share-card")
      .getByText("2 NO", { exact: true })
      .waitFor();
    await ticket.getByRole("button", { name: "Copy share text" }).click();
    assert.match(
      await page.evaluate(() => navigator.clipboard.readText()),
      /1 YES\n2 NO/,
    );
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await page.goto(origin + "/app#/g/" + gid + "/matchdays/" + roomId);
    const hub = page.getByRole("region", { name: "Matchday hub" });
    await hub.getByRole("button", { name: "Save as template" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "Template name" }).waitFor();
    assert.equal(
      await dialog.getByRole("textbox", { name: "Template name" }).inputValue(),
      day.name,
    );
    await dialog
      .getByRole("textbox", { name: "Template name" })
      .fill("Weekly derby");
    await dialog.getByRole("button", { name: "Save template" }).click();
    await dialog.getByText("Template saved.").waitFor();
    await dialog.getByRole("button", { name: "Schedule", exact: true }).click();
    await dialog.getByRole("button", { name: "Occurrences" }).click();
    await page.getByRole("option", { name: "2", exact: true }).click();
    await snap("template");
    await fit(dialog);
    await dialog
      .getByRole("button", { name: "Schedule 2 matchdays", exact: true })
      .click();
    await dialog.getByText("2 matchdays scheduled.").waitFor();
    assert.equal(days.length, 3);
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await page.goto(origin + "/app#/g/" + gid + "/matchdays");
    await hub.getByText("Weekly derby", { exact: true }).first().waitFor();
    await hub.getByRole("button", { name: "Templates", exact: true }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByText("Weekly derby", { exact: true }).waitFor();
    await dialog.getByRole("button", { name: "Remove", exact: true }).click();
    await dialog.getByRole("button", { name: "Confirm removal" }).click();
    await dialog.getByText("Template removed.").waitFor();
    assert.equal(templates.length, 0);
    assert.equal(days.length, 3);
    assert.deepEqual(errors, []);
    console.log(
      width +
        "px " +
        theme +
        ": discovery, preview, OAuth return, join, stats, share PNG and recurring templates passed.",
    );
  } catch (e) {
    if (shots)
      for (const p of context.pages())
        await p
          .screenshot({ path: shots + "/failure-" + width + ".png" })
          .catch(() => {});
    throw e;
  } finally {
    await context.close();
  }
}
try {
  await run(1280, "dark");
  await run(390, "light");
  await run(320, "dark");
} finally {
  await browser.close();
}
