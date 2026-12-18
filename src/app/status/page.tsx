"use client";
import { useState, useEffect } from "react";
import { API_URL } from "../../lib/backend";
import { SledgeLogo } from "../../features/rally-logo";
import { ThemeToggle } from "../../features/theme-toggle";

type Signals = {
  lastSuccessAt: string | null;
  checkedAt: string;
  entries: string;
  results: string;
  payouts: string;
};
export default function Status() {
  const [signals, set] = useState<Signals | null>(null);
  const [refresh, request] = useState(0);
  const [state, change] = useState("Checking");
  const [reads, report] = useState("Checking");
  useEffect(() => {
    const controller = new AbortController();
    const init = {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
      cache: "no-store" as const,
    };
    const update = () => {
      if (!document.hidden) request((n) => n + 1);
    };
    const id = setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    async function read(which: string) {
      const response = await fetch(API_URL + "/api/v1/" + which, init);
      const result = await response.json();
      if (!response.ok || !result.ok || !result.data) throw new Error();
      return result.data;
    }
    read("status")
      .then((data) => {
        if (!controller.signal.aborted) {
          set(data);
          change("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          set(null);
          change("Unknown");
        }
      });
    read("explore")
      .then((data) => {
        if (!controller.signal.aborted)
          report(Array.isArray(data.pools) ? "Available" : "Degraded");
      })
      .catch(() => {
        if (!controller.signal.aborted) report("Degraded");
      });
    return () => {
      controller.abort();
      clearInterval(id);
      document.removeEventListener("visibilitychange", update);
    };
  }, [refresh]);
  return (
    <main className="system">
      <nav>
        <a href="/">
          <SledgeLogo />
        </a>
        <ThemeToggle />
      </nav>
      <small className="race-kicker">Solana devnet</small>
      <h1>System status</h1>
      <p>
        Times are local. Older payments can settle while new entries are paused.
      </p>
      <dl aria-live="polite">
        {[
          ["Market feed", reads],
          ["New entries", signals?.entries],
          ["Result updates", signals?.results],
          ["Payouts", signals?.payouts],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd data-state={String(value || state).toLowerCase()}>{value || state}</dd>
          </div>
        ))}
      </dl>
      <p>
        {signals
          ? "Checked " + new Date(signals.checkedAt).toLocaleString()
          : "Service telemetry is unavailable until the check succeeds."}
      </p>
      {signals?.lastSuccessAt && (
        <p>
          Last successful settlement run ·{" "}
          {new Date(signals.lastSuccessAt).toLocaleString()}
        </p>
      )}
      <p>
        Recent errors cover the past hour. A delayed service can recover
        automatically. Check your receipt before signing again.
      </p>
      <nav>
        <button className="button" onClick={() => request((n) => n + 1)}>
          Check again
        </button>
        <a href="/app#/predictions">My predictions ↗</a>
      </nav>
    </main>
  );
}
