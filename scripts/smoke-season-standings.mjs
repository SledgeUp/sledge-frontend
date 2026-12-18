// Exercises the real group navigation and season UI against local browser fixtures.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

const origin = process.env.STANDINGS_UI_ORIGIN ?? "http://127.0.0.1:3314";
assert(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
const browser = await chromium.launch({ executablePath: process.env.STANDINGS_CHROMIUM_PATH });
const headers = {
  "access-control-allow-origin": origin,
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,OPTIONS",
};
const groupId = randomUUID(), userId = randomUUID();
const groupPath = "/groups/" + groupId, standingsPath = groupPath + "/matchdays/standings";
const stamp = new Date().toISOString();
const year = new Date(stamp).getUTCFullYear();
const displayName = "Maya";
const group = {
  id: groupId, name: "Weekend XI", visibility: "private", description: "", version: 1,
  rooms: [], teams: [], role: "member", members: [{ userId, displayName, role: "member" }],
};
const user = { id: userId, aud: "authenticated", user_metadata: {}, app_metadata: {}, created_at: stamp };
const session = {
  access_token: "fixture-" + userId, refresh_token: "fixture",
  expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: "bearer", user,
};
const board = {
  season: year, seasons: [year, year - 1, year - 2], matchdays: 2, pools: 4,
  rows: [
    { rank: 1, userId, displayName, correct: 3, settled: 4 },
    { rank: 1, userId: randomUUID(), displayName: "Rohan-The-Long-Name-With-No-Spaces-Between-These-Words", correct: 3, settled: 4 },
    { rank: 3, userId: randomUUID(), displayName: "Sam", correct: 1, settled: 2 },
  ],
};

async function run(width) {
  let failure = 0;
  const requests = [], errors = [];
  const context = await browser.newContext({
    viewport: { width, height: width > 600 ? 900 : 780 }, isMobile: width < 500, hasTouch: width < 500,
    colorScheme: process.env.SLEDGE_QA_THEME ?? (width === 390 ? "light" : "dark"),
  });
  try {
    await context.addCookies([{ url: origin, name: "vertigo-consumer-auth",
      value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url") }]);
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.route("https://sledge-auth-fixture.test/**", (route) => route.fulfill({
      headers, json: route.request().url().endsWith("/settings") ? { external: { google: true } } : user,
    }));
    await page.route("https://sledge-api.vercel.app/api/v1/**", (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname.slice(7);
      const reply = (data) => route.fulfill({ headers, json: { ok: true, data } });
      if (route.request().method() === "OPTIONS") return reply(null);
      if (path === "/me") return reply({ id: userId, displayName });
      if (path === "/groups") return reply([group]);
      if (path === groupPath) return reply(group);
      if (path === "/explore") return reply({ pools: [], parlays: [], streams: [], live: [], scores: [] });
      if (path === "/care/settings") return reply({ onboardingDismissed: true, notifications: true });
      if (path === "/activity") return reply({ unread: 0, items: [] });
      if (path !== standingsPath) return reply([]);
      assert.equal(route.request().headers().authorization, "Bearer " + session.access_token);
      const season = Number(url.searchParams.get("season") ?? year);
      requests.push(season);
      if (failure) return route.fulfill({ headers, status: failure,
        json: { ok: false, error: { code: failure === 404 ? "NOT_FOUND" : "UNAVAILABLE", message: "Unavailable" } } });
      if (season === year) return reply(board);
      return reply({
        ...board, season, matchdays: season === year - 1 ? 1 : 0, pools: season === year - 1 ? 1 : 0,
        rows: season === year - 1 ? [{ ...board.rows[2], rank: 1, correct: 1, settled: 1 }] : [],
      });
    });
    await page.goto(origin + "/app#/g/" + groupId + "/matchdays");
    await page.getByRole("region", { name: "Matchday hub" })
      .getByRole("button", { name: "Season standings", exact: true }).click();
    assert(page.url().endsWith("/standings"));
    const view = page.getByRole("region", { name: "Group season standings" });
    const table = view.getByRole("table", { name: year + " standings" });
    await table.getByRole("cell", { name: "75%", exact: true }).first().waitFor();
    const ranks = await table.locator("tbody tr > td:first-child").allTextContents();
    assert.deepEqual(ranks, ["1", "1", "3"]);
    assert.match(await table.locator("tr[data-viewer]").getByRole("rowheader").innerText(), /Maya\s*You/);
    assert.equal(await table.getByRole("cell", { name: "3/4", exact: true }).count(), 2);
    assert(await view.evaluate((node) => node.scrollWidth <= node.clientWidth + 1));
    assert(await table.evaluate((node) => node.scrollWidth <= node.clientWidth + 1));

    const choose = async (y) => {
      await view.getByRole("button", { name: "Season", exact: true }).click();
      await page.getByRole("option", { name: String(y), exact: true }).click();
    };
    await choose(year - 1);
    await view.getByRole("table", { name: (year - 1) + " standings" }).getByRole("cell", { name: "100%" }).waitFor();
    assert.equal(await table.count(), 0);
    await choose(year - 2);
    await view.getByText("No scored picks this season yet.").waitFor();
    await choose(year);
    await table.waitFor();
    failure = 503;
    await view.getByRole("button", { name: "Refresh", exact: true }).click();
    await view.getByText(/Showing the last update/).waitFor();
    assert.equal(await table.count(), 1);
    failure = 0;
    await view.getByRole("button", { name: "Retry", exact: true }).click();
    await view.getByText(/Showing the last update/).waitFor({ state: "hidden" });
    failure = 404;
    await view.getByRole("button", { name: "Refresh", exact: true }).click();
    await view.getByText(/Standings are unavailable/).waitFor();
    assert.equal(await table.count(), 0);
    await view.getByRole("button", { name: "View matchdays" }).click();
    await page.getByRole("region", { name: "Matchday hub" }).waitFor();
    assert.deepEqual(requests.slice(0, 4), [year, year - 1, year - 2, year]);
    assert.deepEqual(errors, []);
    console.log(width + "px season standings passed navigation, season selection, ties, empty state, retry and stale-data clearing.");
  } finally {
    await context.close();
  }
}

try {
  for (const width of [1280, 390, 320]) await run(width);
} finally {
  await browser.close();
}
