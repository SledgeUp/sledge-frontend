"use client";

import { isOpen } from "../lib/open-pool";
import { useRef, useState } from "react";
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
  const total = market ? BigInt(market.yesTotal) + BigInt(market.noTotal) : 0n;
  const move = (by: number) =>
    setMarketId(
      slides[(current + by + slides.length) % slides.length]?.id ?? null,
    );
  return (
    <section
      className="pulse-feature panorama-feature"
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
        className="pulse-focus panorama-focus"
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
              {until(market.closeAt, now)} left · {money(total.toString())} test
              USDC · Split by stake
            </p>
            <StakeSides market={market} onOpen={onOpen} />
            <aside className="panorama-group">
              <span>
                <InterfaceIcon name="groups" /> Hosted by
              </span>
              <b>{market.groupName}</b>
              <button onClick={() => onOpen(market)}>
                Pool details <InterfaceIcon name="chevron" />
              </button>
            </aside>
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
      {slides.length > 1 && (
        <div
          className="panorama-slides"
          role="group"
          aria-label="Featured questions"
        >
          {slides.map((pool, index) => (
            <button
              key={pool.id}
              aria-pressed={index === current}
              onClick={() => setMarketId(pool.id)}
            >
              <img
                src={`/pulse/${scene(pool.question, pool.category)}.jpg`}
                alt=""
                width={52}
                height={44}
              />
              <span>
                <small>{pool.groupName}</small>
                <b>{pool.question}</b>
              </span>
            </button>
          ))}
        </div>
      )}
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {title}
      </span>
    </section>
  );
}

function StakeSides({
  market,
  onOpen,
}: {
  market: ExplorePool;
  onOpen: (pool: ExplorePool, side: "yes" | "no") => void;
}) {
  const yes = BigInt(market.yesTotal);
  const no = BigInt(market.noTotal);
  const share = yes + no > 0n ? yesStakeShare(yes, no) : null;
  return (
    <div className="panorama-sides">
      {(["yes", "no"] as const).map((side) => {
        const isYes = side === "yes";
        const pct = share === null ? null : isYes ? share : 100 - share;
        return (
          <button
            key={side}
            className={"panorama-" + side}
            onClick={() => onOpen(market, side)}
          >
            {isYes ? "Yes" : "No"} {pct !== null && <strong>{pct}%</strong>}
          </button>
        );
      })}
    </div>
  );
}
