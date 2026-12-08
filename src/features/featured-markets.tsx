"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ExplorePool } from "@vertigo/consumer-contracts";
import { InterfaceIcon } from "./interface-icon";
import { Bar, money } from "./sledge";

const clubArtwork = [
  { match: /\barsenal\b/i, art: "arsenal" },
  { match: /\bliverpool\b/i, art: "liverpool" },
  { match: /\b(?:manchester|man) city\b/i, art: "manchester-city" },
];

function artworkFor(market: ExplorePool) {
  if (market.category === "Cricket") return "cricket";
  return clubArtwork.find((club) => club.match.test(market.question))?.art ?? "football";
}

function featuredMarkets(pools: ExplorePool[], now: number) {
  const open = pools.filter((pool) => pool.status === "open" && Date.parse(pool.closeAt) > now &&
    (pool.category === "Football" || pool.category === "Cricket"));
  // Prefer distinct artwork and both sports before adding another market from the same club.
  const byArtwork = new Map<string, ExplorePool>();
  for (const pool of open) {
    const art = artworkFor(pool);
    if (!byArtwork.has(art)) byArtwork.set(art, pool);
  }
  const preferred = ["arsenal", "cricket", "liverpool", "manchester-city", "football"]
    .flatMap((art) => {
      const pool = byArtwork.get(art);
      return pool ? [pool] : [];
    });
  const seen = new Set(preferred.map((pool) => pool.id));
  return [...preferred, ...open.filter((pool) => !seen.has(pool.id))].slice(0, 4);
}

export function FeaturedMarkets({ pools, now, onCreateGroup, onOpen }: {
  pools: ExplorePool[];
  now: number;
  onCreateGroup: () => void;
  onOpen: (pool: ExplorePool, side?: "yes" | "no") => void;
}) {
  const [marketId, setMarketId] = useState<string | null>(null);
  const [autoplay, setAutoplay] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const slideId = useId();
  const slides = [null, ...featuredMarkets(pools, now)];
  const current = Math.max(0, slides.findIndex((pool) => (pool?.id ?? null) === marketId));
  const market = slides[current];
  const art = market ? artworkFor(market) : "intro";
  const hasCrest = clubArtwork.some((entry) => entry.art === art);
  const title = market?.question ?? "What’s your call?";
  const move = (by: number) => setMarketId(slides[(current + by + slides.length) % slides.length]?.id ?? null);
  const nextId = slides[(current + 1) % slides.length]?.id ?? null;
  const rotating = autoplay && !hovered && !focused && slides.length > 1;

  useEffect(() => {
    setAutoplay(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => setMarketId(nextId), 3000);
    return () => window.clearTimeout(timer);
  }, [rotating, marketId, nextId]);

  return (
    <section className="feature-carousel" aria-label="Featured markets" aria-roledescription="carousel"
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
      <div id={slideId} className="feature-pick" data-art={art} role="group" aria-roledescription="slide"
        aria-label={`${current + 1} of ${slides.length}`}
        onTouchStart={(event) => {
          const touch = event.touches[0];
          touchStart.current = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchCancel={() => { touchStart.current = null; }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          touchStart.current = null;
          const end = event.changedTouches[0];
          if (!start || !end || slides.length < 2) return;
          const dx = end.clientX - start.x;
          const dy = end.clientY - start.y;
          if (Math.abs(dx) > 54 && Math.abs(dx) > 1.5 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
        }}>
        {hasCrest && <div className="feature-crest" aria-hidden="true" />}
        <div className="feature-copy">
          {market && <div className="feature-context">
            <span className="feature-dot" />
            <span>{market.category} / {market.groupName}</span>
          </div>}
          <h2 className={title.length > 72 ? "feature-title-long" : undefined}>{title}</h2>
          {market ? (
            <>
              <div className="feature-picks">
                <button className="feature-yes" onClick={() => onOpen(market, "yes")}>Pick Yes</button>
                <button className="feature-no" onClick={() => onOpen(market, "no")}>Pick No</button>
                <button className="feature-info" onClick={() => onOpen(market)}>Pool details <InterfaceIcon name="chevron" /></button>
              </div>
              <div className="feature-split">
                <Bar yes={BigInt(market.yesTotal)} no={BigInt(market.noTotal)} />
                <div><span>Yes <b>{money(market.yesTotal)}</b></span><small>Test USDC staked</small><span>No <b>{money(market.noTotal)}</b></span></div>
              </div>
            </>
          ) : (
            <>
              <p>Start a pool with friends and see who calls it right.</p>
              <button className="feature-yes" onClick={onCreateGroup}>Create a group</button>
            </>
          )}
        </div>
      </div>
      <div className="feature-pagination">
        {slides.length > 1 && (
          <div role="group" aria-label="Choose a featured slide" className="feature-controls"
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              move(event.key === "ArrowLeft" ? -1 : 1);
            }}>
            <button type="button" className="feature-playback" aria-label={autoplay ? "Pause slideshow" : "Play slideshow"}
              onClick={() => setAutoplay((playing) => !playing)}>
              <InterfaceIcon name={autoplay ? "pause" : "play"} />
            </button>
            <button type="button" className="feature-prev" aria-label="Previous slide" aria-controls={slideId} onClick={() => move(-1)}>
              <InterfaceIcon name="chevron" />
            </button>
            {slides.map((pool, index) => (
              <button type="button" key={pool?.id ?? "intro"} className="feature-dot-button"
                aria-label={pool?.question ?? "What’s your call?"} aria-current={current === index ? "true" : undefined}
                aria-controls={slideId} onClick={() => setMarketId(pool?.id ?? null)}><span /></button>
            ))}
            <button type="button" aria-label="Next slide" aria-controls={slideId} onClick={() => move(1)}>
              <InterfaceIcon name="chevron" />
            </button>
          </div>
        )}
        <span className="sr-only" aria-live={rotating ? "off" : "polite"} aria-atomic="true">{title}</span>
      </div>
    </section>
  );
}
