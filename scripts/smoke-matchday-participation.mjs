// Local browser QA with two independently signed-in fixture accounts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const origin = process.env.RSVP_UI_ORIGIN ?? "http://127.0.0.1:3319";
assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
const browser = await chromium.launch({
  executablePath: process.env.RSVP_CHROMIUM_PATH,
});
const headers = {
  "access-control-allow-origin": origin,
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
};

async function rehearsal(width, colorScheme) {
  const groupId = randomUUID(),
    roomId = randomUUID(),
    poolId = randomUUID();
  const address = "BiKqiZYDApvuLxXtEXrgfU27vDi8srKvVnF6vxQzgo3T";
  const host = { id: randomUUID(), displayName: "Maya", role: "owner" };
  const guest = { id: randomUUID(), displayName: "Rohan", role: "member" };
  const start = new Date(Date.now() + 20 * 60_000).toISOString();
  const closeAt = new Date(Date.now() + 20 * 60_000).toISOString();
  let day = {
    roomId,
    name: "Derby, drinks; and friends",
    description: "First half\nSecond half: " + "🏟️".repeat(36),
    startsAt: start,
    version: 1,
    sport: "football",
    poolIds: [poolId],
    parlayIds: [],
    score: null,
  };
  const market = {
    id: poolId,
    address,
    groupId,
    roomId,
    question: "Will North win?",
    status: "open",
    kind: "standard",
    category: "Football",
    closeAt,
    createdAt: start,
    outcome: "pending",
    yesTotal: "0",
    noTotal: "0",
    yesPeople: 0,
    noPeople: 0,
    shareUrl: origin + "/app#pool=" + address,
    creatorName: "Maya",
    source: "Official report",
    criteria: "Use the official result",
    cluster: "localnet",
    explorerUrl: "https://explorer.solana.com/address/" + address,
    proposed: "pending",
    settlement: "pending",
    objectionEndsAt: null,
    resolveBy: closeAt,
    feeBps: 0,
    minStake: "1000000",
    maxStake: "10000000",
    resolver: address,
    canPropose: false,
    canObject: false,
    positions: [],
    myStake: { yes: "0", no: "0" },
    paidOut: "0",
    resolution: null,
    resolutionEvents: [],
    history: [],
  };
  const members = [host, guest].map(({ id, ...person }) => ({
    userId: id,
    ...person,
  }));
  const group = {
    id: groupId,
    name: "Weekend XI",
    description: "Watch parties",
    visibility: "private",
    version: 1,
    teams: [],
    members,
    rooms: [
      { id: roomId, name: day.name, description: day.description, version: 1 },
    ],
  };
  const props = new Map(),
    marks = new Set(),
    errors = [];
  const participants = (a) => {
    const own = props.get(a.id) ?? {
      rsvp: null,
      leadMinutes: null,
      poolLead: null,
    };
    return {
      rsvp: own.rsvp,
      leadMinutes: own.leadMinutes,
      remindersEnabled: true,
      attendees: members.flatMap((m) =>
        props.get(m.userId)?.rsvp
          ? [{ ...m, rsvp: props.get(m.userId).rsvp }]
          : [],
      ),
      poolReminders:
        own.poolLead === null ? [] : [{ poolId, leadMinutes: own.poolLead }],
    };
  };
  let changedAt = null;
  const activity = (a) => {
    const details = props.get(a.id) ?? {};
    const items = [];
    const push = (item) =>
      items.push({
        kind: "reminder",
        occurredAt: new Date().toISOString(),
        readAt: marks.has(item.id) ? new Date().toISOString() : null,
        ...item,
      });
    const matchday = { kind: "matchday", groupId, roomId };
    if (
      details.leadMinutes &&
      Date.parse(day.startsAt) - Date.now() < details.leadMinutes * 60_000
    )
      push({
        id: "matchday:" + day.version,
        title: day.name + " starts soon",
        detail: "Starts soon.",
        needsAction: false,
        target: matchday,
      });
    if (changedAt && (details.leadMinutes || details.rsvp))
      push({
        id: "moved:" + day.version,
        title: day.name + " was rescheduled",
        detail: "New start: " + day.startsAt,
        needsAction: false,
        target: matchday,
      });
    if (details.poolLead && market.status === "open")
      push({
        id: "close:" + poolId,
        title: "Entries close soon",
        detail: market.question,
        needsAction: true,
        target: { kind: "pool", address },
      });
    return { items, partial: false };
  };
  const groupPath = "/groups/" + groupId,
    dayPath = groupPath + "/matchdays/" + roomId,
    participationPath = dayPath + "/participation";
  const pageUrl = origin + "/app#/g/" + groupId + "/matchdays/" + roomId;
  const contexts = [];
  async function person(a) {
    const context = await browser.newContext({
      viewport: { width, height: width > 600 ? 900 : 840 },
      isMobile: width < 500,
      hasTouch: width < 500,
      colorScheme: process.env.SLEDGE_QA_THEME ?? colorScheme,
      acceptDownloads: true,
      timezoneId: "Asia/Kolkata",
    });
    contexts.push(context);
    const user = {
      id: a.id,
      aud: "authenticated",
      created_at: start,
      app_metadata: {},
      user_metadata: {},
    };
    const token = "fixture-" + a.id;
    const session = {
      access_token: token,
      refresh_token: "fixture",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      expires_in: 3600,
      token_type: "bearer",
      user,
    };
    await context.addCookies([
      {
        name: "vertigo-consumer-auth",
        url: origin,
        value:
          "base64-" +
          Buffer.from(JSON.stringify(session)).toString("base64url"),
      },
    ]);
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort(),
    );
    await page.route("https://sledge-auth-fixture.test/**", (route) =>
      route.fulfill({ json: user, headers }),
    );
    await page.route("https://sledge-api.vercel.app/api/v1/**", (route) => {
      const req = route.request(),
        path = new URL(req.url()).pathname.slice(7),
        method = req.method(),
        body = req.postDataJSON();
      const ok = (data) => route.fulfill({ json: { ok: true, data }, headers });
      if (method === "OPTIONS") return ok(null);
      if (path === "/me") return ok({ id: a.id, displayName: a.displayName });
      if (path === "/groups") return ok([{ ...group, role: a.role }]);
      if (path === groupPath) return ok({ ...group, role: a.role });
      if (path === groupPath + "/matchdays") return ok([day]);
      if (path === groupPath + "/pools") return ok([market]);
      if (path === "/pools/" + poolId) return ok(market);
      if (path === "/markets/by-address/" + address)
        return ok({ id: poolId, groupId });
      if (path === dayPath && method === "PATCH") {
        assert.equal(a.role, "owner");
        assert.equal(body.version, day.version);
        day = { ...day, ...body, version: day.version + 1 };
        changedAt = Date.now();
        return ok({ roomId });
      }
      if (
        path === participationPath ||
        path === participationPath + "/pools/" + poolId
      ) {
        assert.equal(req.headers().authorization, "Bearer " + token);
        if (method === "PATCH") {
          const old = props.get(a.id) ?? {
            rsvp: null,
            leadMinutes: null,
            poolLead: null,
          };
          props.set(a.id, {
            ...old,
            ...(path === participationPath
              ? body
              : { poolLead: body.leadMinutes }),
          });
        }
        return ok(participants(a));
      }
      if (path === "/activity") return ok(activity(a));
      if (path === "/activity/read") {
        for (const id of body.ids) marks.add(id);
        return ok({ readAt: start });
      }
      if (path.endsWith("/calls")) return ok({ shared: [], eligible: [] });
      if (path.endsWith("/score") || path.endsWith("/rematch")) return ok(null);
      if (path === "/care/settings")
        return ok({ onboardingDismissed: true, notifications: true });
      if (path === "/catalog") return ok({ provenance: "fixture", items: [] });
      if (path === "/resolution/fixtures")
        return ok({ available: true, table: [], matches: [] });
      if (path === "/explore")
        return ok({
          pools: [],
          parlays: [],
          streams: [],
          live: [],
          scores: [],
        });
      return ok([]);
    });
    return page;
  }
  const panel = (page) =>
    page.getByRole("region", { name: "Matchday RSVP and reminders" });
  const choose = async (page, button, option) => {
    await page.getByRole("button", { name: button, exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
  };
  const download = async (page) => {
    const saved = page.waitForEvent("download");
    await panel(page).getByRole("button", { name: "Add to calendar" }).click();
    const file = await saved;
    assert.equal(file.suggestedFilename(), "sledge-matchday.ics");
    return readFile(await file.path(), "utf8");
  };
  const unfold = (text) => text.replace(/\r\n /g, "");
  const calendarStart = (t) =>
    new Date(t)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");
  const verifyCalendar = (file, version, startsAt) => {
    const data = unfold(file);
    assert(file.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
    assert(data.includes("SUMMARY:Derby\\, drinks\\; and friends"));
    assert(data.includes("First half\\nSecond half: "));
    assert(data.includes("UID:" + roomId + "@sledgeup.vercel.app"));
    assert(data.includes("SEQUENCE:" + version + "\r\n"));
    assert(data.includes("DTSTART:" + calendarStart(startsAt) + "\r\n"));
    assert(data.includes("URL:" + pageUrl));
  };
  try {
    const [owner, friend] = await Promise.all([person(host), person(guest)]);
    await Promise.all([owner.goto(pageUrl), friend.goto(pageUrl)]);
    await panel(friend)
      .getByRole("button", { name: "Going", exact: true })
      .click();
    await panel(friend)
      .getByRole("button", { name: "Going", exact: true, pressed: true })
      .waitFor();
    await panel(owner)
      .getByRole("button", { name: "Maybe", exact: true })
      .click();
    await panel(owner).getByText("1 going · 1 maybe").click();
    await panel(owner).getByText("Rohan", { exact: true }).waitFor();
    verifyCalendar(await download(friend), 1, start);
    await choose(friend, "Matchday reminder", "30 min before");
    await choose(
      friend,
      "Deadline reminder for " + market.question,
      "30 min before",
    );
    await friend.waitForFunction(() =>
      [...document.querySelectorAll(".md-reminder-control")].every((el) =>
        el.textContent.includes("30 min before"),
      ),
    );
    assert(
      await panel(friend).evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 2,
      ),
    );

    const nav = friend.getByRole("navigation", { name: "Main navigation" });
    await nav.getByRole("button", { name: /Activity/ }).click();
    const inbox = friend.getByRole("region", { name: "Notifications" });
    await inbox.getByRole("button", { name: "Reminders", exact: true }).click();
    await inbox.getByText(day.name + " starts soon", { exact: true }).waitFor();
    await inbox.getByRole("link", { name: "Open pool", exact: true }).click();
    await friend
      .getByRole("dialog")
      .getByRole("heading", { name: market.question })
      .waitFor();

    await owner
      .getByRole("button", { name: "Edit matchday", exact: true })
      .click();
    const later = new Date(Date.now() + 3 * 3600_000);
    const parts = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(later);
    await owner
      .getByLabel("Starts (your local time)")
      .fill(parts.replace(" ", "T"));
    await owner
      .getByRole("button", { name: "Save matchday", exact: true })
      .click();
    await owner.getByRole("dialog").waitFor({ state: "hidden" });
    assert.equal(day.version, 2);
    market.status = "final";
    market.outcome = "yes";
    await friend
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await nav.getByRole("button", { name: /Activity/ }).click();
    await inbox
      .getByText(day.name + " was rescheduled", { exact: true })
      .waitFor();
    assert.equal(
      await inbox.getByText("Entries close soon", { exact: true }).count(),
      0,
    );
    assert.equal(
      await inbox.getByText(day.name + " starts soon", { exact: true }).count(),
      0,
    );
    await inbox
      .getByRole("link", { name: "Open matchday", exact: true })
      .click();
    verifyCalendar(await download(friend), 2, day.startsAt);
    await choose(friend, "Matchday reminder", "Off");
    await panel(friend)
      .getByRole("button", { name: "Going", exact: true, pressed: true })
      .click();
    await panel(friend).getByText("0 going · 1 maybe").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      width +
        "px " +
        colorScheme +
        " RSVP, attendee privacy, pool and matchday reminders, reschedule and calendar export passed.",
    );
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
}
try {
  await rehearsal(1280, "dark");
  await rehearsal(390, "light");
  await rehearsal(320, "dark");
} finally {
  await browser.close();
}
