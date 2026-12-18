"use client";
import type { ExploreFeed, ExplorePool } from "@vertigo/consumer-contracts";
import { useState, useEffect } from "react";
import { isOpen } from "../lib/open-pool";
import { useFeed } from "./use-feed";

const usdc = (minor: string | bigint, digits = 0) => {
  const v = Number(BigInt(minor)) / 1_000_000;
  return v.toLocaleString("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
};
const closesIn = (closeAt: string, now: number) => {
  const mins = Math.max(0, Math.round((Date.parse(closeAt) - now) / 60_000));
  if (mins < 60) return `${mins}m`;
  if (mins < 48 * 60) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
};
function PoolRow({ pool, now }: { pool: ExplorePool; now: number }) {
  const yes = BigInt(pool.yesTotal);
  const no = BigInt(pool.noTotal);
  const total = yes + no;
  const pct = total > 0n ? Number((yes * 100n) / total) : null;
  return (
    <tr>
      <th scope="row">
        <a href={`/app#pool=${pool.address}`}>{pool.question}</a>
        <small>
          {pool.groupName} · {pool.category}
        </small>
      </th>
      <td className="lp-num">
        {pct === null ? <span className="lp-muted">no stakes</span> : `${pct}%`}
      </td>
      <td
        className="lp-split-cell"
        aria-label={
          pct === null ? "No stakes yet" : `Yes ${pct}%, No ${100 - pct}%`
        }
      >
        <span className={"lp-split" + (pct === null ? " empty" : "")}>
          <i style={{ width: `${pct ?? 0}%` }} />
        </span>
      </td>
      <td className="lp-num">{usdc(total, 2)}</td>
      <td className="lp-num lp-muted">{pool.yesPeople + pool.noPeople}</td>
      <td className="lp-num lp-muted">{closesIn(pool.closeAt, now)}</td>
    </tr>
  );
}
export function PublicBoard({
  initial,
  countOnly = false,
}: {
  initial: ExploreFeed | null;
  countOnly?: boolean;
}) {
  const { feed: explore, error } = useFeed(initial);
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!now)
    return countOnly ? (
      <>…</>
    ) : (
      <div className="lp-board">Checking open pools…</div>
    );
  const open = (explore?.pools ?? []).filter((p) => isOpen(p, now));
  const markets = [...open]
    .sort((a, b) =>
      Number(
        BigInt(b.yesTotal) +
          BigInt(b.noTotal) -
          (BigInt(a.yesTotal) + BigInt(a.noTotal)),
      ),
    )
    .slice(0, 6);
  const live = (explore?.live ?? []).filter((m) => m.status === "live").length;
  if (countOnly)
    return (
      <>
        {explore ? open.length : "—"}
        {error ? " · stale" : ""}
      </>
    );
  return (
    <section className="lp-board" id="pools" aria-labelledby="pools-heading">
      <header>
        <div>
          <h2 id="pools-heading">Open pools by stake</h2>
          <p>
            {explore ? open.length + " open" : "Feed unavailable"}
            {error && explore ? " · Last known data" : ""}
            {live > 0 && (
              <>
                {" "}
                · {live} live match {live === 1 ? "room" : "rooms"}
              </>
            )}{" "}
            · Yes stake share, pot and close time · pick a question to back a
            side
          </p>
        </div>
        <a className="lp-button lp-ghost" href="/app#/explore">
          All pools
        </a>
      </header>
      {markets.length ? (
        <div className="lp-table-wrap">
          <table className="lp-table">
            <thead>
              <tr>
                <th scope="col">Question</th>
                <th scope="col" className="lp-num">
                  Yes stake share
                </th>
                <th scope="col">Stake split</th>
                <th scope="col" className="lp-num">
                  Pot (test USDC)
                </th>
                <th scope="col" className="lp-num">
                  Stakers
                </th>
                <th scope="col" className="lp-num">
                  Closes in
                </th>
              </tr>
            </thead>
            <tbody>
              {markets.map((p) => (
                <PoolRow key={p.id} pool={p} now={now} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="lp-empty">
          {explore
            ? "There are no public pools open for entries right now."
            : "The live pool list is temporarily unavailable."}{" "}
          <a href="/app#/explore">Open Explore</a>
        </p>
      )}
      <p className="lp-fine">
        The split shows how much of the pot backs each side. Winners split the
        losing side in proportion to their stake.
      </p>
    </section>
  );
}
