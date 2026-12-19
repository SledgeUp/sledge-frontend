// Local browser QA with isolated auth, API and Solana responses.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import { chromium } from "playwright-core";

const origin = process.env.RUN_IT_BACK_UI_ORIGIN ?? "http://127.0.0.1:3312";
assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
const browser = await chromium.launch({
  executablePath: process.env.RUN_IT_BACK_CHROMIUM_PATH,
});
const headers = {
  "access-control-allow-origin": origin,
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
};

async function rehearsal(role, viewport) {
  const uid = randomUUID(),
    gid = randomUUID(),
    roomId = randomUUID();
  const wallet = Keypair.generate(),
    relayer = Keypair.generate();
  const walletAddress = wallet.publicKey.toBase58();
  const blockhash = Keypair.generate().publicKey.toBase58();
  const signature = "1".repeat(64);
  const past = new Date(Date.now() - 3600_000).toISOString();
  const kickoff = new Date(Date.now() + 7200_000).toISOString();
  const member = { userId: uid, role, displayName: "Sam" };
  const group = {
    id: gid,
    name: "Weekend XI",
    visibility: "private",
    description: "",
    version: 1,
    rooms: [{ id: roomId, name: "Derby room", description: "", version: 1 }],
    teams: [],
    members: [member],
    role,
  };
  const link = (kind, address) =>
    origin + "/app#" + (kind === "pools" ? "pool=" : "slip=") + address;
  const base = (kind) => {
    const address = Keypair.generate().publicKey.toBase58();
    return {
      id: randomUUID(),
      address,
      groupId: gid,
      shareUrl: link(kind, address),
      closeAt: past,
      createdAt: past,
      resolveBy: kickoff,
      objectionEndsAt: past,
      status: "final",
      settlement: "settled",
      cluster: "localnet",
      explorerUrl: "https://explorer.solana.com/address/" + address,
      creatorName: member.displayName,
      resolver: walletAddress,
      canPropose: false,
      canObject: false,
    };
  };
  const manualPool = {
    ...base("pools"),
    roomId,
    question: "Will North win the derby?",
    criteria: "Use the result after regulation.",
    source: "Official match report",
    category: "Football",
    kind: "standard",
    proposed: "yes",
    outcome: "yes",
    yesTotal: "12000000",
    noTotal: "4000000",
    yesPeople: 2,
    noPeople: 1,
    feeBps: 0,
    minStake: "2500000",
    maxStake: "25000005",
    positions: [],
    myStake: { yes: "0", no: "0" },
    paidOut: "16000000",
    resolution: null,
    resolutionEvents: [],
    history: [],
  };
  const automaticPool = {
    ...manualPool,
    ...base("pools"),
    question: "Will East beat West?",
    source: "football-data.org",
    resolution: {
      mode: "auto",
      rule: {
        type: "football_match_result",
        competition: "PL",
        matchId: 1,
        home: "East",
        away: "West",
        pick: "home",
        kickoff: past,
      },
      source: "football-data.org",
      status: "proposed",
      description: "Official match result",
    },
  };
  const oldParlay = {
    ...base("parlays"),
    title: "Last matchday triple",
    mode: "closest",
    legCount: 3,
    entryFee: "10500001",
    maxTeam: 2,
    ticketCount: 1,
    pot: "10500001",
    legsHash: "0".repeat(64),
    legsVerified: false,
    legs: Array.from({ length: 3 }, (_, index) => ({
      index,
      question: "Old question " + index,
      criteria: "Old rule",
      result: "yes",
    })),
    canBuy: false,
    canSetResults: false,
    tickets: [],
    maxScore: null,
    winners: 1,
    paidOut: "10500001",
  };
  const pools = [manualPool, automaticPool];
  const day = {
    roomId,
    name: "Derby room",
    description: "Original matchday",
    sport: "other",
    startsAt: past,
    version: 1,
    score: null,
    poolIds: pools.map((p) => p.id),
    parlayIds: [oldParlay.id],
  };
  const days = [day];
  const newRoom = randomUUID(),
    competitionId = randomUUID(),
    templateId = randomUUID(),
    proposalId = randomUUID();
  const roomRoot = `/groups/${gid}/matchdays`,
    competitionRoot = `/groups/${gid}/matchday-competitions`;
  const workshopRoot = `/groups/${gid}/parlay-workshops`,
    templateRoot = `/groups/${gid}/matchday-templates`;
  const opens = ["North to score first?", "South to keep a clean sheet?"].map(
    (question) => ({
      ...manualPool,
      ...base("pools"),
      status: "open",
      outcome: "pending",
      roomId,
      question,
      closeAt: kickoff,
    }),
  );
  const proposals = [],
    competitions = [];
  const person = {
    userId: uid,
    rank: 1,
    displayName: "Sam",
    correct: 1,
    settled: 1,
  };
  const draftId = randomUUID();
  let pendingLinks = null,
    schedulePayload = null,
    draft = null,
    draftParlay = null;
  let firstLinkFailed = false;
  const localTime = (date) =>
    new Date(+date - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  const parlays = [oldParlay];
  const prepared = [];
  const receipts = [];
  let signedCalls = 0;
  const errors = [];
  const user = {
    id: uid,
    aud: "authenticated",
    user_metadata: {},
    app_metadata: {},
    created_at: past,
  };
  const session = {
    access_token: "fixture-" + uid,
    refresh_token: "fixture",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    expires_in: 3600,
    token_type: "bearer",
    user,
  };
  const context = await browser.newContext({
    viewport,
    isMobile: viewport.width < 500,
    hasTouch: viewport.width < 500,
    colorScheme: process.env.SLEDGE_QA_THEME ?? (viewport.width < 500 ? "light" : "dark"),
    permissions: ["clipboard-read", "clipboard-write"],
  });
  try {
    await context.addCookies([
      {
        url: origin,
        name: "vertigo-consumer-auth",
        value:
          "base64-" +
          Buffer.from(JSON.stringify(session)).toString("base64url"),
      },
    ]);
    await context.addInitScript(
      (key) => sessionStorage.setItem("sledge-burner", JSON.stringify(key)),
      Array.from(wallet.secretKey),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort(),
    );
    await page.route("https://sledge-auth-fixture.test/**", (route) =>
      route.fulfill({
        headers,
        json: route.request().url().endsWith("/settings")
          ? { external: { google: true } }
          : user,
      }),
    );
    const messages = [{
      id: randomUUID(), groupId: gid, roomId: null, seq: 1, kind: "text",
      author: member, body: "Who’s calling the derby?", refId: null, embed: null,
      createdAt: past, canDelete: true,
    }];
    await page.route(
      "https://sledge-api.vercel.app/api/v1/**",
      async (route) => {
        const date = new URL(route.request().url());
        const path = date.pathname.slice(7),
          method = route.request().method();
        const reply = (data, status = 200) =>
          route.fulfill({
            headers,
            status,
            json:
              status === 200
                ? { ok: true, data }
                : {
                    ok: false,
                    error: { code: "NOT_FOUND", message: "Unavailable" },
                  },
          });
        if (method === "OPTIONS") return reply({});
        if (path === "/me")
          return reply({ id: uid, displayName: member.displayName });
        if (path === "/wallets")
          return reply([
            {
              id: uid,
              namespace: "solana",
              network: "localnet",
              address: walletAddress,
            },
          ]);
        if (path === "/groups") return reply([group]);
        if (path === "/community/groups") return reply({groups: [], nextOffset: null});
        if (path === "/groups/" + gid) return reply(group);
        if (path === "/groups/" + gid + "/stream") return reply(null);
        if (path === roomRoot + "/standings") {
          const season = new Date(past).getUTCFullYear();
          return reply({ season, seasons: [season], matchdays: 1, pools: 2,
            rows: [{ rank: 1, userId: uid, displayName: member.displayName, correct: 1, settled: 2 }],
          });
        }
        if (path === "/groups/" + gid + "/host-queue") {
          return reply({ asOf: past, items: [], counts: {} });
        }
        if (path === "/groups/" + gid + "/messages") {
          const room = date.searchParams.get("roomId");
          if (method === "POST") {
            const input = route.request().postDataJSON();
            const message = {
              ...messages[0], id: randomUUID(), seq: messages.length + 1, roomId: input.roomId,
              body: input.body, createdAt: new Date().toISOString(),
            };
            messages.push(message);
            return reply(message);
          }
          const after = Number(date.searchParams.get("after") ?? 0);
          return reply({
            messages: messages.filter(message => message.roomId === room && message.seq > after),
            cursor: messages.at(-1).seq, removed: [], canPost: true,
          });
        }
        if (path === "/explore")
          return reply({
            pools: [],
            parlays: [],
            streams: [],
            live: [],
            scores: [],
          });
        if (path === "/care/settings")
          return reply({
            onboardingDismissed: true,
            notifications: true,
            operator: role !== "member",
          });
        if (path === "/care/operator")
          return reply({
            cases: [],
            analytics: { enrolled: 3, consented: 2, evidence: [], counts: [] },
          });
        if (path === "/care/operator/pilot-funnels")
          return reply({
            enabled: true,
            activation: { eligible: 3, completed: 2, medianMinutes: 12 },
            funding: { eligible: 2, completed: 1, unavailable: 0 },
            returnGroups: { eligible: 2, completed: 1 },
          });
        if (path === roomRoot) return reply(days);
        if (path === roomRoot + "/" + roomId + "/recap-ranks")
          return reply([{ ...person, previousRank: 2 }]);
        if (path.endsWith("/calls"))
          return reply({
            shared: [
              {
                userId: uid,
                displayName: "Sam",
                side: "yes",
                poolId: manualPool.id,
              },
            ],
            eligible: [],
          });
        if (path.endsWith("/participation"))
          return reply({ attending: 0, rsvp: false, reminderMinutes: null });
        if (
          path === roomRoot + "/" + roomId + "/rematch" &&
          method === "POST"
        ) {
          const body = route.request().postDataJSON();
          assert(!body.parlayIds && !body.score);
          assert(Date.parse(body.startsAt) > Date.now());
          days.push({
            ...body,
            roomId: newRoom,
            version: 1,
            poolIds: [],
            parlayIds: [],
          });
          pendingLinks = {
            sourceRoomId: roomId,
            sourceName: day.name,
            items: [
              {
                kind: "pool",
                sourceId: manualPool.id,
                title: manualPool.question,
                publishedId: null,
              },
              {
                kind: "parlay",
                sourceId: oldParlay.id,
                title: oldParlay.title,
                publishedId: null,
              },
            ],
          };
          return reply({ roomId: newRoom });
        }
        if (path === roomRoot + "/" + newRoom + "/rematch") {
          if (method === "GET") return reply(pendingLinks);
          const item = route.request().postDataJSON();
          const linked = pendingLinks.items.find(
            (o) => o.sourceId === item.sourceId,
          );
          assert(linked && receipts.includes(item.publishedId));
          if (!firstLinkFailed) {
            firstLinkFailed = true;
            return reply(null, 503);
          }
          if (item.kind === "pool") {
            assert.equal(
              pools.find((p) => p.id === item.publishedId).roomId,
              newRoom,
            );
            days[1].poolIds.push(item.publishedId);
          } else days[1].parlayIds.push(item.publishedId);
          linked.publishedId = item.publishedId;
          return reply({ id: item.publishedId });
        }
        if (path.endsWith("/rematch")) return reply(null);
        if (path === competitionRoot) {
          if (method === "GET") return reply(competitions);
          const body = route.request().postDataJSON();
          assert.deepEqual(body.roomIds, [roomId]);
          competitions.push({
            id: competitionId,
            version: 1,
            name: body.name,
            description: "",
            rounds: [day],
          });
          return reply({ id: competitionId });
        }
        if (path === competitionRoot + "/" + competitionId + "/standings")
          return reply({ rows: [person], pools: 1, matchdays: 1 });
        if (path === templateRoot)
          return reply([
            {
              id: templateId,
              name: "Weekly derby",
              description: "",
              sport: "other",
            },
          ]);
        if (path === templateRoot + "/" + templateId + "/schedule") {
          schedulePayload = route.request().postDataJSON();
          assert.equal(schedulePayload.competitionId, competitionId);
          assert.equal(schedulePayload.startsAt.length, 2);
          for (const [index, startsAt] of schedulePayload.startsAt.entries()) {
            const round = {
              roomId: randomUUID(),
              name: "Weekly derby " + (index + 1),
              startsAt,
            };
            competitions[0].rounds.push(round);
          }
          return reply({
            roomIds: competitions[0].rounds.slice(1).map((r) => r.roomId),
          });
        }
        if (path === "/drafts" && method === "POST") {
          const body = route.request().postDataJSON();
          assert.equal(body.name, proposals[0].title);
          draft = {
            id: draftId,
            name: body.name,
            ownerId: uid,
            groupId: gid,
            revision: 1,
            collaboratorIds: [],
            picks: [],
          };
          return reply({ id: draftId });
        }
        if (path === "/drafts/" + draftId + "/shared-parlay") {
          if (method === "POST") {
            const body = route.request().postDataJSON();
            assert.equal(body.action, "choose");
            assert.equal(body.parlayId, proposals[0].publishedId);
            draftParlay = {
              ...parlays.find((p) => p.id === body.parlayId),
              legsVerified: true,
              canBuy: true,
            };
          }
          return reply({
            draft,
            parlay: draftParlay,
            review: null,
            reviewNumber: 0,
            approvals: {},
            ticket: null,
            entryAddress: null,
            ticketConflict: false,
          });
        }
        if (path === workshopRoot) {
          if (method === "GET") return reply(proposals);
          proposals.push({
            id: proposalId,
            title: route.request().postDataJSON().title,
            suggestions: [],
            publishedId: null,
          });
          return reply({ id: proposalId });
        }
        if (path === workshopRoot + "/" + proposalId + "/pools") {
          const { poolId } = route.request().postDataJSON();
          const pool = opens.find((p) => p.id === poolId);
          assert(pool);
          proposals[0].suggestions.push({
            poolId,
            question: pool.question,
            criteria: pool.criteria,
            closeAt: pool.closeAt,
            proposer: "Sam",
            proposedBy: uid,
            legIndex: null,
          });
          return reply({ id: proposalId });
        }
        if (path === workshopRoot + "/" + proposalId + "/publish") {
          const { parlayId, poolIds } = route.request().postDataJSON();
          assert(receipts.includes(parlayId));
          assert.deepEqual(
            poolIds,
            opens.map((p) => p.id),
          );
          proposals[0].publishedId = parlayId;
          proposals[0].suggestions.forEach((pick, i) => {
            pick.legIndex = i;
          });
          return reply({ id: parlayId });
        }
        if (
          path === "/transactions" ||
          path === "/account/details" ||
          path === "/account/portfolio" ||
          path === "/ops/keeper" ||
          path === "/ops/queue" ||
          path.endsWith("/payouts")
        )
          return reply(null, 404);
        if (path === "/resolution/fixtures")
          return reply({
            available: true,
            table: [],
            matches: [
              {
                matchId: 1,
                competition: "PL",
                home: "East",
                away: "West",
                kickoff,
                status: "SCHEDULED",
              },
              {
                matchId: 2,
                competition: "PL",
                home: "North",
                away: "South",
                kickoff,
                status: "SCHEDULED",
              },
            ],
          });
        const collection = path.match(/^\/groups\/[^/]+\/(pools|parlays)$/);
        if (collection) {
          const kind = collection[1];
          if (method === "GET")
            return reply(kind === "pools" ? pools : parlays);
          assert.notEqual(role, "member");
          const input = route.request().postDataJSON();
          assert.equal(input.wallet.address, walletAddress);
          const { id, address } = base(kind);
          prepared.push({ id, address, kind, input });
          const tx = new Transaction({
            feePayer: relayer.publicKey,
            recentBlockhash: blockhash,
          }).add(
            SystemProgram.transfer({
              fromPubkey: wallet.publicKey,
              toPubkey: relayer.publicKey,
              lamports: 1,
            }),
          );
          tx.partialSign(relayer);
          return reply({
            id,
            address,
            transaction: tx
              .serialize({ requireAllSignatures: false })
              .toString("base64"),
            faucet: false,
          });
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
          const item = prepared.find(
            (entry) => entry.id === id && entry.kind === kind,
          );
          assert(item && !receipts.includes(id));
          receipts.push(id);
          const { input, address } = item;
          const saved = {
            ...(kind === "pools" ? manualPool : oldParlay),
            ...input,
            id,
            address,
            shareUrl: link(kind, address),
            explorerUrl: "https://explorer.solana.com/address/" + address,
            status: "open",
            settlement: "pending",
            objectionEndsAt: null,
            ...(kind === "pools"
              ? {
                  yesTotal: "0",
                  noTotal: "0",
                  yesPeople: 0,
                  noPeople: 0,
                  proposed: "pending",
                  outcome: "pending",
                  resolution: null,
                }
              : {
                  pot: "0",
                  ticketCount: 0,
                  legCount: input.legs.length,
                  legs: input.legs.map((leg, index) => ({
                    ...leg,
                    index,
                    result: "pending",
                  })),
                }),
          };
          rows.push(saved);
          return reply(saved);
        }
        return reply([]);
      },
    );
    await page.route("https://sledge-rpc-fixture.test/**", (route) => {
      if (route.request().method() === "OPTIONS")
        return route.fulfill({ headers });
      const { id, method, params } = route.request().postDataJSON();
      let result;
      if (method === "sendTransaction") {
        const tx = Transaction.from(Buffer.from(params[0], "base64"));
        assert(tx.verifySignatures());
        assert(
          tx.signatures.some(
            (entry) =>
              entry.publicKey.equals(wallet.publicKey) && entry.signature,
          ),
        );
        signedCalls++;
        result = signature;
      } else if (method === "getLatestBlockhash")
        result = {
          context: { slot: 30 },
          value: { blockhash, lastValidBlockHeight: 100 },
        };
      else if (method === "getBlockHeight") result = 30;
      else if (method === "getSignatureStatuses")
        result = {
          context: { slot: 30 },
          value: [
            {
              slot: 30,
              confirmations: 2,
              err: null,
              confirmationStatus: "confirmed",
            },
          ],
        };
      else throw new Error("Unexpected RPC method " + method);
      return route.fulfill({ headers, json: { jsonrpc: "2.0", id, result } });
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

    const dialog = page.getByRole("dialog");
    const close = () =>
      dialog.getByRole("button", { name: "Close", exact: true }).click();
    const button = (name) => dialog.getByRole("button", { name, exact: true });
    const choose = async (field, option) => {
      await button(field).click();
      await page
        .getByRole("option", {
          name: option,
          exact: typeof option === "string",
        })
        .click();
    };
    const fits = async () =>
      assert(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
    const view = (channel) =>
      page.goto(origin + "/app#/g/" + gid + "/" + channel);
    const pageButton = (name) =>
      page.getByRole("button", { name, exact: true });
    async function inspectWorkspace() {
      await view("general");
      const chat = page.getByRole("log", { name: "Messages in #general" });
      await chat.getByText("Who’s calling the derby?").waitFor();
      const text = page.getByRole("textbox", { name: "Message #general" });
      await text.fill("I’m ready for kickoff.");
      await pageButton("Send message").click();
      await chat.getByText("I’m ready for kickoff.").waitFor();
      assert.equal(await page.locator("#sledge-navigation > .rail").count(), 0);
      const folder = process.env.WORKSPACE_QA_SCREENSHOTS;
      const snap = name => folder ? page.screenshot({path: `${folder}/${name}-${viewport.width}-${role}.png`}) : undefined;
      await snap("chat");

      const destinations = page.getByRole("navigation", { name: "Group destinations" });
      async function open(label) {
        if (viewport.width <= 760) await pageButton("Open menu").click();
        const link = destinations.getByRole("button", { name: label, exact: true });
        await link.click();
      }
      const routes = [
        ["Matchdays", "matchdays", () => page.getByRole("region", {name:"Matchday hub"})],
        ["Season standings", "standings", () => page.getByRole("region", {name:"Group season standings"})],
        ["Competitions", "competitions", () => page.getByRole("region", {name:"Group competitions"})],
        ["Pools", "pools", () => page.locator(".group-market-list")],
        ["Parlays", "parlays", () => page.locator(".group-market-list")],
        ["Parlay proposals", "parlay-proposals", () => page.getByRole("region", {name:"Parlay proposals"})],
        ["Shared slips", "slips", () => page.getByRole("region", {name:"Collaborative parlay workspace"})],
        ["Derby room", "room", () => page.getByRole("tablist", {name:"Room views"})],
        ["Watch together", "live", () => page.locator(".stage-empty")],
        ["Group settings", "settings", () => page.locator(".pad.settings")],
        ...(role === "member" ? [] : [
          ["Host dashboard", "host", () => page.getByRole("region", {name:"Host dashboard"})],
        ]),
      ];
      for (const [label, kind, surface] of routes) {
        await open(label);
        await page.locator(`[data-group-view="${kind}"]`).waitFor();
        await surface().waitFor();
        assert.ok(await page.locator(`[data-group-view="${kind}"]`).evaluate(el => el.scrollWidth <= el.clientWidth + 1), `${label} overflows`);
        if (kind === "room") {
          await page.getByRole("tab", {name:"Pools", exact:true}).click();
          await page.getByRole("heading", {name:"Pools in this room"}).waitFor();
          await page.getByRole("tab", {name:"Chat", exact:true}).click();
          await page.getByRole("textbox", {name:"Message #Derby room"}).waitFor();
        }
        if (folder && role !== "member") await snap(kind);
      }
      if (role !== "member") {
        for (const label of ["Create room", "Invite people", "Edit group"]) {
          await open(label);
          await page.getByRole("dialog", { name: label, exact: true }).waitFor();
          await close();
        }
      }
      if (viewport.width <= 760) await pageButton("Open menu").click();
      await page.locator(".group-directory-link").click();
      await page.getByRole("region", { name: "Group discovery" }).waitFor();
      console.log(role, viewport.width, "sidebar destinations and chat passed");
    }

    async function proposal() {
      pools.push(...opens);
      await view("parlay-proposals");
      await pageButton("New proposal").click();
      await dialog.getByLabel("Proposal name").fill("Friends’ double");
      await button("Start proposal").click();
      await page
        .getByRole("heading", { name: "Friends’ double", exact: true })
        .waitFor();
      for (const pool of opens) {
        await pageButton("Pool to suggest").click();
        await page
          .getByRole("option", { name: pool.question, exact: true })
          .click();
        await pageButton("Suggest pool").click();
        await page
          .locator(".md-flow-row")
          .getByText(pool.question, { exact: true })
          .waitFor();
      }
      if (role === "member") {
        assert.equal(
          await pageButton("Create parlay from selected pools").count(),
          0,
        );
        return;
      }
      const proposalSection = page.getByRole("region", {
        name: "Parlay proposals",
      });
      const choices = proposalSection.getByRole("checkbox");
      assert.equal(await choices.count(), 2);
      await choices.nth(0).check();
      assert(
        await pageButton("Create parlay from selected pools").isDisabled(),
      );
      await choices.nth(1).check();
      await pageButton("Create parlay from selected pools").click();
      await dialog.getByRole("textbox", { name: "Leg 1 question" }).waitFor();
      await fits();
      assert(
        (await dialog
          .getByRole("textbox", { name: "Leg 1 question" })
          .isDisabled()) ||
          (await dialog
            .getByRole("textbox", { name: "Leg 1 question" })
            .getAttribute("readonly")) !== null,
      );
      await choose("Tickets close in", "10 min");
      await button("Create parlay").click();
      await pageButton("Start a shared slip").waitFor();
      assert.equal(prepared.at(-1).input.legs[0].question, opens[0].question);
      await pageButton("Start a shared slip").click();
      await page.waitForURL(/\/slips$/);
      await page.waitForFunction(name => document.querySelector(".shared-new input")?.value === name, proposals[0].title, { timeout: 12000 });
      await pageButton("Create shared slip").click();
      await pageButton("Use parlay").waitFor();
      assert(
        (await pageButton("Open group parlay").innerText()).includes(
          proposals[0].title,
        ),
      );
      await pageButton("Use parlay").click();
      await page.getByText(opens[0].question, { exact: true }).waitFor();
      assert.equal(draftParlay.id, proposals[0].publishedId);
    }
    await inspectWorkspace();
    await page.goto(origin + "/app#/g/" + gid + "/pools");
    await page
      .getByRole("button", { name: manualPool.question, exact: true })
      .click();
    await dialog.getByRole("heading", { name: manualPool.question }).waitFor();
    if (role === "member") {
      assert.equal(await button("Run it back").count(), 0);
      await page.goto(origin + "/app#/g/" + gid + "/parlays");
      await page.getByRole("button", { name: /Last matchday triple/ }).click();
      await dialog.getByRole("heading", { name: oldParlay.title }).waitFor();
      assert.equal(await button("Reuse parlay format").count(), 0);
      assert.equal(prepared.length, 0);
      await close();
      await proposal();
      return;
    }
    await button("Run it back").click();
    await dialog.getByRole("heading", { name: "Pool rematch" }).waitFor();
    await fits();
    assert.equal(prepared.length, 0);
    assert.equal(
      await dialog.getByLabel("Question", { exact: true }).inputValue(),
      manualPool.question,
    );
    assert.equal(
      await dialog.getByLabel("Result source").inputValue(),
      manualPool.source,
    );
    assert.equal(await dialog.getByLabel("Min stake").inputValue(), "2.5");
    assert.equal(
      await dialog.getByLabel("Max stake").inputValue(),
      "25.000005",
    );
    assert.equal(await button("Room").innerText(), "Derby room");
    await dialog
      .getByRole("button", { name: /Connect wallet to create/ })
      .click();
    const createPool = button("Create pool");
    await createPool.waitFor();
    const review = dialog.getByRole("checkbox", {
      name: /checked the question/,
    });
    await review.check();
    assert(await createPool.isDisabled());
    await choose("Entries close in", "30 min");
    await dialog
      .getByLabel("Question", { exact: true })
      .fill("Will North win the next derby?");
    assert(await createPool.isDisabled());
    await review.check();
    await createPool.click();
    await dialog
      .getByRole("heading", { name: "Will North win the next derby?" })
      .waitFor();
    assert.equal(prepared[0].input.roomId, roomId);
    assert.equal(prepared[0].input.minStake, manualPool.minStake);
    assert.equal(prepared[0].input.maxStake, manualPool.maxStake);
    assert.equal(prepared[0].input.category, "Football");
    assert(Date.parse(prepared[0].input.closeAt) > Date.now() + 29 * 60_000);
    assert(!("resolution" in prepared[0].input));
    assert.equal(
      await dialog
        .getByRole("link", { name: "On-chain ↗" })
        .getAttribute("href"),
      "https://explorer.solana.com/address/" + prepared[0].address,
    );
    await close();

    await page
      .getByRole("button", { name: automaticPool.question, exact: true })
      .click();
    await button("Run it back").click();
    await button("Fixture").waitFor();
    assert(await button("Create pool").isDisabled());
    await button("Fixture").click();
    assert.equal(
      await page.getByRole("option", { name: /East v West/ }).count(),
      0,
    );
    await page.getByRole("option", { name: /North v South/ }).click();
    await button("Create pool").click();
    await dialog
      .getByRole("heading", { name: "Will North beat South?" })
      .waitFor();
    assert.equal(prepared[1].input.resolution.rule.matchId, 2);
    assert.equal(prepared[1].input.closeAt, kickoff);
    await close();

    await page.goto(origin + "/app#/g/" + gid + "/parlays");
    await page.getByRole("button", { name: /Last matchday triple/ }).click();
    await button("Reuse parlay format").click();
    await dialog.getByRole("heading", { name: "Parlay from format" }).waitFor();
    await fits();
    assert.equal(
      await dialog.getByLabel("Name", { exact: true }).inputValue(),
      "",
    );
    assert.equal(
      await dialog.getByLabel("Ticket price").inputValue(),
      "10.500001",
    );
    assert.equal(await button("Owners per ticket").innerText(), "Up to 2");
    assert.equal(
      await dialog
        .getByRole("button", { name: /Closest ticket wins/ })
        .getAttribute("aria-pressed"),
      "true",
    );
    for (let n = 1; n <= 3; n++) {
      assert.equal(
        await dialog
          .getByRole("textbox", { name: "Leg " + n + " question" })
          .inputValue(),
        "",
      );
      assert.equal(
        await dialog
          .getByRole("textbox", { name: "Leg " + n + " rule" })
          .inputValue(),
        "",
      );
    }
    await close();
    await dialog.getByRole("heading", { name: oldParlay.title }).waitFor();
    assert.equal(prepared.length, 2);
    await button("Reuse parlay format").click();
    await dialog
      .getByLabel("Name", { exact: true })
      .fill("Next matchday triple");
    await choose("Choose group pool", "Will North win the next derby?");
    await button("Add pool as leg").click();
    for (let n = 2; n <= 3; n++) {
      await dialog
        .getByRole("textbox", { name: "Leg " + n + " question" })
        .fill("Will the new team " + n + " win?");
      await dialog
        .getByRole("textbox", { name: "Leg " + n + " rule" })
        .fill("Use the official result.");
    }
    const createParlay = button("Create parlay");
    assert(await createParlay.isDisabled());
    await choose("Tickets close in", "1 h");
    assert(await createParlay.isDisabled());
    await choose("Tickets close in", "10 min");
    await createParlay.click();
    await dialog
      .getByRole("heading", { name: "Next matchday triple" })
      .waitFor();
    assert.equal(prepared[2].input.mode, "closest");
    assert.equal(prepared[2].input.maxTeam, 2);
    assert.equal(prepared[2].input.entryFee, "10500001");
    assert.equal(
      prepared[2].input.legs[0].question,
      "Will North win the next derby?",
    );
    assert(
      prepared[2].input.legs.every((leg) => Object.keys(leg).length === 2),
    );
    assert.equal(receipts.length, 3);
    assert.equal(signedCalls, 3);
    assert.equal(manualPool.status, "final");
    assert.equal(oldParlay.ticketCount, 1);
    await close();

    await view("matchdays/" + roomId);
    await pageButton("Results & rankings").click();
    await page
      .getByRole("heading", { name: "Matchday recap", exact: true })
      .waitFor();
    await page.getByText("Up 1 in the season", { exact: true }).waitFor();
    await page.getByText("Share recap card", { exact: true }).click();
    const saved = page.waitForEvent("download");
    await pageButton("Save image").click();
    assert((await saved).suggestedFilename().endsWith(".png"));
    await pageButton("Run back this matchday").click();
    await fits();
    await dialog
      .getByLabel("Starts (your local time)")
      .fill(localTime(new Date(Date.now() + 4 * 3600000)));
    await dialog.getByLabel("Matchday name").fill("Fresh derby");
    await dialog.getByRole("button", { name: /create rematch/i }).click();
    await page.getByRole("heading", { name: "Rematch setup" }).waitFor();
    await pageButton("Review pool").click();
    await fits();
    await choose("Entries close in", "30 min");
    await dialog
      .getByRole("checkbox", { name: /checked the question/ })
      .check();
    await button("Create pool").click();
    await pageButton("Retry linking market").waitFor();
    await page.reload();
    await pageButton("Retry linking market").click();
    await page.getByText(/1\/2 published/).waitFor();
    assert.equal(signedCalls, 4);
    await pageButton("Review parlay").click();
    await dialog.getByRole("textbox", { name: "Leg 1 question" }).waitFor();
    await fits();
    await dialog.getByLabel("Name", { exact: true }).fill("Fresh derby triple");
    if (
      await dialog
        .getByRole("button", { name: /Connect wallet to create/ })
        .count()
    ) {
      await dialog
        .getByRole("button", { name: /Connect wallet to create/ })
        .click();
    }
    await choose("Tickets close in", "10 min");
    await dialog.getByRole("checkbox", { name: /reviewed|checked/i }).check();
    await button("Create parlay").click();
    await page.getByText(/2\/2 published/).waitFor();
    assert.equal(signedCalls, 5);

    await view("competitions");
    await pageButton("New competition").click();
    await fits();
    await dialog.getByLabel("Name", { exact: true }).fill("Weekend league");
    await dialog.getByRole("checkbox", { name: /Derby room/ }).check();
    await button("Create competition").click();
    await page.getByText("1/1 · 100%", { exact: true }).waitFor();
    await view("matchdays");
    await pageButton("Templates").click();
    await button("Schedule").click();
    await choose("Occurrences", "2");
    await choose("Competition for these matchdays", "Weekend league");
    await dialog
      .getByLabel("First matchday")
      .fill(localTime(new Date(Date.now() + 86400000)));
    await button("Schedule 2 matchdays").click();
    await page.getByText("2 matchdays scheduled.", { exact: true }).waitFor();
    assert(schedulePayload);
    await close();
    await view("competitions");
    await page.getByRole("button", { name: /^Weekly derby 2/ }).waitFor();
    await proposal();
    assert.equal(signedCalls, 6);

    await page.goto(origin + "/app#/account");
    if (viewport.width < 500)
      await page.getByLabel("Account section").selectOption("operator");
    else await pageButton("Operator tools").click();
    const pilot = page.getByRole("region", { name: "Pilot journeys" });
    for (const metric of [
      "Invite to first prediction",
      "Shared tickets fully funded",
      "Groups back for a second matchday",
    ]) {
      await pilot.getByText(metric, { exact: true }).waitFor();
    }
    assert(await pilot.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    assert.deepEqual(errors, []);
    console.log(
      role +
        " at " +
        viewport.width +
        "px passed recap export, signed rematches, recurring competitions, proposals to Shared Slips, and pilot metrics",
    );
  } catch (error) {
    const page = context.pages()[0];
    if (errors.length) console.error(errors);
    if (page)
      console.error((await page.locator("body").innerText()).slice(-4200));
    throw error;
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
