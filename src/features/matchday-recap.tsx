"use client";

import { useEffect, useState } from "react";
import {
  request,
  type MarketParlaySummary,
  type MarketPoolSummary,
} from "@vertigo/consumer-contracts";
import type { Matchday, MatchdayRank } from "../lib/matchday";
import type { MatchdayRankMovement } from "../lib/matchday-competitions";
import { ShareCard } from "./share-card";

export function MatchdayRecap({
  groupId,
  day,
  pools,
  parlays,
  ranked,
  viewer,
  host,
  onRematch,
  onPool,
  onParlay,
}: {
  groupId: string;
  day: Matchday;
  pools: MarketPoolSummary[];
  parlays: MarketParlaySummary[];
  ranked: MatchdayRank[];
  viewer: string;
  host: boolean;
  onRematch: () => void;
  onPool: (id: string) => void;
  onParlay: (id: string) => void;
}) {
  const [movement, setMovement] = useState<MatchdayRankMovement[] | null>(null);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const finalPools = pools.filter((p) => p.status === "final");
  const settledParlays = parlays.filter(
    (p) => p.status === "final" && p.settlement !== "pending",
  );
  const finalKey = finalPools.map((p) => p.id + ":" + p.outcome).join(",");
  useEffect(() => {
    if (!finalKey) return;
    const controller = new AbortController();
    void request<MatchdayRankMovement[]>(
      "/groups/" + groupId + "/matchdays/" + day.roomId + "/recap-ranks",
      { signal: controller.signal },
    )
      .then((rows) => {
        if (!controller.signal.aborted) {
          setMovement(rows);
          setError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [groupId, day.roomId, finalKey, refresh]);
  if (!finalPools.length && !settledParlays.length) return null;
  const score = (row: MatchdayRank) =>
    Math.round((100 * row.correct) / row.settled) + "%";
  const titles = finalPools
    .slice(0, 3)
    .map((pool) => pool.outcome.toUpperCase() + " · " + pool.question);
  if (titles.length < 3)
    titles.push(
      ...settledParlays
        .slice(0, 3 - titles.length)
        .map((parlay) => parlay.title + " · " + parlayResult(parlay)),
    );
  if (ranked.length) {
    titles.splice(
      2,
      1,
      ranked.length +
        " in the standings · " +
        score(ranked[0]!) +
        " top accuracy",
    );
  }
  function parlayResult(parlay: MarketParlaySummary) {
    return parlay.settlement === "settled"
      ? "Settled"
      : parlay.settlement === "noWinner"
        ? "No perfect ticket"
        : "Cancelled";
  }
  return (
    <section className="md-section md-recap" aria-label="Matchday recap">
      <div className="md-section-head">
        <div>
          <h3>Matchday recap</h3>
          <p>
            {finalPools.length} resolved{" "}
            {finalPools.length === 1 ? "pool" : "pools"} ·{" "}
            {settledParlays.length} finalized{" "}
            {settledParlays.length === 1 ? "parlay" : "parlays"}
          </p>
        </div>
        {host && (
          <button className="button primary" onClick={onRematch}>
            Run back this matchday
          </button>
        )}
      </div>
      {pools.length !== finalPools.length ||
      parlays.length !== settledParlays.length ? (
        <p className="muted small">
          Some results are still pending. This recap updates as they finalize.
        </p>
      ) : null}
      <div className="md-results-grid">
        <div>
          <h4>Final results</h4>
          {finalPools.map((p) => (
            <button
              className="md-flow-row"
              key={p.id}
              onClick={() => onPool(p.id)}
            >
              <b>{p.question}</b>
              <span className={p.outcome}>{p.outcome.toUpperCase()}</span>
            </button>
          ))}
          {settledParlays.map((p) => (
            <button
              className="md-flow-row"
              key={p.id}
              onClick={() => onParlay(p.id)}
            >
              <b>{p.title}</b>
              <span>{parlayResult(p)}</span>
            </button>
          ))}
        </div>
        <div>
          <h4>Matchday standings</h4>
          {ranked.length ? (
            ranked.map((row) => {
              const move = movement?.find((rank) => rank.userId === row.userId);
              const rank =
                move && move.previousRank !== null
                  ? move.previousRank - move.rank
                  : null;
              return (
                <div className="md-flow-row" key={row.userId}>
                  <div>
                    <b>{row.userId === viewer ? "You" : row.displayName}</b>
                    {move && (
                      <small>
                        {rank === null
                          ? "New on the season board"
                          : rank === 0
                            ? "Held season rank"
                            : rank > 0
                              ? "Up " + rank + " in the season"
                              : "Down " + Math.abs(rank) + " in the season"}
                      </small>
                    )}
                  </div>
                  <span>
                    <span>
                      {row.correct}/{row.settled} correct
                    </span>{" "}
                    · <b>{score(row)}</b>
                  </span>
                </div>
              );
            })
          ) : (
            <p className="small muted">
              No shared picks scored on this matchday.
            </p>
          )}
          {movement?.length ? (
            <p className="small muted">
              Season movement compares finalized shared picks through this
              matchday with the earlier rounds in its calendar year.
            </p>
          ) : null}
          {error && (
            <button
              className="button small"
              onClick={() => setRefresh((n) => n + 1)}
            >
              Retry season movement
            </button>
          )}
        </div>
      </div>
      <ShareCard
        card={{
          title: day.name,
          label: "Matchday recap",
          note:
            finalPools.length +
            " pools resolved · " +
            settledParlays.length +
            " parlays finalized",
          details: titles,
          href: "/app#/g/" + groupId + "/matchdays/" + day.roomId,
          finalized: true,
        }}
      />
    </section>
  );
}
