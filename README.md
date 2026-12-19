# Sledge frontend

The Next.js web app for Sledge, a social prediction market on **Solana devnet with test USDC**. Sign in with Google or a Solana wallet to join public or private groups, switch between Chat and Pools in match rooms, back Yes or No, split parlay tickets with friends, and join watch-alongs with scorecards and reactions.

[Try Sledge](https://sledge.live/app) · [App tour](https://sledgeup.mintlify.site/guide/app-tour) · [User Guide](https://sledgeup.mintlify.site/guide/first-prediction) · [Technical Docs](https://sledgeup.mintlify.site/technical/architecture) · [Technical walkthrough](https://gist.github.com/ManiBAJPAI22/37969499448b5dad114098309824e5bb) · [Program on Solana Explorer](https://explorer.solana.com/address/6r2eQFQed2DD9PzfgQ3cf5SUkQC5JS4tsfgLw1xkaQR3?cluster=devnet)

![Explore with a featured pool, a photo selector and the In play section](docs/images/explore-panorama.jpg)

## Submission walkthrough

Start in Explore or open a [public pool](https://sledgeup.vercel.app/pool/3GTcEoLqC6whs5ShsMXpX9a1YPA4rY3wtMwFeecBLHYw). In a group, create a custom pool or choose an official football result. The pool view shows stake share, the resolution timeline, and an Explorer link. In Parlays, choose an all-correct or highest-score contest and fund a ticket solo or with friends. My predictions shows pool and parlay receipts.

- **One ticket, two owners.** Two rehearsal wallets funded a 10 test USDC ticket that hit all three picks. It was the only funded ticket and each owner received 5. [Host payout](https://explorer.solana.com/tx/5dksbeNRceVwMHEeCpM5a7PTdno2bCiqH4JgRyLFwpKnjuz92mXxMv62TgoCaPcHdoYGjyxG9KpBTBztMJcptbrW?cluster=devnet) · [Friend payout](https://explorer.solana.com/tx/3ndaAfkivuUg1jKWmDie7HTpDTt76bhbJrbCDu7vuNCwsWkJcrW1UEWDAHFpNX6q7WRfKrsxEbPv43DoD8v2qEWw?cluster=devnet)
- **Custom pool.** Two wallets backed opposite sides with 5 each. The creator proposed Yes and the keeper paid 10 test USDC to the winning wallet. [Pool payout](https://explorer.solana.com/tx/58UVBy8oWbcwPBcjYmMvyn1sANccGQ8QdNzqXmAkTRACXSiA4XmeUYBa8HHKTtLNas2Wu92gVK2GBLJxkQGWiAgN?cluster=devnet)
- **Official football data.** The Feyenoord proposal includes a SHA-256 evidence hash in its Solana transaction memo. [Proposal](https://explorer.solana.com/tx/9XB3UFH2wuNoZYdVfVh2tYdt9pku14279Y4SKC1WY7g3Y1xe3F3P5VGyPcf6nCH8Z1jz7oPygHah5wjJpCp1vst?cluster=devnet)

## Code map

| Path | What it is |
| --- | --- |
| `src/features/` | Screens: `consumer-app.tsx` (state and views), `shell.tsx` (main navigation, group sidebar, members panel and hash routes), `chat.tsx` (group chat channels with pool announcements and group chat), `practice*.tsx` and `parlay.tsx` (B), `sledge.tsx` (Solana pools), `sledge-live.tsx` (public Explore feed and live match rooms), `sledge-stream.tsx` (group live streams: host studio with quick bets, viewer with chat, reactions, win alerts and leaderboard), `sledge-parlays.tsx` (on-chain parlays; it recomputes each parlay's leg fingerprint against the one stored on Solana). B's practice slips are hidden when Solana is configured |
| `src/lib/api.ts` | Points the shared `request()` client at `NEXT_PUBLIC_API_URL` with the user's token |
| `src/lib/solana-wallet.ts` | Wallet Standard wallets (Phantom, Solflare, ...), plus a localnet-only burner for development |
| `src/app/pool/[address]`, `src/app/api/og/pool/[address]`, `src/app/actions.json` | Public share page, live card image, and the Blink mapping to the backend's Actions |
| `scripts/e2e-chat.mjs` | Browser end-to-end check of group chat: two people talk in #general, a new pool posts a card that the friend backs from the chat, the host deletes a message, and a room gets its own channel |
| `scripts/e2e-solana-pool.mjs` | Browser end-to-end check (two people, a group, a pool, stakes, result, payout) |
| `scripts/e2e-live.mjs`, `scripts/e2e-explore.mjs` | Browser end-to-end checks. Live rooms: a signed-out visitor watches a replay, signs in from Back YES and stakes, and the keeper settles the pool with no human. Explore: a signed-out visitor finds a public group's pool and parlay and joins by staking. |
| `scripts/e2e-stream.mjs` | Browser end-to-end check of live streams, with Chrome's fake camera and the LiveKit dev server. A host goes live and fires a bet, and a signed-out visitor watches. Viewers sign in, stake, chat and react. The host removes a heckler, calls the result, and the winner gets an alert. |
| `src/app/stats/page.tsx` | Public live stats page (`/stats`) |
| `scripts/e2e-solana-parlay.mjs` | Browser end-to-end check of parlays: a co-owned ticket (6/4), a solo ticket, live leg results, the proposal and a 12/8 payout |

Shared schemas come from the backend as a git dependency pinned to a commit: `@vertigo/consumer-contracts` → `github:SledgeUp/sledge-backend#<sha>&path:/packages/consumer-contracts`. Bump the commit when the backend contract changes. sledge-backend is public, so CI and Vercel install it without credentials.

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local   # NEXT_PUBLIC_API_URL, Supabase, Solana values
pnpm dev                     # http://localhost:3200 (use localhost, not 127.0.0.1, for Sign in with Solana)
pnpm typecheck && pnpm build
node scripts/check-consumer-isolation.mjs
```

## Layout

- **Landing page.** Try Explore sample pools, shared ticket splits and The Sunday Club group preview. Preview actions stay in the browser session.
- **Explore.** The photo carousel shows current stake splits and direct Yes/No picks. **In play** comes before **Most played** and the open pool grid. Search, filter or use this browser’s **Saved** list.
- **Groups.** **Discover** lists public groups and **My groups** lists memberships. Inside a group, the sidebar opens chat, matchdays, standings, competitions, pools, parlays, proposals, shared slips, rooms, Watch together and settings. Use **All groups** at the top to return to the directory. Owners and hosts see role-specific management actions.
- **Pool and parlay detail.** Both use the same responsive dialog layout. Review a pool’s stake split and rules or a parlay’s legs, ticket price, pick progress and co-owner shares before signing.
- **My predictions and Activity.** Filter and expand pool or parlay receipts to see transactions. Activity separates requests that need a response from other updates.
- **Account.** Open the profile icon for wallet balances, transactions, funding wallets, sign-in and security, notifications, play controls, data preferences and support. Use the Settings section menu on mobile.
- **Mobile.** The main destinations sit in a bottom bar. In a group, use the channel menu to open the sidebar and the members control to open the roster. The light and dark themes are available from the header.

See the [app tour](https://sledgeup.mintlify.site/guide/app-tour) for the user-facing navigation and current screenshots.

## Care and privacy

The Account screen includes onboarding preferences, private support, personal data export, and deletion-request review. Group hosts can review explicitly shared reports and audited moderation actions. Predictions retain confirmed own receipts after membership removal, and the UI distinguishes result determination from payment. Operator access and pilot analytics are configured in the backend only. See [the B4 implementation and release checklist](https://github.com/SledgeUp/sledge-backend/blob/main/docs/consumer/engineer-b/B4_IMPLEMENTATION.md).

Guest layout and keyboard smoke: start the local frontend, then run `node scripts/smoke-b4-ui.mjs` (requires a compatible Playwright Chromium installation). Set `B4_UI_ORIGIN` or `B4_CHROMIUM_PATH` when using a different local port or browser. Verified at 320, 375 and 1280 pixels on 4 December 2026.

## Sledge repositories

| Repository | Role |
| --- | --- |
| [Frontend](https://github.com/SledgeUp/sledge-frontend) | Groups, match rooms, pools, parlays and watch-alongs |
| [Backend](https://github.com/SledgeUp/sledge-backend) | API, receipt verification, sponsored fees, resolution and settlement jobs |
| [Solana program](https://github.com/SledgeUp/sledge-svm) | On-chain vaults, stakes, funding, scoring and payouts |

### Account workspace QA

The Account UI has an isolated Playwright smoke test in `scripts/smoke-account.mjs`.
Build a local fixture-only frontend with the following environment (no real auth credentials are involved):

```sh
export NEXT_PUBLIC_API_URL=https://sledge-api.vercel.app
export NEXT_PUBLIC_SUPABASE_URL=https://sledge-auth-fixture.test
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test_fixture
export NEXT_PUBLIC_SLEDGE_PROGRAM_ID=6r2eQFQed2DD9PzfgQ3cf5SUkQC5JS4tsfgLw1xkaQR3
export NEXT_PUBLIC_SLEDGE_MINT=CLtCRJ2tAqnGaVZ1hoFbVVrHKZ77nNkp4RvMypvnwm2F
pnpm build
pnpm exec next start --hostname 127.0.0.1 --port 3287
# In another terminal (install Playwright Chromium or set ACCOUNT_CHROMIUM_PATH):
node scripts/smoke-account.mjs
```

The smoke intercepts all browser API/Auth calls, covers desktop and mobile, and checks the migration-pending fallback. Do not deploy the fixture environment. The production backend's additive Account migration and actual Google provider configuration must be applied separately by the operator; see the backend repository's `docs/ACCOUNT_ROLLOUT.md`.

### Collaborative parlay QA

In a group, open **Shared slips**. Create a slip, choose a published parlay with room for co-owners, and add an existing group member. Both accounts can add picks and approve the same review with their verified Solana wallets. The creator funds first. Once the other shares are funded, the workspace shows the ticket and settlement results.

The two-browser fixture test uses the Account QA environment above, plus `NEXT_PUBLIC_SOLANA_CLUSTER=localnet` and `NEXT_PUBLIC_SOLANA_RPC_URL=https://sledge-rpc-fixture.test`. Build the frontend and start it locally on port 3290, then run `node scripts/smoke-shared-parlays.mjs`. The test uses throwaway wallet keys and intercepts all wallet RPC calls. Set `SHARED_PARLAY_CHROMIUM_PATH` if needed.

The hosted workspace becomes writable after the backend's additive `markets_0004_shared_parlay_workspace` migration is applied.

### Transaction recovery and operations QA

The frontend uses the agreed v1 [operations API contract](https://github.com/SledgeUp/sledge-backend/blob/258d29e8c0cfe6160dfba48241e255a100a0e1fd/docs/OPERATIONS_API.md) from backend PR #10. The dependency is pinned so the UI and fixtures evolve together.

- Activity restores waiting operations from the server and reconciles by operation ID. The same prepared transaction can reopen in its original wallet; only a server-confirmed failed or expired operation may be prepared again.
- Shared Slips shows the funding lock, pending payments and each co-owner's settlement records. My Predictions shows the viewer's own payouts and refunds.
- Group owners and hosts have a Host dashboard; backend-authorized operators have keeper health, settlement and entry-pause controls in Account.

Run the existing local two-browser test again with the operations fixtures enabled (Node 24 with TypeScript stripping and extensionless module resolution via tsx):

```sh
SMOKE_OPERATIONS=1 pnpm dlx tsx@4.20.6 scripts/smoke-shared-parlays.mjs
```

The test verifies all transaction states, interrupted wallet recovery, reload recovery, both ticket shares, settlement receipts, host access/filtering, and operator retry and pause/resume. It uses no production account or chain transactions. Keep the same local fixture environment described above. Operations v1 is live on the hosted Solana devnet deployment. Older transaction and receipt flows remain available on environments without the Operations API. No fixture data is served to production. The keeper also reconciles eligible historical claims. Activity shows them already read, with their original claim time. Blink stakes and stream quick-bet creation remain deliberately untracked.

### Invitations and Matchday Hub

In a group, open **Matchdays**. Hosts can schedule an event in a new or existing room, link an available score source, attach published group parlays, and create predictions in the room. **Invite friends** links to the matchday, and **Invite to this pool** opens a specific prediction after the friend joins. Invitations use the existing expiry and use limits.

Friends can follow scores, chat, open pools and shared tickets, and revisit results. A confirmed prediction is private by default. The person who made it can share the side with the group. The matchday standings count accuracy on those shared calls once the results are final.

Run the two-browser smoke test using the local auth and Solana fixture configuration above. Start the built app on port 3301, set `MATCHDAY_CHROMIUM_PATH` if needed, and run `node scripts/smoke-matchday.mjs`. For another port, set `MATCHDAY_UI_ORIGIN`. Results cover Chrome desktop and mobile layouts with simulated auth and wallet transactions.

Deploy the backend feature branch and apply migration `social_0002_matchdays` before releasing scheduled matchdays. The backend rollout details are in `docs/MATCHDAYS_API.md` on that branch.

### Actionable Activity QA

Use the local auth and Solana fixture configuration above. Start the production build on port 3304 and run `node scripts/smoke-activity.mjs`. You can override the port with `ACTIVITY_UI_ORIGIN` and select a Chromium binary with `ACTIVITY_CHROMIUM_PATH`.

The test covers in-app invites by username, acceptance and navigation, review and funding links, finalized results, payout transaction links, unread state, and recovery from a refresh error on desktop and mobile. The backend rollout requires `social_0003_actionable_activity`. Payout updates appear once the operations settlement ledger is running. The signed hosted rehearsal is part of combined release QA.

### Run it back

In a group’s **Pools** tab, open a finished pool and select **Run it back**. Hosts can edit the copied rules and stake limits, then choose a new close time or official fixture. Publishing opens the new pool in the same group. If the original pool belonged to a room that still exists, that room is preselected.

In **Parlays**, open a published parlay and select **Reuse parlay format**. The new draft keeps the winning rule, entry price, number of legs and owner limit. Give it a new name, add fresh legs and choose a close time. Friends can use the published parlay in Shared Slips as usual.

Use the local auth and Solana fixture configuration above. Start the build on port 3312 and run `node scripts/smoke-run-it-back.mjs`. Set `RUN_IT_BACK_UI_ORIGIN` for another port or `RUN_IT_BACK_CHROMIUM_PATH` for an installed Chromium browser. The check covers publishing on desktop and mobile with a throwaway wallet and simulated confirmation, plus access for a regular group member. Include hosted confirmation in the combined QA run.

### Group season standings

Open **Season standings** from the group sidebar, Matchdays, or a matchday’s results. The board ranks opt-in picks with final Yes/No outcomes by accuracy, then by number of scored picks. A season is a calendar year in UTC based on the matchday’s start time. Hiding a pick in its matchday removes it from the board when it next refreshes.

Use the local fixture environment above. Start the build on port 3314 and run `node scripts/smoke-season-standings.mjs`. Set `STANDINGS_UI_ORIGIN` or `STANDINGS_CHROMIUM_PATH` to override the defaults. Deploy the backend standings endpoint before releasing this view. Hosted validation remains in the combined QA run.

### Community discovery and growth

The Groups directory now uses server-side search, category filtering, paging and public group previews. My groups uses an authenticated membership filter. Prediction details and receipts can export PNG share cards, with the viewer choosing whether to include their pick. My Predictions includes private pool and parlay accuracy statistics. Hosts can save a Matchday template and schedule up to eight upcoming occurrences.

Use the local fixture configuration above, start the build on port 3316, and run `node scripts/smoke-community-growth.mjs`. Override the origin with `COMMUNITY_UI_ORIGIN` and the browser binary with `COMMUNITY_CHROMIUM_PATH`. Set `COMMUNITY_SHOTS` to capture screenshots. Release the backend and additive `social_0005_matchday_templates` migration before releasing this frontend. Hosted QA remains deferred.

### Matchday participation QA

Members can RSVP, see attendance, download a calendar event and opt into in-app reminders for a matchday or pool deadline. Calendar exports reflect the latest saved schedule when downloaded. Activity links directly to the matchday or the pool.

Use the local fixture configuration above, start the build on port 3319, and run `node scripts/smoke-matchday-participation.mjs`. Set `RSVP_UI_ORIGIN` or `RSVP_CHROMIUM_PATH` to override defaults. The backend rollout requires migration `social_0006_matchday_participation`. Hosted QA remains deferred.

### Matchday recaps, competitions and parlay proposals

Open **Results & rankings** in a Matchday to see the recap or save its image. Hosts can run the Matchday back and review each market before publishing it. **Competitions** tracks selected Matchdays on one leaderboard, and recurring templates can schedule several rounds into it. In **Parlay proposals**, members suggest existing pools and a host turns the selected legs into a contest for Shared Slips. **Account → Operator tools** shows aggregate pilot journeys.

Run the extended `scripts/smoke-run-it-back.mjs` check using the local fixture configuration above. It covers desktop and mobile, recap export, wallet-signed rematches, retrying the association after reload, recurring rounds, and publishing a proposal into Shared Slips. Hosted QA is deferred.

## Pulse, Clubhouse and shared tickets

The landing preview runs locally in React. Its fictional pools, picks and three starter bookmarks are separate from Explore. No wallet, browser storage or backend data is used for example predictions. The Premier League example shows how a shared parlay combines picks and a shared ticket divides the cost and any payout between two to five owners. The bar and range input both change the allocation. Win, loss, refund and missed cutoff illustrate distinct outcomes.

The landing page also includes The Sunday Club, an interactive group preview. Create an example group, RSVP to a sample fixture, post in chat, publish a custom pool, make a pick or join a simulated watch-along. All preview state resets on reload and stays separate from live groups and transactions.

Explore opens with a photographic carousel of public pools, then shows In play and Most played before the full market grid. The carousel uses current stake shares, and Most played ranks open pools by the combined Yes and No participant counts. The card photographs illustrate categories and do not provide result evidence. See [photo sources](public/pulse/credits.txt).

In a group, Clubhouse puts recent room picks and a shortcut to Shared slips beside the conversation. On mobile, use the room tabs and group navigation. Open a published parlay in Shared slips to choose picks, review contributions, approve and fund with each owner's verified wallet.

For local QA, use the fixture build and localnet values described above. Set UI_ORIGIN to your loopback URL and BROWSER to a Chromium executable if needed. Run `node scripts/smoke-photo-finish.mjs`. Set SHOTS to an existing directory to capture screenshots. This sweep covers the landing example, Explore, predictions, discovery, stats, status, legal pages and pool fallback at 320, 390, 768 and 1440 pixels in both themes. The Explore case includes a stale open status, a cutoff on focus, and closed results. The signed-in browser scripts also accept SLEDGE_QA_THEME set to light or dark to repeat the same journey in each theme.

Before release, confirm a real two-wallet split including dismissal, approval refresh, different wallets paying, an incomplete entry, a confirmed payout and a refund. Check the live status feed against the operator dashboard. Never use fixture data as live settlement evidence.
