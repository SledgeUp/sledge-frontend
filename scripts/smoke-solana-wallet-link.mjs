// Browser regression with a stub Wallet Standard wallet and intercepted auth/API responses.
// Start Next on port 3410 with CONSUMER_ENVIRONMENT=testnet and these build-time values:
// NEXT_PUBLIC_API_URL=http://127.0.0.1:3411, NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3412,
// NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_local_ui_fixture,
// NEXT_PUBLIC_SOLANA_CLUSTER=devnet and the public devnet program/mint from .env.example.
// Run: node scripts/smoke-solana-wallet-link.mjs. No real wallet or RPC is used.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = process.env.WALLET_QA_ORIGIN ?? "http://localhost:3410";
const authOrigin = process.env.WALLET_QA_AUTH_ORIGIN ?? "http://127.0.0.1:3412";
const apiOrigin = process.env.WALLET_QA_API_ORIGIN ?? "http://127.0.0.1:3411";
const wallet = "11111111111111111111111111111111";
const profile = { id: "3b85e3f4-cd31-44c6-9637-b1bbc1341332", displayName: "Wallet QA" };
const user = { id: profile.id, aud: "authenticated", user_metadata: {}, app_metadata: {}, created_at: new Date().toISOString() };
const session = { access_token: "local-ui-fixture-token", refresh_token: "local-ui-fixture-refresh", expires_in: 3600, token_type: "bearer", user };
const link = { id: "159c2676-507a-41d5-aa28-8e27193041c3", namespace: "solana", network: "devnet", address: wallet };
const browser = await chromium.launch({ headless: true, executablePath: process.env.B4_CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage({ colorScheme: process.env.SLEDGE_QA_THEME || "light", viewport: { width: Number(process.env.WALLET_QA_WIDTH || 1280), height: 850 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  let loginCalls = 0;
  let challengeCalls = 0;
  let verifyCalls = 0;
  let links = [];
  await page.addInitScript((address) => {
    const account = { address, publicKey: new Uint8Array(32), chains: ["solana:devnet"], features: ["solana:signMessage", "solana:signTransaction"] };
    let rejected = false;
    const fixture = {
      name: "QA Solana Wallet", version: "1.0.0", icon: "", chains: account.chains, accounts: [account],
      features: {
        "standard:connect": { version: "1.0.0", connect: async () => ({ accounts: [account] }) },
        "solana:signTransaction": { version: "1.0.0", signTransaction: async () => { throw Error("Unexpected transaction"); } },
        "solana:signMessage": {
          version: "1.0.0",
          signMessage: async ({message}) => {
            if (!rejected && new TextDecoder().decode(message).startsWith("QA ownership challenge")) {
              rejected = true;
              throw Error("User declined the ownership signature.");
            }
            return [{signature: new Uint8Array(64).fill(1)}];
          },
        },
      },
    };
    window.addEventListener("wallet-standard:app-ready", ({detail}) => detail.register(fixture));
  }, wallet);
  const json = (route, data, status = 200) => route.fulfill({
    status, json: data, headers: {
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, POST, PATCH, OPTIONS",
      "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version",
    },
  });
  await page.route(authOrigin + "/auth/**", (route) => {
    const path = new URL(route.request().url());
    if (route.request().method() === "OPTIONS") return json(route, {});
    if (path.pathname.endsWith("/settings")) return json(route, {external:{google:false}});
    if (path.pathname.endsWith("/token") && path.searchParams.get("grant_type") === "web3") {
      loginCalls++;
      return json(route, session);
    }
    if (path.pathname.endsWith("/logout")) return json(route, {});
    if (path.pathname.endsWith("/user")) return json(route, user);
    throw Error("Unexpected auth fixture route: " + path.pathname);
  });
  await page.route(apiOrigin + "/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^\/api\/v1/, "");
    const data = (data) => json(route, {ok:true,data});
    if (req.method() === "OPTIONS") return json(route, {});
    if (path === "/me") return req.headers().authorization
      ? data(profile)
      : json(route, {ok:false,error:{code:"AUTH_REQUIRED",message:"Sign in."}},401);
    if (path === "/account/details" || path === "/account/portfolio")
      return json(route,{ok:false,error:{code:"UNAVAILABLE",message:"Account details unavailable in this wallet fixture."}},503);
    if (path === "/wallets") return data(links);
    if (path === "/wallets/challenge") {
      challengeCalls++;
      assert.deepEqual(req.postDataJSON(), {namespace:"solana",network:"devnet",address:wallet});
      return data({id:"qa-challenge",message:"QA ownership challenge"});
    }
    if (path === "/wallets/verify") {
      verifyCalls++;
      if (verifyCalls === 1) return json(route, {ok:false,error:{code:"INVALID_INPUT",message:"Wallet proof is invalid or expired."}},400);
      links = [link];
      return data(link);
    }
    if (path === "/catalog") return data({provenance:"fixture",items:[]});
    if (path === "/explore") return data({live:[],rooms:[],pools:[],parlays:[],streams:[],scores:[]});
    if (path === "/care/settings") return data({onboardingDismissed:true});
    return data([]);
  });

  await page.goto(origin + "/app", { waitUntil: "domcontentloaded" });
  const openSignIn = () => page.getByRole("button", {name:"Sign in",exact:true}).filter({visible:true}).first().click();
  const dialog = page.getByRole("dialog");
  const pick = () => dialog.getByRole("button", {name:"QA Solana Wallet"}).click();
  await openSignIn();
  await pick();
  await page.getByRole("alert").filter({hasText:"Signed in, but your Solana wallet could not be linked."}).waitFor();
  await page.locator(".product-header").getByRole("button", {name:"Account",exact:true}).click();
  if (page.viewportSize().width <= 850) {
    await page.getByRole("combobox", {name:"Account section"}).selectOption({label:"Wallets"});
  } else {
    await page.getByRole("button",{name:"Wallets",exact:true}).click();
  }
  await page.getByRole("button", {name:"Link wallet",exact:true}).click();
  await pick();
  await dialog.getByRole("alert").filter({hasText:"Wallet proof is invalid or expired."}).waitFor();
  await pick();
  await page.getByRole("status").filter({hasText:"Solana wallet linked."}).waitFor();
  await page.locator(".account-wallet-row").filter({hasText:wallet}).waitFor();
  assert.equal(loginCalls, 1, "link recovery should not sign in again");
  assert.equal(challengeCalls, 3);
  assert.equal(verifyCalls, 2);
  await page.getByRole("button", {name:"Sign out",exact:true}).click();
  await openSignIn();
  await pick();
  await page.getByRole("status").filter({hasText:"Signed in with Solana. Wallet linked."}).waitFor();
  assert.equal(challengeCalls, 3, "existing devnet link should not require a second signature");
  assert.deepEqual(errors, []);
  console.log("PASS: declined link stays signed in, API rejection is visible, Account retries successfully, and sign-in reuses a verified devnet link.");
} finally {
  await browser.close();
}
