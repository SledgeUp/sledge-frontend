// Run against a local fixture build. This test never submits a wallet request.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const origin = process.env.UI_ORIGIN || "http://127.0.0.1:3391";
assert.equal(new URL(origin).hostname, "127.0.0.1");
const browser = await chromium.launch({
  executablePath: process.env.BROWSER || undefined,
});
const issues = [];
try {
  for (const width of [1440, 390, 320, 768]) {
    for (const theme of ["light", "dark"]) {
      const p = await browser.newPage({
        viewport: { width, height: width < 400 ? 844 : 925 },
        colorScheme: theme,
        hasTouch: width < 400,
        reducedMotion: width === 320 ? "reduce" : "no-preference",
      });
      p.setDefaultTimeout(6000);
      p.on("pageerror", (e) => {
        console.error(e.stack);
        issues.push([width, theme, e.message]);
      });
      const questions = [
        "Will Arsenal lead at Christmas?",
        "Will India win the second ODI?",
        "Will Mia release her album by Friday?",
      ];
      const pools = Array.from({ length: 19 }, (_, i) => ({
        id: "id" + i,
        address: "pool" + i,
        groupId: "demo",
        groupName: "The Night Shift",
        question: questions[i % 3],
        category: ["Football", "Cricket", "Other"][i % 3],
        status: i < 9 ? "open" : "final",
        kind: "standard",
        outcome: i < 9 ? "pending" : "yes",
        closeAt: new Date(
          Date.now() + (i < 8 ? 1 : -1) * 3600000,
        ).toISOString(),
        yesTotal: "6000000",
        noTotal: "4000000",
        yesPeople: 2,
        noPeople: 1,
      }));
      await p.route("**/api/v1/**", (r) =>
        !/(explore|status)$/.test(r.request().url())
          ? r.fulfill({
              status: 401,
              json: {
                ok: false,
                error: { code: "AUTH_REQUIRED", message: "Sign in" },
              },
            })
          : r.fulfill({
              json: {
                ok: true,
                data: r.request().url().endsWith("/status")
                  ? {
                      checkedAt: new Date(),
                      entries: "paused",
                      results: "running",
                      payouts: "delayed",
                    }
                  : {
                      pools,
                      live: [],
                      scores: [],
                      streams: [],
                      parlays: [
                        {
                          groupId: "demo",
                          id: "a",
                          status: "open",
                          closeAt: pools[0].closeAt,
                          groupName: "Night shift",
                          pot: "10000000",
                          ticketCount: 1,
                          title: "Friday night double",
                          entryFee: "10000000",
                          legCount: 2,
                        },
                      ],
                    },
              },
            }),
      );
      for (const route of [
        "/",
        "/app#/explore",
        "/app#/predictions",
        "/app#/discover",
        "/stats",
        "/privacy",
        "/terms",
        "/status",
        "/pool/invalid",
      ]) {
        await p.goto(origin + route, { waitUntil: "domcontentloaded" });
        await p.evaluate(() => document.fonts.ready);
        await p.waitForTimeout(360);
        if (route === "/") await p.locator(".demo-lanes").waitFor();
        if (route === "/app#/explore")
          await p.locator(".pm-card[data-pool-id]").first().waitFor();
        const drift = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (drift > 1) issues.push([width, theme, route, drift]);
        if (process.env.SHOTS)
          await p.screenshot({
            path:
              process.env.SHOTS +
              "/" +
              width +
              theme +
              (route.replace(/[^a-z]/g, "") || "home") +
              ".png",
          });
        if (route === "/") {
          await p.getByLabel("Increase your share").click();
          for (const [name, amount] of [
            ["Win", 14],
            ["Loss", 0],
            ["Refund", 7],
            ["Missed cutoff", 7],
          ]) {
            await p.getByRole("button", { name, exact: true }).click();
            assert.equal(
              await p.locator(".demo-lanes strong").first().textContent(),
              "Get " + amount,
            );
          }
          assert.equal(
            await p.locator(".demo-lanes strong").last().textContent(),
            "Get 0",
          );
        }
        if (route === "/app#/explore") {
          assert.equal(await p.locator(".pm-card[data-pool-id]").count(), 8);
          await p.getByRole("button", { name: "Next question" }).click();
          await p.getByRole("button", { name: "Results", exact: true }).click();
          assert.equal(await p.locator(".pm-card[data-pool-id]").count(), 11);
          assert.equal(await p.locator(".pm-card .pm-yes").count(), 0);
          await p.getByRole("button", { name: "All", exact: true }).click();
          const expires = new Date(Date.now() - 1).toISOString();
          pools[0].closeAt = expires;
          await p.evaluate(() => window.dispatchEvent(new Event("focus")));
          await p.waitForFunction(
            () =>
              document.querySelectorAll(".pm-card[data-pool-id]").length === 7,
          );
          assert.equal(await p.locator('[data-pool-id="id0"]').count(), 0);
          pools[0].closeAt = pools[1].closeAt;
        }
        if (route === "/status")
          await p.getByText("delayed", { exact: true }).waitFor();
      }
      console.log(width, theme, "complete");
      await p.close();
    }
  }
} finally {
  await browser.close();
}
assert.deepEqual(issues, []);
