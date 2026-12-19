"use client";

import { useRef, useState } from "react";
import { rallyTagline } from "../lib/rally";
import { InterfaceIcon } from "./interface-icon";

type PanoramaSlide = {
  id: string;
  title: string;
  groupName: string;
  category: string;
  detail: string;
  image: string;
  yesShare: number | null;
};

export function PanoramaCarousel({
  slides,
  saved,
  onSave,
  onCreateGroup,
  onOpen,
}: {
  slides: PanoramaSlide[];
  saved: string[];
  onSave: (id: string) => void;
  onCreateGroup: () => void;
  onOpen: (id: string, side?: "yes" | "no") => void;
}) {
  const [marketId, setMarketId] = useState<string | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const current = Math.max(
    0,
    slides.findIndex((pool) => (pool?.id ?? null) === marketId),
  );
  const market = slides[current];

  const title = market?.title ?? rallyTagline;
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
          backgroundImage: `url("${market?.image ?? "/pulse/mic.jpg"}")`,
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
              <button onClick={() => onOpen(market.id)}>{title}</button>
            </h2>
            <p>{market.detail}</p>
            <div className="panorama-sides">
              {(["yes", "no"] as const).map((side) => {
                const share = market.yesShare;
                const percent =
                  share === null ? null : side === "yes" ? share : 100 - share;
                return (
                  <button
                    key={side}
                    className={`panorama-${side}`}
                    onClick={() => onOpen(market.id, side)}
                  >
                    {side === "yes" ? "Yes" : "No"}{" "}
                    {percent !== null && <strong>{percent}%</strong>}
                  </button>
                );
              })}
            </div>
            <aside className="panorama-group">
              <span>
                <InterfaceIcon name="groups" /> Hosted by
              </span>
              <b>{market.groupName}</b>
              <button onClick={() => onOpen(market.id)}>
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
              <img src={pool.image} alt="" width={52} height={44} />
              <span>
                <small>{pool.groupName}</small>
                <b>{pool.title}</b>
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
