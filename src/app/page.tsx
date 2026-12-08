import type { Metadata } from "next";
import type { ExploreFeed, MarketPoolSummary, PublicStats } from "@vertigo/consumer-contracts";
import { API_URL } from "../lib/backend";
import { LandingForward } from "../features/landing-forward";
import { InterfaceIcon, SledgeMark } from "../features/interface-icon";
import { ThemeToggle } from "../features/theme-toggle";
import { TicketExample } from "../features/ticket-example";
import "./landing.css";

export const revalidate = 60;
export const metadata: Metadata = {
  title: "Sledge · Social prediction markets on Solana",
  description:
    "Make predictions with your group. Create a pool, share a parlay ticket and follow each payout on Solana devnet.",
};

async function read<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}/api/v1${path}`, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok: boolean; data?: T };
    return body.ok && body.data ? body.data : null;
  } catch {
    return null;
  }
}

const usdc = (minor: string, digits = 0) => {
  const v = Number(BigInt(minor)) / 1_000_000;
  return v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
};
const PROGRAM = "6r2eQFQed2DD9PzfgQ3cf5SUkQC5JS4tsfgLw1xkaQR3";

function MarketPreview({ pool }: { pool: MarketPoolSummary & { groupName?: string } }) {
  const yes = BigInt(pool.yesTotal);
  const no = BigInt(pool.noTotal);
  const total = yes + no;
  const pct = total > 0n ? Number((yes * 100n) / total) : 50;
  return (
    <a className="lp-market" href={`/app#pool=${pool.address}`}>
      <span className="lp-market-meta">{pool.groupName ?? "Public group"} / {pool.category}</span>
      <b className="lp-market-q">{pool.question}</b>
      {total > 0n ? <span className="lp-share"><span>Yes stake share</span><b>{pct}%</b><i aria-hidden="true"><i style={{width: pct + "%"}} /></i></span>
        : <span className="lp-market-meta">Open for the first stake</span>}
      <span className="lp-market-foot">{usdc(total.toString(), 2)} test USDC in the pool</span>
    </a>
  );
}

const features = [
  ["Your group", "Start a public group or invite friends into a private one. Talk in chat, organise rooms and make your own Yes/No pools."],
  ["A shared ticket", "Combine 2–10 questions. Play solo or split one ticket among up to five owners. Require every pick to be right or let the highest score win. Tied winners split the pot."],
  ["A rule everyone can read", "Set the source and deadline before anyone stakes. The creator proposes custom results. Supported football pools use match results or Premier League standings from football-data.org."],
  ["Build a parlay", "Write your own questions or copy open pools from your group. The parlay has its own pot. Its creator records the results for each question."],
  ["Time to object", "Review the proposal and its evidence. Participants can object within the pool’s window, and disputed pools go to an arbiter. Follow the decision and payout in the pool."],
  ["Your picks", "Save a pool for later, follow your positions and check what your tickets paid. Group chat keeps the conversation beside the results."],
  ["Match rooms", "When a match room is running, follow the play and make short predictions together. Explore also carries cricket scores."],
  ["Getting started", "Sign in with Phantom or Solflare. Eligible wallets can receive test USDC when they enter. Sledge pays the network fee."],
  ["Pool links", "Share a pool in chat or open it in a Solana Actions-compatible client. Friends can open the same question from a single link."],
];
const receipts = [
  "5dksbeNRceVwMHEeCpM5a7PTdno2bCiqH4JgRyLFwpKnjuz92mXxMv62TgoCaPcHdoYGjyxG9KpBTBztMJcptbrW",
  "3ndaAfkivuUg1jKWmDie7HTpDTt76bhbJrbCDu7vuNCwsWkJcrW1UEWDAHFpNX6q7WRfKrsxEbPv43DoD8v2qEWw",
];

