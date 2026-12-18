import type { Metadata } from "next";
import type { ExploreFeed } from "@vertigo/consumer-contracts";
import { API_URL, type ScopedPublicStats } from "../lib/backend";
import { CricketJump } from "../features/cricket-jump";
import { PublicBoard } from "../features/public-board";
import { LandingForward } from "../features/landing-forward";
import { InterfaceIcon } from "../features/interface-icon";
import { SledgeLogo } from "../features/rally-logo";
import { rallyTagline } from "../lib/rally";
import { ThemeToggle } from "../features/theme-toggle";
import { TicketExample } from "../features/ticket-example";
import { DOCS_URL } from "../lib/docs-url";
import "./landing.css";


export const metadata: Metadata = {
  title: "Sledge · Social prediction markets on Solana",
  description:
    "Make predictions with your group. Create a pool, share a parlay ticket and follow each payout on Solana devnet.",
};

async function read<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}/api/v1${path}`, { cache:"no-store", signal: AbortSignal.timeout(3500) });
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
const PROGRAM = "6r2eQFQed2DD9PzfgQ3cf5SUkQC5JS4tsfgLw1xkaQR3";
const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;

/** A full-bleed hairline with a cross where it meets the frame. */
function Rule() {
  return <div className="lp-rule" aria-hidden="true"><i /><i /></div>;
}

/** Headline in two tones: the second part starts grey and inks in as it scrolls into view. */
function Headline({ as: Tag = "h2", lead, rest, id }: { as?: "h1" | "h2"; lead: string; rest?: string; id?: string }) {
  return <Tag id={id} className="lp-head">{lead}{rest && <> <span className="lp-dim">{rest}</span></>}</Tag>;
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
            <a href="#tickets">Shared parlays</a>
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
            <a href="/status">Status</a>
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
          <header className="thread-room-head">
            <div><strong>The Sunday Club</strong><span>India v Sri Lanka</span></div>
            <span className="thread-sample">Example room</span>
          </header>
          <div className="thread-conversation">
            <div className="starting-line">
              <h1 id="hero-heading">{rallyTagline}</h1>
              <p>Start with a question in the group chat. Make your picks, build a shared parlay and split the ticket with friends.</p>
              <div className="lp-cta">
                <a className="lp-button lp-primary lp-big" href="/app#/explore">Explore pools</a>
                <a className="lp-button lp-ghost lp-big" href="#tickets">Try the split</a>
              </div>
            </div>
            <ol className="thread-messages" aria-label="Example group conversation">
              <li><span className="thread-avatar" aria-hidden="true">M</span><div><b>Mira</b><p>India to win. Anyone in for a double?</p></div></li>
              <li><span className="thread-avatar" aria-hidden="true">Y</span><div><b>You</b><p>I’m in. Add 10 or more sixes. I’ll take 60%.</p></div></li>
            </ol>
          </div>
          <aside className="thread-hero-side" aria-label="Shared ticket from the example room">
            <div className="thread-sample-ticket">
              <h2>India v Sri Lanka double</h2>
              <ol><li>India to win <b>Yes</b></li><li>10 or more sixes <b>Yes</b></li></ol>
              <div className="duet-owners" data-pair="true">
                <div><span>You</span><strong>60%</strong></div>
                <div><span>Mira</span><strong>40%</strong></div>
              </div>
              <p>10 test USDC entry. Both picks must hit.</p>
              <a href="#tickets">Review the split</a>
            </div>
          </aside>
        </section>
        <PublicBoard initial={explore}/>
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
        <section className="lp-section thread-parlays" id="tickets" aria-labelledby="tickets-heading">
          <Headline id="tickets-heading" lead="Build a parlay together." />
          <div className="thread-definitions">
            <div><h3>Live shared parlay</h3><p>Start with a blank slip and have each friend bring a pick. Mira takes India to win, and you add 10 or more sixes. Together those picks form a parlay.</p></div>
            <div><h3>Shared ticket</h3><p>Decide who owns what before either of you pays. If you fund 60% of the ticket, you receive 60% of any payout.</p></div>
          </div>
          <TicketExample />
          <div className="thread-proof">
            <p>Both owners received 5 test USDC in this separate devnet example.</p>
            <div className="lp-chips">
              {receipts.map((signature, index) => (
                <a key={signature} className="lp-chip" href={`https://explorer.solana.com/tx/${signature}?cluster=devnet`} target="_blank" rel="noopener noreferrer">
                  {index ? "Friend" : "Host"} payout {short(signature)}
                </a>
              ))}
            </div>
          </div>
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
