"use client";

import { useState, type CSSProperties } from "react";
import { SledgeLogo } from "./rally-logo";

const explanations = {
  Split: "Each friend approves the same picks and pays their share before entries close.",
  Win: "Both picks hit. In this example the ticket receives 20 test USDC, including stakes.",
  Loss: "A pick missed. Another ticket hit both picks and took the pot.",
  Refund: "No ticket hit both picks. Each owner gets their original contribution back.",
  "Missed cutoff": "Mira missed the deadline. Only your payment went through, so only you get a refund.",
};
type Ending = keyof typeof explanations;

export function TicketExample() {
  const [you, setShare] = useState(6);
  const [end, setEnding] = useState<Ending>("Split");
  const [showFunding, setShowFunding] = useState(false);
  const owners = [{ name: "You", share: you }, { name: "Mira", share: 10 - you }];

  return (
    <section className="demo-stub" aria-label="Try a shared ticket">
      <header className="demo-header">
        <SledgeLogo />
        <span>Shared ticket example</span>
        <button type="button" className="demo-reset" onClick={() => {
          setShare(6);
          setEnding("Split");
          setShowFunding(false);
        }}>Reset example</button>
      </header>
      <h3>Two picks. One ticket.</h3>
      <div className="demo-split-bar" style={{ "--share": `${you * 10}%` } as CSSProperties}>
        {owners.map(({ name, share }) => (
          <div key={name}>
            <span>{name}</span>
            <b>{share * 10}%</b>
          </div>
        ))}
      </div>
      <div className="demo-review">
        <div className="demo-guide">
          <h4>Review the split</h4>
          <p>Your share of the ticket is your share of any payout.</p>
          <button type="button" className="lp-button lp-primary" aria-pressed={showFunding} onClick={() => {
            setEnding("Split");
            setShowFunding(!showFunding);
          }}>Preview funding</button>
          {showFunding && <p role="status">You pay {you} test USDC. Mira pays {10 - you} separately.</p>}
        </div>
        <div>
          <ol className="demo-legs">
            <li><span>India to win the match</span><b>Mira · Yes</b></li>
            <li><span>10 or more sixes</span><b>You · Yes</b></li>
          </ol>
          <p className="demo-meta">10 test USDC · Both picks must hit</p>
          <div className="demo-allocations">
            {owners.map(({ name, share }) => <span key={name}>{name} <b>{share}</b> · {share * 10}%</span>)}
          </div>
          <div className="demo-controls">
            <button type="button" aria-label="Reduce your share" disabled={you === 1} onClick={() => setShare(you - 1)}>−</button>
            <input type="range" aria-label="Your share" aria-valuetext={`${you} out of 10 test USDC`} min="1" max="9" value={you}
              onChange={(event) => setShare(Number(event.target.value))} />
            <button type="button" aria-label="Increase your share" disabled={you === 9} onClick={() => setShare(you + 1)}>+</button>
          </div>
        </div>
      </div>
      <div className="demo-results" role="group" aria-label="Try a result">
        {(Object.keys(explanations) as Ending[]).map((ending) => (
          <button type="button" key={ending} onClick={() => { setEnding(ending); setShowFunding(false); }} aria-pressed={ending === end}>
            {ending}
          </button>
        ))}
      </div>
      <p className="demo-explanation">{explanations[end]}</p>
      <div className="demo-lanes duet-owners" data-pair="true" aria-live="polite">
        {owners.map(({ name, share }) => {
          const paid = name === "Mira" && end === "Missed cutoff" ? 0 : share;
          const gross = end === "Win" ? paid * 2 : end === "Loss" ? 0 : paid;
          return (
            <div key={name}>
              <b>{name}</b>
              <strong>{end === "Split" ? "Pay " + share : "Get " + gross}</strong>
              {end !== "Split" && <small>Paid {paid} · Net {gross > paid ? "+" : ""}{gross - paid} test USDC</small>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