export default async function Landing() {
  const [stats, explore] = await Promise.all([read<PublicStats>("/stats"), read<ExploreFeed>("/explore")]);
  const markets = (explore?.pools ?? [])
    .filter((p) => p.status === "open")
    .sort((a, b) => Number(BigInt(b.yesTotal) + BigInt(b.noTotal) - (BigInt(a.yesTotal) + BigInt(a.noTotal))))
    .slice(0, 3);
  const live = (explore?.live ?? []).filter((m) => m.status === "live").length;
  return (
    <div className="lp">
      <LandingForward />
      <header className="lp-nav">
        <a className="lp-brand" href="/" aria-label="Sledge home">
          <SledgeMark />
          <span>sledge</span>
        </a>
        <nav className="lp-links" aria-label="Sections">
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
          <a href="#open">Open source</a>
        </nav>
        <div className="lp-nav-actions">
          <ThemeToggle />
          <a className="lp-button lp-primary" href="/app">
            Open app
          </a>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-hero-copy">
            <h1>Call it with<br/>your friends.</h1>
            <p className="lp-lede">Create prediction pools for your group chat. Back a side on your own, or put several picks on one ticket and split the winnings with friends.</p>
            <div className="lp-cta">
              <a className="lp-button lp-primary lp-big" href="/app#/explore">Explore pools</a>
              <a className="lp-button lp-ghost lp-big" href="#how">How it works</a>
            </div>
            <p className="lp-note">Play with test USDC on Solana devnet. Network fees are covered.</p>
          </div>
          <div className="lp-photo" aria-hidden="true" />
        </section>
        <section className="lp-section lp-board" aria-labelledby="pools-heading">
          <header><h2 id="pools-heading">Open pools</h2><a href="/app#/explore">See all pools</a></header>
          {markets.length ? <div className="lp-markets">{markets.map(p => <MarketPreview key={p.id} pool={p} />)}</div> :
            <p>{explore ? "There are no public pools open for entries right now." : "The live pool list is temporarily unavailable."} <a href="/app#/explore">Open Explore</a></p>}
          {live > 0 && <a href="/app#/explore">{live} live match {live === 1 ? "room" : "rooms"}</a>}
        </section>
        {stats && (
          <section className="lp-stats" aria-label="Live on Solana devnet">
            <div>
              <b>{stats.pools.toLocaleString("en-US")}</b>
              <span>pools created</span>
            </div>
            <div>
              <b>{stats.groups.toLocaleString("en-US")}</b>
              <span>groups</span>
            </div>
            <div>
              <b>{usdc(stats.volume)}</b>
              <span>test USDC staked</span>
            </div>
            <div>
              <b>{usdc(stats.paidOut)}</b>
              <span>test USDC paid out</span>
            </div>
            <a href="/stats">Live stats →</a>
          </section>
        )}

        <section className="lp-section" id="how">
          <div className="lp-story">
            <div>
              <h2>One ticket.<br/>Two owners.</h2>
              <p>Pick the results together. Each friend pays their share before entries close. If your ticket wins, each wallet gets its share automatically.</p>
              <p className="lp-proof">See both payouts from a shared ticket on devnet. Each owner received 5 test USDC.</p>
              {receipts.map((signature, index) => <a key={signature} href={`https://explorer.solana.com/tx/${signature}?cluster=devnet`} target="_blank" rel="noopener noreferrer">{index ? "Friend’s receipt" : "Host’s receipt"} ↗</a>)}
            </div>
            <TicketExample />
          </div>
          <h2>How pools work</h2>
          <ol className="lp-steps">
            <li><h3>Ask a question</h3><p>Choose who can join, when entries close and what will decide the result.</p></li>
            <li><h3>Back a side</h3><p>Yes and No stakes go into one pot. The return moves as people join. See the estimate before you sign.</p></li>
            <li><h3>Follow the result</h3><p>After the objection window, winners share the losing side in proportion to their stake, after any fee. Void or one-sided pools refund stakes.</p></li>
          </ol>
        </section>
        <section className="lp-section" id="features">
          <h2>Inside Sledge</h2>
          <div className="lp-features">{features.map(([title, copy]) => <article key={title}><h3>{title}</h3><p>{copy}</p></article>)}</div>
        </section>

        <section className="lp-section lp-open" id="open">
          <div>
            <h2>Built in the open</h2>
            <p>
              Inspect stakes, result proposals and payouts on Solana. For supported football pools, the proposal also records a fingerprint of the evidence.
            </p>
          </div>
          <ul>
            <li>
              <a href={`https://explorer.solana.com/address/${PROGRAM}?cluster=devnet`} target="_blank" rel="noopener noreferrer">
                Sledge program on Solana Explorer ↗
              </a>
            </li>
            <li>
              <a href="https://github.com/SledgeUp/sledge-svm" target="_blank" rel="noopener noreferrer">
                Solana program source ↗
              </a>
            </li>
            <li>
              <a href="https://github.com/SledgeUp/sledge-backend" target="_blank" rel="noopener noreferrer">
                API and settlement source ↗
              </a>
            </li>
            <li>
              <a href="https://github.com/SledgeUp/sledge-frontend" target="_blank" rel="noopener noreferrer">
                App source ↗
              </a>
            </li>
          </ul>
        </section>

        <section className="lp-final">
          <h2>What’s your group calling next?</h2>

          <a className="lp-button lp-primary lp-big" href="/app">
            Open app
            <InterfaceIcon name="chevron" />
          </a>
        </section>
      </main>

      <footer className="lp-footer">
        <span>Sledge runs on Solana devnet with test USDC. No real money is involved.</span>
        <nav aria-label="Footer">
          <a href="/stats">Stats</a>
          <a href="https://github.com/SledgeUp" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <a href="/app">Open app</a>
        </nav>
      </footer>
    </div>
  );
}
