"use client";

import { isOpen } from "../lib/open-pool";
import { useRef, useState } from "react";
import type { ExplorePool } from "@vertigo/consumer-contracts";
import { rallyTagline } from "../lib/rally";
import { InterfaceIcon } from "./interface-icon";
import { Bar, money } from "./sledge";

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
  now,
  onCreateGroup,
  onOpen,
}: {
  pools: ExplorePool[];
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
  const art = market ? artworkFor(market) : "intro";
  const title = market?.question ?? rallyTagline;
  const move = (by: number) =>
    setMarketId(
      slides[(current + by + slides.length) % slides.length]?.id ?? null,
    );
  return (
    <section
      className="feature-carousel"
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
        className="feature-pick"
        data-art={art}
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
        {clubArtwork.some((club) => club.art === art) && (
          <div aria-hidden="true" className="feature-crest" />
        )}
        <div className="feature-copy">
          {market && (
            <div className="feature-context">
              <span className="feature-dot" />
              <span>
                {market.category} / {market.groupName}
              </span>
            </div>
          )}
          <h2 className={title.length > 72 ? "feature-title-long" : undefined}>
            {title}
          </h2>
          {market ? (
            <>
              <div className="feature-picks">
                <button
                  className="feature-yes"
                  onClick={() => onOpen(market, "yes")}
                >
                  Pick Yes
                </button>
                <button
                  className="feature-no"
                  onClick={() => onOpen(market, "no")}
                >
                  Pick No
                </button>
                <button className="feature-info" onClick={() => onOpen(market)}>
                  Pool details <InterfaceIcon name="chevron" />
                </button>
              </div>
              <div className="feature-split">
                <Bar
                  yes={BigInt(market.yesTotal)}
                  no={BigInt(market.noTotal)}
                />
                <div>
                  <span>
                    Yes <b>{money(market.yesTotal)}</b>
                  </span>
                  <small>Test USDC staked</small>
                  <span>
                    No <b>{money(market.noTotal)}</b>
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              <p>Start a pool with friends and see who calls it right.</p>
              <button className="feature-yes" onClick={onCreateGroup}>
                Create a group
              </button>
            </>
          )}
        </div>
      </div>
      {slides.length > 1 && (
        <nav className="race-next" aria-label="Choose a question">
          <button aria-label="Previous question" onClick={() => move(-1)}>
            ←
          </button>
          <b>
            {current + 1} / {slides.length}
          </b>
          <button aria-label="Next question" onClick={() => move(1)}>
            →
          </button>
        </nav>
      )}
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {title}
      </span>
    </section>
  );
}
