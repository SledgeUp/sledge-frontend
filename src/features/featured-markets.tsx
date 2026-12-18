"use client";

import { isOpen } from "../lib/open-pool";
import { useRef, useState, useEffect } from "react";
import type { ExplorePool } from "@vertigo/consumer-contracts";
import { rallyTagline } from "../lib/rally";
import { InterfaceIcon } from "./interface-icon";
import { scene } from "./event-photo";
import { money, yesStakeShare, until } from "./sledge";

const clubArtwork = [
  { match: /\barsenal\b/i, art: "arsenal" },
  { match: /\bliverpool\b/i, art: "liverpool" },
  { match: /\b(?:manchester|man) city\b/i, art: "manchester-city" },
];

function artworkFor(market: ExplorePool) {
  if (market.category === "Cricket") return "cricket";
  if (market.category !== "Football") return "social";
  return (
    clubArtwork.find((club) => club.match.test(market.question))?.art ??
    "football"
  );
}

function featuredMarkets(pools: ExplorePool[], now: number) {
  const open = pools.filter((pool) => isOpen(pool, now));
  // Prefer distinct artwork and both sports before adding another market from the same club.
  const byArtwork = new Map<string, ExplorePool>();
  for (const pool of open) {
    const art = artworkFor(pool);
    if (!byArtwork.has(art)) byArtwork.set(art, pool);
  }
  const preferred = [
    "arsenal",
    "cricket",
    "liverpool",
    "manchester-city",
    "football",
  ].flatMap((art) => {
    const pool = byArtwork.get(art);
    return pool ? [pool] : [];
  });
  const seen = new Set(preferred.map((pool) => pool.id));
  return [...preferred, ...open.filter((pool) => !seen.has(pool.id))].slice(
    0,
    4,
  );
}

export function FeaturedMarkets({
  pools,
  saved,
  onSave,
  now,
  onCreateGroup,
  onOpen,
}: {
  pools: ExplorePool[];
  saved: string[];
  onSave: (id: string) => void;
  now: number;
  onCreateGroup: () => void;
  onOpen: (pool: ExplorePool, side?: "yes" | "no") => void;
}) {
  const [marketId, setMarketId] = useState<string | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const slides = featuredMarkets(pools, now);

  const current = Math.max(
    0,
    slides.findIndex((pool) => (pool?.id ?? null) === marketId),
  );
  const market = slides[current];

  const title = market?.question ?? rallyTagline;
  const move = (by: number) =>
    setMarketId(
      slides[(current + by + slides.length) % slides.length]?.id ?? null,
    );
  return (
    <section
      className="pulse-feature"
      aria-label="Featured markets"
      aria-roledescription="carousel"
      tabIndex={slides.length > 1 ? 0 : undefined}
      aria-keyshortcuts="ArrowLeft ArrowRight"
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || slides.length < 2) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        move(event.key === "ArrowLeft" ? -1 : 1);
      }}
    >
      <div
        className="pulse-focus"
        style={{
          backgroundImage:
            "url(/pulse/" +
            scene(market?.question ?? "", market?.category) +
            ".jpg)",
        }}
        role="group"
        aria-roledescription="slide"
        aria-label={`${current + 1} of ${slides.length || 1}`}
        onTouchStart={(event) => {
          const touch = event.touches[0];
          touchStart.current =
            event.touches.length === 1 && touch
              ? { x: touch.clientX, y: touch.clientY }
              : null;
        }}
        onTouchCancel={() => {
          touchStart.current = null;
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          touchStart.current = null;
          const end = event.changedTouches[0];
          if (!start || !end || slides.length < 2) return;
          const dx = end.clientX - start.x;
          const dy = end.clientY - start.y;
          if (Math.abs(dx) > 54 && Math.abs(dx) > 1.5 * Math.abs(dy))
            move(dx < 0 ? 1 : -1);
        }}
      >
        <div className="pulse-feature-top">
          <strong>
            {market ? market.groupName + " · " + market.category : "Sledge"}
          </strong>
          {market && (
            <button
              className="market-save"
              aria-pressed={saved.includes(market.id)}
              aria-label="Save featured pool"
              onClick={() => onSave(market.id)}
            >
              <InterfaceIcon
                name="bookmark"
                filled={saved.includes(market.id)}
              />
            </button>
          )}
          {slides.length > 1 && (
            <nav aria-label="Choose a question">
              {[-1, 1].map((d) => (
                <button
                  key={d}
                  aria-label={(d === 1 ? "Next" : "Previous") + " question"}
                  onClick={() => move(d)}
                >
                  <InterfaceIcon name="chevron" />
                </button>
              ))}
            </nav>
          )}
        </div>
        {market ? (
          <>
            <h2>
              <button onClick={() => onOpen(market)}>{title}</button>
            </h2>
            <p>
              {until(market.closeAt, now)} left ·{" "}
              {money(
                (BigInt(market.yesTotal) + BigInt(market.noTotal)).toString(),
              )}{" "}
              test USDC · Split by stake
            </p>
            <StakeSides market={market} key={market.id} onOpen={onOpen} />
          </>
        ) : (
          <>
            <h2>{title}</h2>
            <p>Start a pool with friends and see who calls it right.</p>
            <button className="button primary" onClick={onCreateGroup}>
              Create a group
            </button>
          </>
        )}
      </div>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {title}
      </span>
    </section>
  );
}

// Explore has current balances only. A short in-memory history starts with the
// first nonempty observation and resets on slide change.
function StakeSides({
  market,
  onOpen,
}: {
  market: ExplorePool;
  onOpen: (pool: ExplorePool, side: "yes" | "no") => void;
}) {
  const yes = BigInt(market.yesTotal),
    no = BigInt(market.noTotal);
  const share = yes + no > 0n ? yesStakeShare(yes, no) : null;
  const [series, record] = useState<number[]>([]);
  useEffect(() => {
    record((points) =>
      share === null
        ? []
        : points.at(-1) === share
          ? points
          : [...points.slice(-29), share],
    );
  }, [share]);
  return (
    <div className="pulse-sides">
      {(["yes", "no"] as const).map((side) => {
        const y = side === "yes";
        const pct = share === null ? null : y ? share : 100 - share;
        return (
          <button
            key={side}
            className={"pulse-" + side}
            onClick={() => onOpen(market, side)}
          >
            <span>
              Pick {y ? "Yes" : "No"} <span aria-hidden="true">↗</span>
            </span>
            <strong>{pct === null ? "—" : pct + "%"}</strong>
            {series.length > 1 ? (
              <svg
                role="img"
                aria-label="Stake share changes since opening this question"
                viewBox="0 0 200 40"
                preserveAspectRatio="none"
              >
                <polyline
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                  points={series
                    .map(
                      (v, i) =>
                        (i * 200) / (series.length - 1) +
                        "," +
                        (2 + 0.36 * (y ? 100 - v : v)),
                    )
                    .join(" ")}
                />
              </svg>
            ) : (
              <span className="pulse-meter">
                <i style={{ width: (pct ?? 0) + "%" }} />
              </span>
            )}
            <small>
              {money(y ? market.yesTotal : market.noTotal)} test USDC
            </small>
          </button>
        );
      })}
    </div>
  );
}
