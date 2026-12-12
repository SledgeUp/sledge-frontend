"use client";

import { useEffect, useState } from "react";
import { request } from "@vertigo/consumer-contracts";
import type { PredictionStats } from "../lib/community";
import "../app/community.css";

const accuracy = (correct: number, total: number) =>
  total
    ? new Intl.NumberFormat(undefined, {
        style: "percent",
        maximumFractionDigits: 1,
      }).format(correct / total)
    : "—";
export function PersonalPredictionStats() {
  const [period, setPeriod] = useState<PredictionStats["period"]>("all");
  const [data, setData] = useState<PredictionStats | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    void request<PredictionStats>(
      "/account/prediction-stats?period=" + period,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted) setData(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Couldn’t load your prediction statistics.");
      });
    return () => controller.abort();
  }, [period, retry]);
  const scored = data ? data.pools.correct + data.pools.incorrect : 0;
  return (
    <section
      className="prediction-stats"
      aria-label="Personal prediction statistics"
    >
      <div className="spread">
        <h3>Your performance</h3>
        <div className="chips" role="group" aria-label="Statistics period">
          {(
            [
              ["all", "All time"],
              ["30", "30 days"],
              ["90", "90 days"],
            ] as const
          ).map(([value, label]) => (
            <button
              className={"chip" + (period === value ? " selected" : "")}
              aria-pressed={period === value}
              key={value}
              onClick={() => setPeriod(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <div className="feed-feedback" role="status">
          {error}
          <button
            className="button small"
            onClick={() => setRetry((n) => n + 1)}
          >
            Retry
          </button>
        </div>
      )}
      {!data && !error && (
        <p role="status" className="small muted">
          Loading your statistics…
        </p>
      )}
      {data && (
        <>
          <div className="prediction-metrics">
            <div>
              <span>Pool accuracy</span>
              <strong>{accuracy(data.pools.correct, scored)}</strong>
              <small>
                {data.pools.correct}/{scored} scored calls correct
              </small>
            </div>
            <div>
              <span>Pools entered</span>
              <strong>{data.pools.total}</strong>
              <small>{data.pools.pending} awaiting final result</small>
            </div>
            <div>
              <span>Parlay leg accuracy</span>
              <strong>
                {accuracy(data.parlays.correctLegs, data.parlays.scoredLegs)}
              </strong>
              <small>
                {data.parlays.correctLegs}/{data.parlays.scoredLegs} scored legs
                correct
              </small>
            </div>
            <div>
              <span>Parlay tickets</span>
              <strong>{data.parlays.total}</strong>
              <small>
                {data.parlays.resolved} scored · {data.parlays.pending} pending
              </small>
            </div>
          </div>
          {data.categories.length > 0 && (
            <div className="prediction-breakdown">
              <h4>Accuracy by category</h4>
              {data.categories.map((c) => (
                <div className="prediction-category" key={c.category}>
                  <span>{c.category}</span>
                  <div
                    className="prediction-rate"
                    role="img"
                    aria-label={accuracy(c.correct, c.correct + c.incorrect)}
                  >
                    <i
                      style={{
                        width: accuracy(c.correct, c.correct + c.incorrect),
                      }}
                    />
                  </div>
                  <b>
                    {c.correct}/{c.correct + c.incorrect}
                  </b>
                </div>
              ))}
            </div>
          )}
          {data.pools.unavailable + data.parlays.unavailable > 0 && (
            <p className="small muted">
              {data.pools.unavailable + data.parlays.unavailable} entries need a
              chain result before they can be scored.
            </p>
          )}
          {data.pools.unscored + data.parlays.incomplete > 0 && (
            <p className="small muted">
              {data.pools.unscored} void or two-sided pools ·{" "}
              {data.parlays.incomplete} incomplete or cancelled tickets.
            </p>
          )}
          <p className="small muted">
            Accuracy counts final results from your confirmed entries. Repeated
            stakes on one pool count once, void legs are excluded, and co-owned
            tickets count once. The time filter uses your latest entry on each
            market or ticket.
          </p>
        </>
      )}
    </section>
  );
}
