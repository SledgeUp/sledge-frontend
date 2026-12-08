import type { Metadata } from "next";
import { publicStats } from "../../lib/backend";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Sledge · Live stats",
  description: "Wallets, groups, pools, parlays and payouts on Sledge, settled on Solana.",
};

const usdc = (minor: string) => {
  const v = BigInt(minor);
  const whole = v / 1_000_000n;
  return `${whole.toLocaleString("en-US")}.${((v % 1_000_000n) / 10_000n).toString().padStart(2, "0")}`;
};

export default async function StatsPage() {
  const s = await publicStats();
  return (
    <main className="pool-landing stats-page">
      <div className="pool-landing-card">
        <span className="eyebrow">Sledge · Solana {s?.cluster ?? ""}</span>
        <h1>Live stats</h1>
        {!s ? (
          <p className="muted">Stats are unavailable right now.</p>
        ) : (
          <>
            <div className="stat-grid">
              <div><strong>{s.wallets}</strong><span>Verified wallets</span></div>
              <div><strong>{s.groups}</strong><span>Groups ({s.publicGroups} public)</span></div>
              <div><strong>{s.pools}</strong><span>Pools ({s.livePools} live micro-pools)</span></div>
              <div><strong>{s.parlays}</strong><span>Parlays</span></div>
              <div><strong>{s.stakes + s.tickets}</strong><span>Stakes and tickets</span></div>
              <div><strong>{usdc(s.volume)}</strong><span>Test USDC staked</span></div>
              <div><strong>{usdc(s.paidOut)}</strong><span>Test USDC paid out by the program</span></div>
              <div><strong>{s.liveMatches}</strong><span>Live match rooms</span></div>
            </div>
            <p className={"small " + (s.relayer.low ? "sheet-error" : "muted")}>
              Fee relayer {s.relayer.address.slice(0, 4)}…{s.relayer.address.slice(-4)}: {s.relayer.sol} SOL
              {s.relayer.low ? " · low, top it up" : ""}. Users never need SOL; the relayer pays network fees.
            </p>
            <p className="small muted">Updated {new Date(s.asOf).toUTCString()}. Devnet with test USDC only.</p>
          </>
        )}
        <a className="button primary" href="/app">
          Open Sledge
        </a>
      </div>
    </main>
  );
}
