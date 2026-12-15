import type { Metadata } from "next";
import type { ExploreFeed, ExplorePool } from "@vertigo/consumer-contracts";
import { API_URL, type ScopedPublicStats } from "../lib/backend";
import { CricketJump } from "../features/cricket-jump";
import { rallyTagline } from "../lib/rally";
import { LandingForward } from "../features/landing-forward";
import { InterfaceIcon } from "../features/interface-icon";
import { SledgeLogo } from "../features/rally-logo";
import { ThemeToggle } from "../features/theme-toggle";
import { TicketExample } from "../features/ticket-example";
import { DOCS_URL } from "../lib/docs-url";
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

const usdc = (minor: string | bigint, digits = 0) => {
  const v = Number(BigInt(minor)) / 1_000_000;
  return v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
};
const closesIn = (closeAt: string, now: number) => {
  const mins = Math.max(0, Math.round((Date.parse(closeAt) - now) / 60_000));
  if (mins < 60) return `${mins}m`;
  if (mins < 48 * 60) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
};
const PROGRAM = "6r2eQFQed2DD9PzfgQ3cf5SUkQC5JS4tsfgLw1xkaQR3";
const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;

/** A full-bleed hairline with a cross where it meets the frame. */
function Rule() {
  return <div className="lp-rule" aria-hidden="true"><i /><i /></div>;
}

/** Headline in two tones: the second part starts grey and inks in as it scrolls into view. */
function Headline({ lead, rest, id }: { lead: string; rest?: string; id?: string }) {
  return <h2 id={id} className="lp-head">{lead}{rest && <> <span className="lp-dim">{rest}</span></>}</h2>;
}

function PoolRow({ pool, now }: { pool: ExplorePool; now: number }) {
  const yes = BigInt(pool.yesTotal);
  const no = BigInt(pool.noTotal);
  const total = yes + no;
  const pct = total > 0n ? Number((yes * 100n) / total) : null;
  return (
    <tr>
      <th scope="row">
        <a href={`/app#pool=${pool.address}`}>{pool.question}</a>
        <small>{pool.groupName} · {pool.category}</small>
      </th>
      <td className="lp-num">{pct === null ? <span className="lp-muted">no stakes</span> : `${pct}%`}</td>
      <td className="lp-split-cell" aria-label={pct === null ? "No stakes yet" : `Yes ${pct}%, No ${100 - pct}%`}>
        <span className={"lp-split" + (pct === null ? " empty" : "")}><i style={{ width: `${pct ?? 0}%` }} /></span>
      </td>
      <td className="lp-num">{usdc(total, 2)}</td>
      <td className="lp-num lp-muted">{pool.yesPeople + pool.noPeople}</td>
      <td className="lp-num lp-muted">{closesIn(pool.closeAt, now)}</td>
    </tr>
  );
}

const steps = [
  ["Ask a question", "Choose who can join, when entries close and what will decide the result.", "closes Sat 14:00 UTC"],
  ["Back a side", "Yes and No stakes go into one pot. The return moves as people join. See the estimate before you sign.", "Yes 62% · est. 1.6x"],
  ["Follow the result", "After the objection window, winners share the losing side in proportion to their stake, after any fee. Void or one-sided pools refund stakes.", "paid 15.00 test USDC"],
];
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
const sources = [
  [`https://explorer.solana.com/address/${PROGRAM}?cluster=devnet`, "Sledge program on Solana Explorer", short(PROGRAM)],
  ["https://github.com/SledgeUp/sledge-svm", "Solana program source", "sledge-svm"],
  ["https://github.com/SledgeUp/sledge-backend", "API and settlement source", "sledge-backend"],
  ["https://github.com/SledgeUp/sledge-frontend", "App source", "sledge-frontend"],
];

