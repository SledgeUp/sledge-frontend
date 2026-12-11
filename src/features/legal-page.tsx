import { SledgeMark } from "./interface-icon";
import "../app/legal.css";

/** Public contact for privacy and terms questions; also the support email on Google's consent screen. */
export const LEGAL_CONTACT = "manicode22@gmail.com";
export const LEGAL_UPDATED = "11 December 2026";

export function LegalPage({ current, title, children }: { current: "privacy" | "terms"; title: string; children: React.ReactNode }) {
  return (
    <div className="legal">
      <header className="legal-nav">
        <div>
          <a href="/" aria-label="Sledge home">
            <SledgeMark />
            <span>sledge</span>
          </a>
          <nav aria-label="Legal">
            <a href="/privacy" aria-current={current === "privacy" ? "page" : undefined}>Privacy</a>
            <a href="/terms" aria-current={current === "terms" ? "page" : undefined}>Terms</a>
            <a href="/app">Open app</a>
          </nav>
        </div>
      </header>
      <main>
        <h1>{title}</h1>
        <p className="legal-date">Last updated {LEGAL_UPDATED}</p>
        {children}
      </main>
      <footer className="legal-foot">
        <div>
          <span>Sledge runs on Solana devnet with test USDC. No real money is involved.</span>
          <nav aria-label="Footer">
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
            <a href="/">Home</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
