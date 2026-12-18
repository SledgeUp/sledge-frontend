"use client";
import { useState } from "react";

const endings = ["Split", "Win", "Loss", "Refund", "Missed cutoff"] as const;
type Ending = (typeof endings)[number];

export function TicketExample() {
  const [you, split] = useState(6);
  const [end, show] = useState<Ending>("Split");
  const explanation = {
    Split:
      "Move the split. Each person approves the ticket, then pays their part.",
    Win: "Both picks hit. Your ticket gets 20 including stakes. Each wallet gets its share.",
    Loss: "The second pick missed. Another ticket hit both picks and took the pot.",
    Refund:
      "No ticket hit both picks. Each wallet gets its original contribution back.",
    "Missed cutoff":
      "Mira missed the deadline. Only your payment went through, so only you get a refund.",
  };
  return (
    <section className="demo-stub" aria-label="Try a shared ticket">
      <header>
        <b>Shared ticket</b>
        <span>Example · test USDC</span>
      </header>
      <div className="demo-pick">
        <b>01</b> Will India win? <strong>Yes</strong>
      </div>
      <div className="demo-pick">
        <b>02</b> Over 300 runs? <strong>Yes</strong>
      </div>
      <div className="demo-total">
        <b>Split the 10</b>
        <span>Both picks must hit</span>
      </div>
      <div className="demo-controls">
        <button
          aria-label="Reduce your share"
          disabled={you === 1}
          onClick={() => split(you - 1)}
        >
          −
        </button>
        <input
          type="range"
          aria-label="Your share"
          aria-valuetext={you + " out of 10"}
          min="1"
          max="9"
          value={you}
          onChange={(e) => split(+e.target.value)}
          style={{
            background:
              "linear-gradient(90deg, #203fdb " +
              (you - 1) * 12.5 +
              "%, #ff784e 0)",
          }}
        />
        <button
          aria-label="Increase your share"
          disabled={you === 9}
          onClick={() => split(you + 1)}
        >
          +
        </button>
      </div>
      <div className="demo-lanes" aria-live="polite">
        {[you, 10 - you].map((share, i) => {
          const paid = i && end === "Missed cutoff" ? 0 : share;
          const gross = end === "Win" ? paid * 2 : end === "Loss" ? 0 : paid;
          return (
            <div key={i}>
              <b>
                {i ? "Mira" : "You"} · {share * 10}%
              </b>
              <strong>
                {end === "Split" ? "Pay " + share : "Get " + gross}
              </strong>
              {end !== "Split" && (
                <small>
                  Paid {paid} · Net {gross > paid ? "+" : ""}
                  {gross - paid}
                </small>
              )}
            </div>
          );
        })}
      </div>
      <div role="group" aria-label="Try a result">
        {endings.map((e) => (
          <button key={e} onClick={() => show(e)} aria-pressed={e === end}>
            {e}
          </button>
        ))}
      </div>
      <p aria-live="polite">{explanation[end]}</p>
    </section>
  );
}
