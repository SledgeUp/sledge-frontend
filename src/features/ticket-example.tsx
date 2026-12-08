"use client";

import { useState } from "react";

export function TicketExample() {
  const [mine, setMine] = useState(5);
  return (
    <div className="lp-receipt">
      <div><b>Try a split</b><span>Example in test USDC</span></div>
      <p>Ticket price</p>
      <strong>10</strong>
      <label htmlFor="ticket-share">Your share of the ticket</label>
      <input id="ticket-share" type="range" min="1" max="9" value={mine}
        aria-valuetext={mine + " out of 10 test USDC"}
        onChange={event => setMine(Number(event.target.value))} />
      <div><span>You pay {mine}</span><span>Your friend pays {10 - mine}</span></div>
      <p>If the ticket wins 30 test USDC in total</p>
      <output htmlFor="ticket-share">
        You receive <b>{3 * mine}</b> and your friend receives <b>{3 * (10 - mine)}</b>.
      </output>
    </div>
  );
}
