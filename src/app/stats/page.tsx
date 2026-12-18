import type { Metadata } from "next";
import { SledgeLogo } from "../../features/rally-logo";
import { ThemeToggle } from "../../features/theme-toggle";
import {isOpen} from "../../lib/open-pool";
import { PublicBoard } from "../../features/public-board";
import { publicExplore, publicStats } from "../../lib/backend";
import "./stats.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Sledge · Live stats",
  description: "Open pools and cumulative activity on Sledge’s Solana test network.",
};

const count = new Intl.NumberFormat("en-US");
const updated = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  timeZone: "UTC", timeZoneName: "short",
});

function usdc(minor: string) {
  const cents = (BigInt(minor) + 5_000n) / 10_000n;
  return `${count.format(cents / 100n)}.${String(cents % 100n).padStart(2, "0")}`;
}

export default async function StatsPage() {
  const [stats, explore] = await Promise.all([publicStats(), publicExplore()]);
  const now = Date.now();
  const openPublic = explore?.pools.filter(
    (pool) => isOpen(pool,now),
  ).length;
  const network = stats?.cluster ?? "devnet";
  const scoped = stats?.scope === "standard-pools-and-parlays";

  return (
    <div className="stats-view">
      <header className="stats-nav">
        <div className="stats-frame stats-nav-inner">
          <a className="stats-brand" href="/" aria-label="Sledge home"><SledgeLogo /></a>
          <div className="stats-nav-actions">
            <ThemeToggle />
            <a className="stats-button" href="/app">Open app</a>
          </div>
        </div>
      </header>
      <main className="stats-frame">
        <header className="stats-heading">
          <div>
            <h1>Live stats</h1>
            <p>See what’s open today and how much activity Sledge has recorded over time.</p>
          </div>
          <div className="stats-network">
            <span>Solana {network}</span>
            {stats && <time dateTime={stats.asOf}>Updated {updated.format(new Date(stats.asOf))}</time>}
          </div>
        </header>

        <dl className="stats-overview">
          <div>
            <dt>Standard pools</dt>
            <dd className="stats-number">{stats && scoped ? count.format(stats.pools) : "—"}</dd>
            <dd>All confirmed ordinary pools, including seeded markets and tests. Short-format and replay pools are excluded.</dd>
          </div>
          <div>
            <dt>Open in Explore</dt>
            <dd className="stats-number"><PublicBoard initial={explore} countOnly/></dd>
            <dd>{openPublic === undefined ? "The public feed is temporarily unavailable." : "Public pools accepting entries in the Explore feed."}</dd>
            <dd><a href="/app#/explore">Browse public pools</a> · <a href="/status">System status</a></dd>
          </div>
        </dl>

        {stats && scoped ? (
          <>
            <section className="stats-section" aria-labelledby="activity-heading">
              <h2 id="activity-heading">Activity over time</h2>
              <dl className="stats-ledger">
                <div><dt>Test USDC staked</dt><dd>{usdc(stats.volume)}</dd></div>
                <div><dt>Test USDC paid out on Solana</dt><dd>{usdc(stats.paidOut)}</dd></div>
                <div><dt>Pool stakes</dt><dd>{count.format(stats.stakes)}</dd></div>
                <div><dt>Parlay tickets</dt><dd>{count.format(stats.tickets)}</dd></div>
                <div><dt>Parlays created</dt><dd>{count.format(stats.parlays)}</dd></div>
                <div><dt>Short-format pools <small>Excluded from activity totals</small></dt><dd>{count.format(stats.livePools)}</dd></div>
                <div><dt>Groups <small>{count.format(stats.publicGroups)} public</small></dt><dd>{count.format(stats.groups)}</dd></div>
                <div><dt>Linked Solana wallets</dt><dd>{count.format(stats.wallets)}</dd></div>
                <div><dt>Match rooms created</dt><dd>{count.format(stats.liveMatches)}</dd></div>
              </dl>
            </section>
            <footer className="stats-footer">
              <p>All amounts use test USDC. Sledge sponsors network fees through its <a href={`https://explorer.solana.com/address/${stats.relayer.address}?cluster=${encodeURIComponent(network)}`}>fee relayer</a>.</p>
              <p className={stats.relayer.low ? "stats-low" : undefined}>Relayer balance · {count.format(stats.relayer.sol)} SOL{stats.relayer.low ? " · Low balance" : ""}</p>
            </footer>
          </>
        ) : <p className="stats-unavailable">The scoped cumulative stats are temporarily unavailable. <a href="/stats">Retry</a></p>}
      </main>
    </div>
  );
}