export default async function Landing() {
  const [stats, explore] = await Promise.all([read<ScopedPublicStats>("/stats"), read<ExploreFeed>("/explore")]);
  // Revalidated every 60 s, so "closes in" is at most a minute stale.
  const now = Date.now();
  const open = (explore?.pools ?? []).filter((p) => p.status === "open" && Date.parse(p.closeAt) > now);
  const markets = [...open]
    .sort((a, b) => Number(BigInt(b.yesTotal) + BigInt(b.noTotal) - (BigInt(a.yesTotal) + BigInt(a.noTotal))))
    .slice(0, 6);
  const live = (explore?.live ?? []).filter((m) => m.status === "live").length;
  return (
    <div className="lp">
      <LandingForward />
      <header className="lp-nav">
        <div className="lp-frame lp-nav-inner">
          <a className="lp-brand" href="/" aria-label="Sledge home">
  <SledgeLogo />
          </a>
          <nav className="lp-links" aria-label="Sections">
            <a href="#pools">Open pools</a>
            <a href="#tickets">Shared tickets</a>
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
            <a href="#open">Open source</a>
          </nav>
          <div className="lp-nav-actions">
            <a className="lp-docs" href={DOCS_URL} target="_blank" rel="noopener noreferrer">Docs</a>
            <ThemeToggle />
            <a className="lp-button lp-primary" href="/app">Open app</a>
          </div>
        </div>
      </header>

      <main className="lp-frame lp-rails">
        <section className="lp-hero" aria-labelledby="hero-heading">
          <div className="lp-rally-turn" aria-hidden="true" />
          <div className="lp-hero-copy">
            <a className="lp-badge" href="/stats">
              <span className="lp-pulse" aria-hidden="true" />
              <span><b>Live on Solana devnet</b>{stats?.scope === "standard-pools-and-parlays" && <small>{stats.pools.toLocaleString("en-US")} standard pools · {usdc(stats.volume)} test USDC staked</small>}</span>
            </a>
            <h1 className="lp-head" id="hero-heading">{rallyTagline}</h1>
            <p className="lp-lede">Create prediction pools for your group chat. Back a side on your own, or put several picks on one ticket and split the winnings with friends.</p>
            <div className="lp-cta">
              <a className="lp-button lp-primary lp-big" href="/app#/explore">Explore pools</a>
              <a className="lp-button lp-ghost lp-big" href="#how"><span className="lp-play" aria-hidden="true" />How it works</a>
            </div>
            <p className="lp-note">Play with test USDC. Network fees are covered.</p>
          </div>
        </section>

        <section className="lp-board" id="pools" aria-labelledby="pools-heading">
          <header>
            <div>
              <h2 id="pools-heading">Open pools by stake</h2>
              <p>{open.length} open{live > 0 && <> · {live} live match {live === 1 ? "room" : "rooms"}</>} · Yes chance, pot and close time · pick a question to back a side</p>
            </div>
            <a className="lp-button lp-ghost" href="/app#/explore">All pools</a>
          </header>
          {markets.length ? (
            <div className="lp-table-wrap">
              <table className="lp-table">
                <thead>
                  <tr><th scope="col">Question</th><th scope="col" className="lp-num">Yes chance</th><th scope="col">Stake split</th><th scope="col" className="lp-num">Pot (test USDC)</th><th scope="col" className="lp-num">Stakers</th><th scope="col" className="lp-num">Closes in</th></tr>
                </thead>
                <tbody>{markets.map((p) => <PoolRow key={p.id} pool={p} now={now} />)}</tbody>
              </table>
            </div>
          ) : (
            <p className="lp-empty">{explore ? "There are no public pools open for entries right now." : "The live pool list is temporarily unavailable."} <a href="/app#/explore">Open Explore</a></p>
          )}
          <p className="lp-fine">Yes chance is the Yes side’s share of the pot. Winners split the losing side in proportion to their stake.</p>
        </section>

        {stats?.scope === "standard-pools-and-parlays" && (
          <section className="lp-stats" aria-label="Live on Solana devnet">
            <div><b>{stats.pools.toLocaleString("en-US")}</b><span>standard pools created</span></div>
            <div><b>{stats.groups.toLocaleString("en-US")}</b><span>groups</span></div>
            <div><b>{usdc(stats.volume)}</b><span>test USDC staked</span></div>
            <div><b>{usdc(stats.paidOut)}</b><span>test USDC paid out</span></div>
            <a href="/stats">Live stats <InterfaceIcon name="chevron" /></a>
          </section>
        )}

        <Rule />
        <section className="lp-section lp-split-story" id="tickets" aria-labelledby="tickets-heading">
          <div>
            <p className="lp-eyebrow">Shared tickets</p>
            <Headline id="tickets-heading" lead="One ticket." rest="Two owners." />
            <p className="lp-copy">Pick the results together. Each friend pays their share before entries close. If your ticket wins, each wallet gets its share automatically.</p>
            <p className="lp-copy lp-small">See both payouts from a shared ticket on devnet. Each owner received 5 test USDC.</p>
            <div className="lp-chips">
              {receipts.map((signature, index) => (
                <a key={signature} className="lp-chip" href={`https://explorer.solana.com/tx/${signature}?cluster=devnet`} target="_blank" rel="noopener noreferrer">
                  {index ? "friend" : "host"} receipt {short(signature)} ↗
                </a>
              ))}
            </div>
          </div>
          <TicketExample />
        </section>

        <Rule />
        <section className="lp-section" id="how" aria-labelledby="how-heading">
          <div className="lp-center">
            <p className="lp-eyebrow">How pools work</p>
            <Headline id="how-heading" lead="Ask, back, settle." rest="Every step on Solana." />
          </div>
          <ol className="lp-steps">
            {steps.map(([title, copy, chip], i) => (
              <li key={title}>
                <span className="lp-index">{String(i + 1).padStart(2, "0")}</span>
                <div><h3>{title}</h3><p>{copy}</p></div>
                <code className="lp-chip">{chip}</code>
              </li>
            ))}
          </ol>
        </section>

        <Rule />
        <section className="lp-section" id="features" aria-labelledby="features-heading">
          <div className="lp-intro">
            <Headline id="features-heading" lead="Inside" rest="Sledge." />
            <p className="lp-copy">Groups, pools, shared tickets and match rooms in one place, with every stake and payout recorded on Solana devnet.</p>
          </div>
          <div className="lp-features">{features.map(([title, copy]) => <article key={title}><h3>{title}</h3><p>{copy}</p></article>)}</div>
        </section>

        <Rule />
        <section className="lp-section lp-open" id="open" aria-labelledby="open-heading">
          <div>
            <Headline id="open-heading" lead="Built in" rest="the open." />
            <p className="lp-copy">Inspect stakes, result proposals and payouts on Solana. For supported football pools, the proposal also records a fingerprint of the evidence.</p>
          </div>
          <ul>
            {sources.map(([href, label, tag]) => (
              <li key={href}><a href={href} target="_blank" rel="noopener noreferrer"><span>{label}</span><code>{tag} ↗</code></a></li>
            ))}
          </ul>
        </section>

        <Rule />
        <section className="lp-final" aria-labelledby="final-heading">
          <div>
            <Headline id="final-heading" lead="What’s your group" rest="calling next?" />
            <div className="lp-cta">
              <a className="lp-button lp-primary lp-big" href="/app">Open app <InterfaceIcon name="chevron" /></a>
              <a className="lp-button lp-ghost lp-big" href="/stats">See live stats</a>
            </div>
          </div>
          <CricketJump />
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-frame lp-footer-inner">
          <span>Sledge runs on Solana devnet with test USDC. No real money is involved.</span>
          <nav aria-label="Footer">
            <a href="/stats">Stats</a>
            <a href={DOCS_URL} target="_blank" rel="noopener noreferrer">Docs</a>
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
            <a href="https://github.com/SledgeUp" target="_blank" rel="noopener noreferrer">GitHub</a>
            <a href="/app">Open app</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
