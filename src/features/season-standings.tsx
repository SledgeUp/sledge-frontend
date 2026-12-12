"use client";

import { useEffect, useState } from "react";
import { ConsumerError, request, type GroupDetail } from "@vertigo/consumer-contracts";
import type { GroupSeasonStandings } from "../lib/matchday";
import { Select } from "./select";
import { initials } from "./shell";
import "../app/matchday.css";

const accuracy = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });

export function SeasonStandings({ group, viewer, onMatchdays }: {
  group: GroupDetail;
  viewer: string;
  onMatchdays: () => void;
}) {
  const [season, setSeason] = useState<number | null>(null);
  const [data, setData] = useState<GroupSeasonStandings | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const board = data && (season === null || data.season === season) ? data : null;

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    const url = "/groups/" + group.id + "/matchdays/standings" + (season === null ? "" : "?season=" + season);
    const load = async (initial = false) => {
      if (pending) return;
      pending = true;
      if (initial) setBusy(true);
      try {
        const result = await request<GroupSeasonStandings>(url, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setData(result);
        setError("");
      } catch (e) {
        if (controller.signal.aborted) return;
        if (e instanceof ConsumerError && ["FORBIDDEN", "AUTH_REQUIRED", "NOT_FOUND"].includes(e.code)) {
          setData(null);
          setError("Standings are unavailable. Check that you’re still a member of this group.");
        } else {
          setError("Couldn’t refresh season standings.");
        }
      } finally {
        pending = false;
        if (!controller.signal.aborted) setBusy(false);
      }
    };
    void load(true);
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 60_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [group.id, season, refresh]);

  const years = data ? [...new Set([...data.seasons, data.season, ...(season === null ? [] : [season])])].sort((a, b) => b - a) : [];
  return (
    <section className="md-hub season-standings" aria-label="Group season standings">
      <div className="md-topline">
        <span>{group.name}</span>
        <button className="button ghost small" onClick={onMatchdays}>View matchdays</button>
      </div>
      <header className="md-directory-hero">
        <div>
          <h2>Season standings</h2>
          <p>See who called it right across your group’s matchdays. Only shared picks on pools with a final Yes or No result count.</p>
        </div>
        {years.length > 0 && (
          <div className="season-toolbar">
            <Select ariaLabel="Season" value={season ?? data?.season} onChange={setSeason}
              options={years.map((year) => ({ value: year, label: String(year) }))} />
            <button className="button ghost" disabled={busy} onClick={() => setRefresh((n) => n + 1)}>Refresh</button>
          </div>
        )}
      </header>
      {error && (
        <div className="feed-feedback" role="status">
          <span>{error} {board && "Showing the last update."}</span>
          <button className="button small" disabled={busy} onClick={() => setRefresh((n) => n + 1)}>Retry</button>
        </div>
      )}
      <section className="md-section" aria-busy={busy} aria-label="Season results">
        {board ? (
          <>
            <div className="md-section-head">
              <div>
                <h3>{board.season} results</h3>
                <p>{board.matchdays} {board.matchdays === 1 ? "matchday" : "matchdays"} · {board.pools} scored {board.pools === 1 ? "pool" : "pools"}</p>
              </div>
            </div>
            {board.rows.length > 0 ? (
              <table className="season-table" aria-label={board.season + " standings"}>
                <thead><tr><th scope="col">Rank</th><th scope="col">Member</th><th scope="col">Correct</th><th scope="col">Accuracy</th></tr></thead>
                <tbody>
                  {board.rows.map((row) => (
                    <tr key={row.userId} data-viewer={row.userId === viewer ? "true" : undefined}>
                      <td>{row.rank}</td>
                      <th scope="row">
                        <div className="season-member">
                          <span className="md-avatar" aria-hidden="true">{initials(row.displayName)}</span>
                          <span>{row.displayName}{row.userId === viewer && <small> You</small>}</span>
                        </div>
                      </th>
                      <td>{row.correct}/{row.settled}</td>
                      <td><strong>{accuracy.format(row.correct / row.settled)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="md-empty">
                <strong>No scored picks this season yet.</strong>
                <p>Share a confirmed pick on a matchday before entries close. It counts here when the result is final.</p>
                <button className="button small" onClick={onMatchdays}>Open Matchdays</button>
              </div>
            )}
            <p className="season-rules small muted">Seasons run January to December in UTC, based on when the matchday starts. Accuracy ranks first, then number of scored picks. Members with both tied share a rank.</p>
          </>
        ) : busy && (
          <p className="small muted" role="status">Loading standings…</p>
        )}
      </section>
    </section>
  );
}
