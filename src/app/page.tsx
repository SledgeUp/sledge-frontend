import type { Metadata } from "next";
import type { ExploreFeed, MarketPoolSummary, PublicStats } from "@vertigo/consumer-contracts";
import { API_URL } from "../lib/backend";
import { LandingForward } from "../features/landing-forward";
import { InterfaceIcon, SledgeMark } from "../features/interface-icon";
import { ThemeToggle } from "../features/theme-toggle";
import "./landing.css";

export const revalidate = 60;
export const metadata: Metadata = {
  title: "Sledge · Social prediction markets on Solana",
  description:
    "Make the call with your group. Back YES or NO, build parlays together and play live match rooms, settled on Solana with no house and no gas.",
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
  const mult = (side: bigint) => (side > 0n ? `${(Number(total) / Number(side)).toFixed(1)}×` : "–");
  return (
    <a className="lp-market" href={`/app#pool=${pool.address}`}>
      <span className="lp-market-meta">
        {pool.category} · {pool.groupName ?? "Public group"}
      </span>
      <b className="lp-market-q">{pool.question}</b>
      <span className="lp-market-bar" aria-label={`${pct}% YES`}>
        <span style={{ width: `${pct}%` }} />
      </span>
      <span className="lp-market-sides">
        <span className="lp-yes">Yes {mult(yes)}</span>
        <span className="lp-chance">{pct}% chance</span>
        <span className="lp-no">No {mult(no)}</span>
      </span>
      <span className="lp-market-foot">
        {total === 0n ? "Be the first in" : `${usdc(total.toString())} test USDC in`} · {pool.yesPeople + pool.noPeople} people
      </span>
    </a>
  );
}

const steps = [
  { title: "Start a group", text: "Private for your friends or public for anyone, with chat, a room per match and a members list. The group chat you already have, with stakes." },
  { title: "Make the call", text: "Create a pool in seconds or pick a live market. Back YES or NO. Winners split the losing side, so there's no bookmaker on the other side." },
  { title: "Settle on Solana", text: "Results come from official data or your group, with a window to object. Payouts go straight to every winner's wallet." },
];
const features = [
  { icon: "picks", title: "Group pools", text: "Pari-mutuel YES/NO pools for any call. The odds move as friends join, and there's no house edge." },
  { icon: "groups", title: "Parlays with friends", text: "Stack 2–10 legs on one ticket and split it with up to five friends. Winnings split the same way." },
  { icon: "clock", title: "Live match rooms", text: "A fresh market every over or every ten minutes, opened and settled automatically while the match is on." },
  { icon: "search", title: "Official results", text: "Auto-resolve from football-data.org. Sledge proposes the result with an evidence hash on Solana, and anyone who staked can object." },
  { icon: "explore", title: "No gas, no setup", text: "Sign in with Phantom or Solflare. Sledge sponsors the network fees and tops up test USDC on your first stake." },
  { icon: "bookmark", title: "Share anywhere", text: "Every pool is a link that unfurls as a Solana Blink, so friends can back a side right from X or a group chat." },
] as const;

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
            Launch App
          </a>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-hero-copy">
            <span className="lp-eyebrow">
              <i aria-hidden="true" /> Social prediction markets on Solana
            </span>
            <h1>
              Talk is cheap.
              <br />
              Sledge with stakes.
            </h1>
            <p className="lp-lede">
              Make the call with your group. Back YES or NO on the match, build parlays together and play live rooms every over, with every pool settled on
              Solana. No house, and no SOL needed.
            </p>
            <div className="lp-cta">
              <a className="lp-button lp-primary lp-big" href="/app">
                Launch App
                <InterfaceIcon name="chevron" />
              </a>
              <a className="lp-button lp-ghost lp-big" href="#how">
                How it works
              </a>
            </div>
            <p className="lp-note">Free to try on Solana devnet with test USDC. Your first stake comes with 50.</p>
          </div>
          <div className="lp-hero-board" aria-label="Open markets">
            {live > 0 && (
              <a className="lp-live" href="/app">
                <i aria-hidden="true" /> {live} live match {live === 1 ? "room" : "rooms"} now
              </a>
            )}
            {markets.length ? (
              markets.map((p) => <MarketPreview key={p.id} pool={p} />)
            ) : (
              <div className="lp-market lp-market-empty">
                <b className="lp-market-q">Pools open as soon as your group makes a call.</b>
              </div>
            )}
          </div>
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
              <span>paid out by the program</span>
            </div>
            <a href="/stats">Live stats →</a>
          </section>
        )}

        <section className="lp-section" id="how">
          <h2>How it works</h2>
          <ol className="lp-steps">
            {steps.map((s, i) => (
              <li key={s.title}>
                <span className="lp-step-n">{i + 1}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="lp-section" id="features">
          <h2>Everything a match-day group chat needs</h2>
          <div className="lp-features">
            {features.map((f) => (
              <article key={f.title}>
                <span className="lp-feature-icon">
                  <InterfaceIcon name={f.icon} />
                </span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="lp-section lp-open" id="open">
          <div>
            <h2>Built in the open</h2>
            <p>
              The program and the app are open source. Every stake, proposal, objection and payout is a Solana transaction you can inspect, and results
              from official data carry an evidence hash on-chain.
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
                sledge-svm: the Solana program ↗
              </a>
            </li>
            <li>
              <a href="https://github.com/SledgeUp/sledge-backend" target="_blank" rel="noopener noreferrer">
                sledge-backend: API, keeper and resolver ↗
              </a>
            </li>
            <li>
              <a href="https://github.com/SledgeUp/sledge-frontend" target="_blank" rel="noopener noreferrer">
                sledge-frontend: this app ↗
              </a>
            </li>
          </ul>
        </section>

        <section className="lp-final">
          <h2>Your group chat already argues about the match.</h2>
          <p>Put a stake on it.</p>
          <a className="lp-button lp-primary lp-big" href="/app">
            Launch App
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
          <a href="/app">Launch App</a>
        </nav>
      </footer>
    </div>
  );
}
