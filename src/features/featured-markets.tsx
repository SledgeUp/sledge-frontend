"use client";

import { isOpen } from "../lib/open-pool";
import type { ExplorePool } from "@vertigo/consumer-contracts";
import { PanoramaCarousel } from "./panorama-carousel";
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
  const featured = featuredMarkets(pools, now);
  const slides = featured.map((pool) => {
    const yes = BigInt(pool.yesTotal);
    const no = BigInt(pool.noTotal);
    return {
      id: pool.id,
      title: pool.question,
      groupName: pool.groupName,
      category: pool.category,
      image: `/pulse/${scene(pool.question, pool.category)}.jpg`,
      detail: `${until(pool.closeAt, now)} left · ${money((yes + no).toString())} test USDC · Split by stake`,
      yesShare: yes + no > 0n ? yesStakeShare(yes, no) : null,
    };
  });
  return (
    <PanoramaCarousel
      slides={slides}
      saved={saved}
      onSave={onSave}
      onCreateGroup={onCreateGroup}
      onOpen={(id, side) => {
        const pool = featured.find((candidate) => candidate.id === id);
        if (pool) onOpen(pool, side);
      }}
    />
  );
}
