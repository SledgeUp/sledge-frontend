# Sledge frontend

The Sledge web app (Next.js 16): sign-in (Google, Sign in with Solana, Ethereum wallets), groups, rooms, teams and invites, Solana pools (create, stake, resolve, share as Blinks) and on-chain parlays (2–10 legs, solo or co-owned tickets, live leg results, automatic payout), plus B's practice competitions. **It talks only to [sledge-backend](https://github.com/SledgeUp/sledge-backend)** over HTTPS, sending the Supabase access token as a Bearer header; wallets sign transactions in the browser, and the backend's relayer pays the fees.

| Path | What it is |
| --- | --- |
| `src/features/` | Screens: `consumer-app.tsx` (state and views), `shell.tsx` (Discord-style rail, channel list, members panel, hash routes), `chat.tsx` (group chat channels with Sledge cards), `practice*.tsx` and `parlay.tsx` (B), `sledge.tsx` (Solana pools), `sledge-live.tsx` (public Explore feed and live match rooms), `sledge-stream.tsx` (group live streams: host studio with quick bets, viewer with chat, reactions, win alerts and leaderboard), `sledge-parlays.tsx` (on-chain parlays; it recomputes each parlay's leg fingerprint against the one stored on Solana). B's practice slips are hidden when Solana is configured |
| `src/lib/api.ts` | Points the shared `request()` client at `NEXT_PUBLIC_API_URL` with the user's token |
| `src/lib/solana-wallet.ts` | Wallet Standard wallets (Phantom, Solflare, ...), plus a localnet-only burner for development |
| `src/app/pool/[address]`, `src/app/api/og/pool/[address]`, `src/app/actions.json` | Public share page, live card image, and the Blink mapping to the backend's Actions |
| `scripts/e2e-chat.mjs` | Browser end-to-end check of group chat: two people talk in #general, a new pool posts a card that the friend backs from the chat, the host deletes a message, and a room gets its own channel |
| `scripts/e2e-solana-pool.mjs` | Browser end-to-end check (two people, a group, a pool, stakes, result, payout) |
| `scripts/e2e-live.mjs`, `scripts/e2e-explore.mjs` | Browser end-to-end checks. Live rooms: a signed-out visitor watches a replay, signs in from Back YES and stakes, and the keeper settles the pool with no human. Explore: a signed-out visitor finds a public group's pool and parlay and joins by staking. |
| `scripts/e2e-stream.mjs` | Browser end-to-end check of live streams, with Chrome's fake camera and the LiveKit dev server. A host goes live and fires a bet, and a signed-out visitor watches. Viewers sign in, stake, chat and react. The host removes a heckler, calls the result, and the winner gets an alert. |
| `src/app/stats/page.tsx` | Public live stats page (`/stats`) |
| `scripts/e2e-solana-parlay.mjs` | Browser end-to-end check of parlays: a co-owned ticket (6/4), a solo ticket, live leg results, the proposal and a 12/8 payout |

Shared schemas come from the backend as a git dependency pinned to a commit: `@vertigo/consumer-contracts` → `github:SledgeUp/sledge-backend#<sha>&path:/packages/consumer-contracts`. Bump the commit when the backend contract changes. CI reads that private dependency with `BACKEND_DEPLOY_KEY`, the private half of a read-only deploy key on sledge-backend. `BACKEND_READ_TOKEN`, a fine-grained read token, also works.

```sh
gh auth setup-git            # lets git (and pnpm) read the private sledge-backend repo
pnpm install --frozen-lockfile
cp .env.example .env.local   # NEXT_PUBLIC_API_URL, Supabase, Solana values
pnpm dev                     # http://localhost:3200 (use localhost, not 127.0.0.1, for Sign in with Solana)
pnpm typecheck && pnpm build
node scripts/check-consumer-isolation.mjs
```

## Layout

The app looks like Discord with Polymarket-style markets:
- **Rail (far left).** Home, then your groups as round icons. A red dot means someone is live; a white pip means new messages. Then "+" (create group) and 🧭 (discover public groups).
- **Channel list.** For a group: `# general`, `# pools`, `# parlays`, one channel per room, and a stage channel for live streams. The group menu (name ▾) has Invite people, Group settings, Edit group and Create room. At home, the list holds Explore, Discover groups, My predictions, Activity and Account. Your profile and wallet sit at the bottom, with a live bar while you are streaming.
- **Main pane.** Chat channels (Sledge posts new pools, parlays, go-live and results as cards; Yes/No on a card opens the stake sheet with that side picked), market grids, or a live stream or match room. Streams and match rooms open here, not in a pop-up. The host's studio keeps streaming while they browse other channels.
- **Members panel (right).** Owner, hosts and members. Owners and hosts manage roles from it.
- **Markets.** Each card shows the chance of YES (the pool split), volume, and Yes/No buttons with the current payout multiplier. Pools are pari-mutuel, so there are no cents.
- **Links.** Navigation lives in the hash (`#/g/<group>/<channel>`, `#/match/<id>`, `#/stream/<id>`), so reloads and shared links land in the same place. Older share links (`#pool=`, `#slip=`, `#stream=`, `#invite=`) still work.
- **Mobile.** The rail and channel list slide in from ☰; the members panel opens from 👥.

## B4 — care and privacy

The Account screen includes onboarding preferences, private support, personal data export, and deletion-request review. Group hosts can review explicitly shared reports and audited moderation actions. Predictions retain confirmed own receipts after membership removal, and the UI distinguishes result determination from payment. Operator access and pilot analytics are configured in the backend only. See [the B4 implementation and release checklist](https://github.com/SledgeUp/sledge-backend/blob/main/docs/consumer/engineer-b/B4_IMPLEMENTATION.md).

Guest layout and keyboard smoke: start the local frontend, then run `node scripts/smoke-b4-ui.mjs` (requires a compatible Playwright Chromium installation). Set `B4_UI_ORIGIN` or `B4_CHROMIUM_PATH` when using a different local port or browser. Verified at 320, 375 and 1280 pixels on 4 December 2026. Authenticated two-user devnet and hosted migration checks remain joint release gates.

## Sledge repositories

| Repository | Role |
| --- | --- |
| **sledge-frontend** (this) | Web app |
| [sledge-backend](https://github.com/SledgeUp/sledge-backend) | API, ledger, economics, chain adapters |
| [sledge-svm](https://github.com/SledgeUp/sledge-svm) | Solana program |
| [sledge-evm](https://github.com/SledgeUp/sledge-evm) | EVM contracts (Engineer B) |
