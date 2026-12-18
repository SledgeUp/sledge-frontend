import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: process.env.ACCOUNT_CHROMIUM_PATH || undefined,
});
const origin = process.env.ACCOUNT_UI_ORIGIN || "http://127.0.0.1:3287";
assert(
  ["localhost", "127.0.0.1"].includes(new URL(origin).hostname),
  "Use a local fixture build only.",
);
const accountId = "3b85e3f4-cd31-44c6-9637-b1bbc1341332",
  address = "BiKqiZYDApvuLxXtEXrgfU27vDi8srKvVnF6vxQzgo3T",
  walletId = "ab85e3f4-cd31-44c6-9637-b1bbc1341332";
const user = {
  id: accountId,
  aud: "authenticated",
  identities: [{ id: "web3", provider: "web3", identity_data: {} }],
  user_metadata: {},
  app_metadata: {},
  created_at: new Date().toISOString(),
};
const session = {
  access_token: "sledge-local-fixture",
  refresh_token: "local-refresh",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  expires_in: 3600,
  token_type: "bearer",
  user,
};
// Run only against a production build using the fixture Supabase URL and publishable key. Every browser API request is mocked.
const headers = {
  "access-control-allow-origin": origin,
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
};
const errors = [];
const makeDetails = () => ({
  username: null,
  avatar: null,
  preferredWallet: null,
  dailyLimit: null,
  coolingUntil: null,
  matchReminders: true,
  coownerInvites: true,
  results: true,
  payouts: true,
  activityReminders: true,
  memberSince: "2026-12-01T00:00:00.000Z",
  referralCode: "0123456789abcdef01234567",
  authorizedToday: "4500000",
  referred: false,
  referrals: [{ createdAt: "2026-12-10T00:00:00Z" }],
  sessions: [
    {
      id: "s1",
      device:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36",
      lastSeen: "2026-12-11T13:30:00Z",
      revokedAt: null,
      current: true,
    },
    {
      id: "s2",
      device:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      lastSeen: "2026-12-11T13:00:00Z",
      revokedAt: null,
      current: false,
    },
  ],
});
const portfolio = {
  network: "devnet",
  available: "24500000",
  active: "5000000",
  pending: "9750000",
  withdrawnWallets: 0,
  unavailable: 0,
  awaitingScoring: 0,
  wallets: [{ id: walletId, address, balance: "24500000" }],
  performance: {
    correct: 8,
    total: 10,
    wins: 3,
    decisions: 4,
    streak: 2,
    categories: [
      { name: "Football", correct: 5, total: 6 },
      { name: "Parlays", correct: 3, total: 4 },
    ],
  },
  shared: [
    {
      entry: "fixture",
      title: "Weekend duo",
      owners: 2,
      share: "4000000",
      status: "Settled",
      link:
        "https://explorer.solana.com/address/" + address + "?cluster=devnet",
    },
  ],
  reminders: [
    {
      kind: "results",
      text: "Result: Weekend pool · YES",
      link:
        "https://explorer.solana.com/address/" + address + "?cluster=devnet",
    },
  ],
};
const transactions = {
  limitPerWallet: 25,
  transactions: [
    {
      id: "one",
      wallet: address,
      kind: "Winnings",
      amount: "9750000",
      at: 1796994000,
      link: "https://explorer.solana.com/tx/fixture?cluster=devnet",
    },
    {
      id: "two",
      wallet: address,
      kind: "Stake",
      amount: "-5000000",
      at: 1796993000,
      link: "https://explorer.solana.com/tx/fixture2?cluster=devnet",
    },
  ],
};
async function scenario(width, theme, fallback = false) {
  const p = await browser.newPage({
    viewport: { width, height: 850 },
    hasTouch: width < 500,
    isMobile: width < 500,
    colorScheme: process.env.SLEDGE_QA_THEME ?? (theme),
  });
  p.on("pageerror", (e) => errors.push(e.message));
  await p.context().addCookies([
    {
      name: "vertigo-consumer-auth",
      value:
        "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
      url: origin,
    },
  ]);
  await p.route("https://sledge-auth-fixture.test/auth/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    return r.fulfill({
      json: path.endsWith("/settings") ? { external: { google: true } } : user,
      headers,
    });
  });
  let d = makeDetails(),
    name = "Alex Morgan",
    linked = true,
    notification = true;
  await p.route("https://sledge-api.vercel.app/api/v1/**", async (r) => {
    const path = new URL(r.request().url()).pathname.slice("/api/v1".length),
      method = r.request().method();
    if (method === "OPTIONS")
      return r.fulfill({ status: 200, headers, body: "" });
    let data = [];
    if (path === "/me") {
      if (method === "PATCH") name = r.request().postDataJSON().displayName;
      data = { id: accountId, displayName: name };
    }
    if (path === "/wallets")
      data = linked
        ? [{ id: walletId, namespace: "solana", network: "devnet", address }]
        : [];
    if (path === "/wallets/" + walletId + "/revoke") linked = false;
    if (path === "/account/details") {
      if (fallback)
        return r.fulfill({
          status: 503,
          json: {
            ok: false,
            error: {
              code: "UNAVAILABLE",
              message:
                "Account upgrades are being activated. Please try again shortly.",
            },
          },
          headers,
        });
      if (method === "PATCH") {
        const change = r.request().postDataJSON();
        d = {
          ...d,
          ...change,
          ...(change.coolingDays
            ? {
                coolingUntil: new Date(
                  Date.now() + change.coolingDays * 86400000,
                ).toISOString(),
              }
            : {}),
        };
      }
      data = d;
    }
    if (path === "/account/portfolio") data = portfolio;
    if (path === "/account/transactions") data = transactions;
    if (path === "/account/referral") {
      d.referred = true;
      data = { claimed: true, z: 1 };
    }
    if (path === "/account/sessions/revoke-others") {
      d.sessions[1].revokedAt = new Date().toISOString();
      data = { revoked: true };
    }
    if (path === "/care/settings") {
      if (method === "PATCH")
        notification = r.request().postDataJSON().notifications;
      data = {
        onboardingDismissed: true,
        notifications: notification,
        analyticsConsent: false,
        operator: width === 1280,
        closurePending: false,
      };
    }
    if (path === "/explore")
      data = { streams: [], live: [], scores: [], pools: [], parlays: [] };
    if (path === "/care/cases") data = [];
    await r.fulfill({ json: { ok: true, data }, headers });
  });
  await p.goto(origin + "/app#/account");
  const v = p.locator(".account-page");
  await v.waitFor();
  const nav = v.getByRole("navigation", { name: "Settings sections" });
  const select = async (name) => {
    if (width > 850)
      await nav.getByRole("button", { name, exact: true }).click();
    else
      await v
        .getByRole("combobox", { name: "Account section" })
        .selectOption({ label: name });
  };
  await v.getByText("24.50", { exact: false }).first().waitFor();
  await v.getByRole("heading", { name: "Portfolio", exact: true }).waitFor();
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    width,
  );
  if (process.env.ACCOUNT_SCREENSHOTS)
    await p.screenshot({
      path:
        process.env.ACCOUNT_SCREENSHOTS +
        "/sledge-expanded-" +
        width +
        "-" +
        theme +
        "-overview.png",
    });
  await select("Profile");
  await v.getByRole("textbox", { name: "Display name" }).fill("Alex Updated");
  await v.getByRole("button", { name: "Save name" }).click();
  await v.getByText("Alex Updated", { exact: true }).first().waitFor();
  if (fallback) {
    await v
      .getByText("Account upgrades are being activated.", { exact: false })
      .waitFor();
    await select("Wallets");
    await v.getByText("Solana devnet", { exact: false }).first().waitFor();
    await p.close();
    return;
  }
  await v.getByRole("textbox", { name: "Username" }).fill("alex_new");
  await v.getByRole("button", { name: "Save username" }).click();
  await v.getByText("@alex_new", { exact: true }).waitFor();
  const png = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "red";
    ctx.fillRect(0, 0, 32, 32);
    return c.toDataURL("image/png").split(",")[1];
  });
  await v.locator("input[type=file]").setInputFiles({
    name: "avatar.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await v.getByText("Profile photo updated.").waitFor();
  assert(await v.locator(".account-profile-image img").isVisible());
  await v.getByText("Weekend duo", { exact: true }).waitFor();
  await select("Wallets");
  await v.getByRole("button", { name: "Set preferred" }).click();
  await v.getByText("Preferred wallet saved.").waitFor();
  await select("Transactions");
  await v.getByText("Winnings", { exact: true }).waitFor();
  await v.getByRole("button", { name: "Outgoing", exact: true }).click();
  assert.equal(await v.getByText("Winnings", { exact: true }).count(), 0);
  await v.getByText("Stake", { exact: true }).waitFor();
  await select("Sign-in & security");
  const sessions = v.getByRole("list", { name: "Recent sessions" });
  const currentSession = sessions.getByRole("listitem").first();
  await currentSession.getByText("Chrome on Mac", { exact: true }).waitFor();
  await currentSession.getByText("Current session", { exact: false }).waitFor();
  await sessions.getByText("Safari on iPhone", { exact: true }).waitFor();
  assert.equal(
    await sessions.getByText("Mozilla", { exact: false }).count(),
    0,
  );
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    width,
  );
  await v.getByRole("button", { name: "Sign out other sessions" }).click();
  await v.getByRole("button", { name: "Confirm", exact: true }).click();
  await sessions.getByText("Signed out", { exact: true }).waitFor();
  await currentSession.getByText("Current session", { exact: false }).waitFor();
  await select("Notifications");
  await v.getByText("Result: Weekend pool · YES").waitFor();
  await v
    .getByRole("checkbox", {
      name: "Results Final results for your recent predictions.",
    })
    .click();
  await v.getByText("No recent prediction reminders.").waitFor();
  await select("Play controls");
  await v
    .getByRole("textbox", { name: "24-hour spending limit (test USDC)" })
    .fill("5.25");
  await v.getByRole("button", { name: "Set limit" }).click();
  await v.getByText("Spending limit saved.").waitFor();
  await v.getByRole("button", { name: "Pause for 24 hours" }).click();
  await v.getByRole("button", { name: "Confirm pause" }).click();
  await v.getByText("Funding paused until", { exact: false }).waitFor();
  if (process.env.ACCOUNT_SCREENSHOTS)
    await p.screenshot({
      path:
        process.env.ACCOUNT_SCREENSHOTS +
        "/sledge-expanded-" +
        width +
        "-" +
        theme +
        "-limits.png",
    });
  await select("Performance");
  await v.getByText("80%", { exact: true }).waitFor();
  await v.getByText("75%", { exact: true }).waitFor();
  await select("Referrals");
  await v.getByText("First friend", { exact: false }).waitFor();
  await v
    .getByRole("textbox", { name: "Have a referral code?" })
    .fill("abcdef0123456789abcdef01");
  await v.getByRole("button", { name: "Apply code" }).click();
  await v.getByText("Referral credited", { exact: true }).waitFor();
  await select("Privacy & data");
  await v
    .getByRole("checkbox", { name: "Receive in-app notifications" })
    .click();
  await select("Support");
  await v.getByRole("heading", { name: "Support requests" }).waitFor();
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    width,
  );
  await p.close();
}
try {
  await scenario(1280, "dark");
  await scenario(390, "light");
  await scenario(320, "dark");
  await scenario(390, "dark", true);
  assert.deepEqual(errors, []);
  console.log(
    "Account QA passed: overview, profile, wallet preference, transaction filters, session revocation, notification toggles, spending limit and cooling-off, performance, referrals, privacy and support, 1280/390/320 widths, migration fallback.",
  );
} finally {
  await browser.close();
}
