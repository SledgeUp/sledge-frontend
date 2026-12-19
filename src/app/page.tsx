import type { Metadata } from "next";
import localFont from "next/font/local";
import { CrowdRipple } from "../features/crowd-ripple";
import { LandingForward } from "../features/landing-forward";
import { SledgeLogo } from "../features/rally-logo";
import { ThemeToggle } from "../features/theme-toggle";
import { Face, Faces } from "../features/example-pools";
import { GroupPreview } from "../features/group-preview";
import { Playground } from "../features/playground";
import { DOCS_URL } from "../lib/docs-url";
import "./landing.css";

const display = localFont({
  src: "./fonts/anton-latin-400-normal.woff2",
  variable: "--poster",
  display: "swap",
});
export const metadata: Metadata = {
  title: "Sledge · Predict with your people.",
  description:
    "Start a prediction pool, build a shared parlay and split one ticket with up to five owners on Solana devnet.",
};

export default function Landing() {
  return (
    <div className={display.variable + " pulse"}>
      <LandingForward />
      <header className="wrap flex">
        <a href="/" aria-label="Sledge home">
          <SledgeLogo />
        </a>
        <div className="flex">
          <ThemeToggle />
          <a
            href={DOCS_URL}
            className="docs"
            target="_blank"
            rel="noopener noreferrer"
          >
            Docs ↗
          </a>
          <a href="/app" className="btn primary">
            Launch app ↗
          </a>
        </div>
      </header>
      <main>
        <section className="orange">
          <CrowdRipple />
          <div className="pulse-hero wrap">
            <div className="clubhouse-intro">
              <Faces count={5} />
              <h1>
                Predict with
                <br />
                your people.
              </h1>
              <p>
                Make a call, build a parlay with friends and share a ticket on
                your terms.
              </p>
              <div className="flex actions">
                <a className="btn black" href="#pools">
                  Try Sledge →
                </a>
                <a className="link" href="#tickets">
                  Split a ticket
                </a>
              </div>
            </div>
            <article
              className="clubhouse-example"
              aria-label="Pool conversation"
            >
              <div className="clubhouse-fixture">
                <span>Premier League</span>
                <div className="clubhouse-crests">
                  <img
                    src="/featured/arsenal.png"
                    alt=""
                    width={29}
                    height={29}
                  />
                  <img
                    src="/featured/liverpool.png"
                    alt=""
                    width={29}
                    height={29}
                  />
                </div>
                <h2>Will Arsenal beat Liverpool?</h2>
              </div>
              <div className="clubhouse-banter">
                <div>
                  <Face index={1} />
                  <p>
                    <b>Mira</b>I’m taking Arsenal. Who’s in?
                  </p>
                </div>
                <div className="clubhouse-reply">
                  <Face index={2} />
                  <p>
                    <b>Jay</b>Save that message. I’ll need it at full time.
                  </p>
                </div>
              </div>
              <a
                className="clubhouse-split"
                href="#pools"
                aria-label="Try the featured pool"
              >
                <span>
                  Yes <b>64%</b>
                </span>
                <span>
                  No <b>36%</b>
                </span>
              </a>
            </article>
          </div>
        </section>
        <Playground />
        <GroupPreview />
        <section className="orange" aria-labelledby="before-you-play">
          <CrowdRipple />
          <div className="wrap rules">
            <h2 id="before-you-play">Before you play</h2>
            {[
              [
                "How does a pool work?",
                "Set a Yes or No question, an entry deadline and a source for the result. Share it privately or open it to a public group. Winners split the losing side in proportion to their stakes, after any fee. Void and one-sided pools refund stakes.",
              ],
              [
                "How do we play together?",
                "Create a group and invite friends. Suggest open pools as questions for a shared parlay, then review your picks and each person’s contribution. The parlay has its own pot. Each owner approves the ticket and pays their own share.",
              ],
              [
                "Does every pick have to win?",
                "Check the parlay rules. Some require every pick to hit. Others reward the highest score and split the pot between tied winners.",
              ],
              [
                "Who decides the result?",
                "The creator proposes the result for custom pools. Supported football pools use official match or table data. Check the evidence and object within the stated window if something looks wrong. Disputed results go to an arbiter.",
              ],
              [
                "Do I need funds?",
                "Sledge runs on Solana devnet. Eligible wallets can receive test USDC when entering. The tokens have no cash value and Sledge covers network fees.",
              ],
            ].map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="wrap flex between">
        <SledgeLogo />
        <nav className="flex">
          <a href="/stats">Stats</a>
          <a href="/status">Status</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href={DOCS_URL}>Docs ↗</a>
        </nav>
        <a className="btn primary" href="/app">
          Launch app ↗
        </a>
      </footer>
    </div>
  );
}
