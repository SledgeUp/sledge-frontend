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
          const toggle = p
            .getByRole("button", { name: "Dark mode", exact: true })
            .first();
          await toggle.click();
          await p.waitForFunction(
            (expected) => document.documentElement.dataset.theme === expected,
            theme === "dark" ? "light" : "dark",
          );
          await toggle.click();
          await p.waitForFunction(
            (expected) => document.documentElement.dataset.theme === expected,
            theme,
          );
          assert.equal(
            await p
              .locator(".clubhouse-intro p")
              .evaluate((el) => getComputedStyle(el).color),
            "rgb(16, 15, 14)",
          );
          assert.deepEqual(
            await p.locator(".clubhouse-banter b").allTextContents(),
            ["Mira", "Jay"],
          );
          const room = p.getByRole("region", {
            name: "A home for your group.",
          });
          const groupNav = room.getByRole("navigation", {
            name: "Example group sections",
          });
          await room.getByRole("button", { name: "I’m going" }).click();
          await room.getByText("1 pool · 7 going").waitFor();
          await groupNav
            .getByRole("button", { name: "Chat", exact: true })
            .click();
          await room
            .getByRole("textbox", { name: "Message your group" })
            .fill("See you at kickoff!");
          await room.getByRole("button", { name: "Send", exact: true }).click();
          await room
            .getByText("See you at kickoff!", { exact: true })
            .waitFor();
          await groupNav.getByRole("button", { name: "Custom pools" }).click();
          await room.getByRole("button", { name: "New pool" }).click();
          await room
            .getByLabel("Question", { exact: true })
            .fill("Will there be a goal in stoppage time?");
          await room
            .getByLabel("Resolution rule")
            .fill("Use the official match report.");
          await room
            .getByRole("button", { name: "Publish example pool" })
            .click();
          const newPool = room.getByRole("group", {
            name: "Will there be a goal in stoppage time?",
          });
          await newPool
            .getByRole("button", { name: "No", exact: true })
            .click();
          await room
            .getByRole("status")
            .getByText("Example pick saved · No")
            .waitFor();
          await groupNav
            .getByRole("button", { name: "Watch together" })
            .click();
          await room
            .getByRole("button", { name: "Join watch preview" })
            .click();
          await room
            .getByRole("status")
            .getByText("You joined the example watch-along.")
            .waitFor();
          await room.getByRole("button", { name: "Leave preview" }).click();
          await groupNav.getByRole("button", { name: "Matchdays" }).click();
          await room.getByText("2 pools · 7 going").waitFor();
          if (process.env.SHOTS)
            await room.screenshot({
              path: process.env.SHOTS + "/" + width + theme + "group.png",
            });
          await room
            .getByRole("button", { name: "Create a group", exact: true })
            .click();
          await room.getByLabel("Group name").fill("Wednesday League");
          await room.getByLabel("Visibility").selectOption("public");
          await room
            .getByRole("button", { name: "Create example group" })
            .click();
          await room.getByText("Wednesday League", { exact: true }).waitFor();
          await room
            .getByText("Created by you · Public", { exact: true })
            .waitFor();
          await groupNav
            .getByRole("button", { name: "Chat", exact: true })
            .click();
          await room
            .getByText("Send the first message to your group.")
            .waitFor();
          const preview = p.locator("#pools");
          const sampleCarousel = preview.getByRole("region", {
            name: "Featured markets",
          });
          await sampleCarousel
            .getByRole("heading", { name: "Will Arsenal beat Liverpool?" })
            .waitFor();
          await sampleCarousel
            .getByRole("button", { name: "Next question" })
            .click();
          await sampleCarousel
            .getByRole("heading", { name: /fifth map/ })
            .waitFor();
          await sampleCarousel
            .getByRole("button", { name: "Previous question" })
            .click();
          assert.deepEqual(
            (
              await preview.getByRole("heading", { level: 3 }).allTextContents()
            ).map((text) => text.trim()),
            ["In play", "Most played", "All pools"],
          );
          await preview.getByRole("navigation").getByText("Saved").click();
          const cards = preview.locator(".market");
          assert.equal(await cards.count(), 3);
          for (const name of ["Arsenal", "encore", "fifth map"])
            await cards.filter({ hasText: name }).waitFor();
          if (process.env.SHOTS)
            await preview.screenshot({
              path: process.env.SHOTS + "/" + width + theme + "saved.png",
            });
          await preview.locator(".market .tool").first().click();
          assert.equal(await cards.count(), 2);
          await preview.getByRole("navigation").getByText("Explore").click();
          await preview
            .getByRole("button", { name: /Save .*Arsenal/ })
            .first()
            .click();
          await preview.getByRole("navigation").getByText("Saved").click();
          assert.equal(await cards.count(), 3);
          assert.equal(
            await p.evaluate(() => localStorage.getItem("sledge-saved-pools")),
            null,
          );
          await preview.getByText("Groups", { exact: true }).click();
          await preview
            .locator(".leg")
            .last()
            .getByText("Yes", { exact: true })
            .click();
          await preview.getByText("Split the ticket", { exact: false }).click();
          await p
            .getByText("Three picks. One ticket.", { exact: true })
            .waitFor();
          const bar = p.locator("#big");
          await bar.scrollIntoViewIfNeeded();
          const rect = await bar.boundingBox();
          const x = rect.x + rect.width * 0.64,
            y = rect.y + 30;
          if (width < 400) await p.touchscreen.tap(x, y);
          else await p.mouse.click(x, y);
          assert.equal(await bar.getAttribute("aria-valuenow"), "64");
          await p.getByLabel("Increase your share").click();
          assert.equal(await p.locator(".adjust input").inputValue(), "65");
          for (const n of [2, 3, 4, 5]) {
            await p.getByLabel(n + " ticket owners").click();
            assert.equal(await p.locator(".person").count(), n);
            for (const [name, total] of [
              ["Win", 24],
              ["Loss", 0],
              ["Refund", 10],
              ["Missed cutoff", null],
            ]) {
              await p.getByRole("button", { name, exact: true }).click();
              const values = (
                await p.locator(".demo-lanes strong").allTextContents()
              ).map(parseFloat);
              if (total === null) assert.equal(values.at(-1), 0);
              else
                assert.equal(
                  Math.round(values.reduce((a, b) => a + b) * 100),
                  100 * total,
                );
            }
          }
          await p.getByText("Reset example").click();
          assert.equal(await bar.getAttribute("aria-valuenow"), "50");
          if (process.env.SHOTS)
            await p.locator("#tickets").screenshot({
              path: process.env.SHOTS + "/" + width + theme + "ticket.png",
            });
        }
        if (route === "/app#/explore") {
          assert.equal(await p.locator(".pm-card[data-pool-id]").count(), 8);
          const feature = p.getByRole("region", { name: "Featured markets" });
          await feature.getByRole("button", { name: "Yes 60%" }).waitFor();
          const choices = feature.getByRole("group", {
            name: "Featured questions",
          });
          await choices.getByRole("button").nth(1).click();
          await feature.getByRole("heading", { name: /India/ }).waitFor();
          assert.ok(
            await p.evaluate(
              () =>
                document
                  .querySelector(".panorama")
                  .compareDocumentPosition(
                    document.querySelector(".panorama-most"),
                  ) & Node.DOCUMENT_POSITION_FOLLOWING,
            ),
          );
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
