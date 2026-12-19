"use client";
import { useState, type PointerEvent } from "react";
import { useHydrated } from "../lib/use-hydrated";
import { CrowdRipple } from "./crowd-ripple";
import {
  Face,
  Faces,
  legs,
  members,
  examples,
  type Picks,
} from "./example-pools";

const results = ["Win", "Loss", "Refund", "Missed cutoff"] as const;
const reasons = {
  Win: "This example ticket receives 24 USDC. The actual payout depends on the pot and the other winning tickets.",
  Loss: "A losing ticket pays zero. Each owner loses only their contribution.",
  Refund: "A full refund returns each contribution to its owner.",
  "Missed cutoff":
    "The last owner missed the funding deadline. The ticket stays out of play and funded shares are returned.",
};
function allocate(count: number, share: number) {
  const weights = [[1], [3, 2], [5, 3, 2], [4, 3, 2, 1]][count - 2]!;
  const rest = 100 - share,
    total = weights.reduce((a, b) => a + b, 0);
  const other = weights.map((w) => Math.round((rest * w) / total));
  other[0] = other[0]! + rest - other.reduce((a, b) => a + b, 0);
  return [share, ...other];
}
export function TicketExample({
  owners,
  picks,
  resize,
  pick,
  reset,
}: {
  owners: number;
  picks: Picks;
  resize: (n: number) => void;
  pick: (id: number, y: boolean) => void;
  reset: () => void;
}) {
  const [share, set] = useState(50);
  const [result, show] = useState<(typeof results)[number]>("Win");
  const interactive = useHydrated();
  const parts = allocate(owners, share);
  function adjust(x: number) {
    set(Math.max(10, Math.min(90, Math.round(x))));
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    adjust((100 * (e.clientX - rect.left)) / rect.width);
  }
  return (
    <section className="orange" id="tickets" aria-label="Try a shared ticket">
      <CrowdRipple />
      <div className="wrap split" inert={!interactive}>
        <div className="flex between">
          <b className="kicker">Sunday Club / Premier League</b>
          <button
            className="link"
            onClick={() => {
              reset();
              set(50);
              show("Win");
            }}
          >
            Reset example
          </button>
        </div>
        <h2>
          {Object.keys(picks).length === 2 ? "Two" : "Three"} picks. One ticket.
        </h2>
        <div className="both">
          <div>
            <h3>Shared parlay</h3>
            <p>
              Build a parlay live with friends. Everyone can add a pick. In this
              example, every pick must hit.
            </p>
            {legs.map((j, i) => (
              <div className="flex pickrow" key={j}>
                <Face index={i % owners} />
                <div>
                  <small>{members[i % owners]}</small>
                  <b>{examples[j]![0]}</b>
                </div>
                <button onClick={() => pick(j, !picks[j])}>
                  {j in picks ? (picks[j] ? "Yes ↻" : "No ↻") : "+ Pick"}
                </button>
              </div>
            ))}
          </div>
          <div>
            <h3>Shared ticket</h3>
            <p>
              Up to five friends can own one ticket. Pay your share and get the
              same share of any payout.
            </p>
            <div id="ownerrow" className="flex">
              <Faces count={owners} />
              {[2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  className={n === owners ? "active" : ""}
                  onClick={() => resize(n)}
                  aria-pressed={n === owners}
                  aria-label={n + " ticket owners"}
                >
                  {n}
                </button>
              ))}
              <b>owners</b>
            </div>
          </div>
        </div>
        <div
          id="big"
          className="demo-split-bar"
          role="slider"
          aria-label="Your percentage of the shared ticket"
          tabIndex={0}
          aria-valuemin={10}
          aria-valuemax={90}
          aria-valuenow={share}
          aria-valuetext={share + "%"}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag(e);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e);
          }}
          onKeyDown={(e) => {
            const next: Record<string, number> = {
              Home: 10,
              End: 90,
              ArrowLeft: share - 1,
              ArrowDown: share - 1,
              ArrowRight: share + 1,
              ArrowUp: share + 1,
            };
            if (next[e.key] !== undefined) {
              e.preventDefault();
              adjust(next[e.key]!);
            }
          }}
        >
          {parts.map((x, i) => (
            <div key={i} className={"seg s" + i} style={{ width: x + "%" }}>
              {x >= 12 ? (
                <>
                  <b>{members[i]}</b>
                  <strong>{x}%</strong>
                </>
              ) : x >= 5 ? (
                <small>{x}%</small>
              ) : null}
            </div>
          ))}
          <i style={{ left: share + "%" }}>↔</i>
        </div>
        <div className="adjust">
          <div>
            <b>Adjust your share</b>
            <p>Drag the split or tap anywhere on the bar.</p>
          </div>
          <div className="flex">
            <button
              className="tool"
              aria-label="Reduce your share"
              disabled={share === 10}
              onClick={() => adjust(share - 1)}
            >
              −
            </button>
            <input
              type="range"
              aria-label="Your share"
              min="10"
              max="90"
              value={share}
              onChange={(e) => adjust(+e.target.value)}
            />
            <button
              className="tool"
              aria-label="Increase your share"
              disabled={share === 90}
              onClick={() => adjust(share + 1)}
            >
              +
            </button>
          </div>
        </div>
        <div className="ledger">
          <div className="between flex">
            <b>10 USDC ticket</b>
            <div className="flex">
              {results.map((r) => (
                <button
                  key={r}
                  className={result === r ? "active" : ""}
                  aria-pressed={result === r}
                  onClick={() => show(r)}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div id="amounts" className="demo-lanes" aria-live="polite">
            {parts.map((x, i) => {
              const paid =
                result === "Missed cutoff" && i === owners - 1 ? 0 : x / 10;
              const gross =
                result === "Loss"
                  ? 0
                  : result === "Win"
                    ? (24 * x) / 100
                    : paid;
              return (
                <div className="person" key={i}>
                  <div className="by">
                    <i className={"s" + i} />
                    <Face index={i} />
                    {members[i]} <b>{x}%</b>
                  </div>
                  <div>{paid.toFixed(2)} paid</div>
                  <strong>{gross.toFixed(2)} back</strong>
                </div>
              );
            })}
          </div>
          <p id="explain">{reasons[result]}</p>
        </div>
      </div>
    </section>
  );
}
