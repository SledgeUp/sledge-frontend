"use client";

import { useCallback, useEffect, useState } from "react";
import { request, type GroupDetail } from "@vertigo/consumer-contracts";
import type {
  CompetitionStandings,
  GroupCompetition,
} from "../lib/matchday-competitions";
import type { Matchday } from "../lib/matchday";
import { SledgeSheet, errText, post } from "./sledge";
import "../app/matchday.css";

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const canHost = (g: GroupDetail) => g.role === "owner" || g.role === "host";
type Editor = { name: string; description: string; roomIds: string[] };

function CompetitionEditor({
  group,
  existing,
  onClose,
  onSaved,
}: {
  group: GroupDetail;
  existing?: GroupCompetition;
  onClose: () => void;
  onSaved: (id: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Editor>({
    name: existing?.name ?? "",
    description: existing?.description ?? "",
    roomIds: existing?.rounds.map((r) => r.roomId) ?? [],
  });
  const [days, setDays] = useState<Matchday[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    void request<Matchday[]>("/groups/" + group.id + "/matchdays", {
      signal: ctrl.signal,
    })
      .then((data) => {
        if (!ctrl.signal.aborted) setDays(data);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setError(errText(e));
      });
    return () => ctrl.abort();
  }, [group.id]);
  const save = async () => {
    if (busy || draft.name.trim().length < 3) return;
    setError("");
    setBusy(true);
    try {
      const path = "/groups/" + group.id + "/matchday-competitions";
      const result = existing
        ? await request<{ id: string }>(path + "/" + existing.id, {
            method: "PATCH",
            body: JSON.stringify({ ...draft, version: existing.version }),
          })
        : await post<{ id: string }>(path, draft);
      await onSaved(result.id);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const rounds = new Map(
    existing?.rounds.map((day) => [day.roomId, day]) ?? [],
  );
  for (const day of days ?? []) rounds.set(day.roomId, day);
  return (
    <SledgeSheet
      title={existing ? "Edit competition" : "New competition"}
      error={error}
      busy={busy}
      onClose={onClose}
    >
      <form
        className="md-editor"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="field">
          <span>Name</span>
          <input
            value={draft.name}
            maxLength={80}
            minLength={3}
            required
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <label className="field">
          <span>Description</span>
          <textarea
            value={draft.description}
            maxLength={500}
            onChange={(e) =>
              setDraft({ ...draft, description: e.target.value })
            }
          />
        </label>
        <fieldset className="md-pick-list">
          <legend>Matchdays in this competition</legend>
          {!days && !error && (
            <p className="small muted" role="status">
              Loading matchdays…
            </p>
          )}
          {days?.length === 0 && rounds.size === 0 && (
            <p className="small muted">
              You can add matchdays when scheduling a recurring template or
              later from this editor.
            </p>
          )}
          {[...rounds.values()].map((day) => (
            <label className="md-option-row" key={day.roomId}>
              <input
                type="checkbox"
                checked={draft.roomIds.includes(day.roomId)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    roomIds: e.target.checked
                      ? [...draft.roomIds, day.roomId]
                      : draft.roomIds.filter((id) => id !== day.roomId),
                  })
                }
              />
              <span>
                <b>{day.name}</b>
                <small>{dateTime(day.startsAt)}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <button
          className="button primary"
          disabled={busy || draft.name.trim().length < 3}
        >
          {existing ? "Save competition" : "Create competition"}
        </button>
      </form>
    </SledgeSheet>
  );
}
export function GroupCompetitions({
  group,
  viewer,
  onRoom,
  onMatchdays,
}: {
  group: GroupDetail;
  viewer: string;
  onRoom: (id: string) => void;
  onMatchdays: () => void;
}) {
  const [rows, setRows] = useState<GroupCompetition[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState<"new" | "edit" | null>(null);
  const [error, setError] = useState("");
  const [scores, setScores] = useState<{
    id: string;
    data: CompetitionStandings;
  } | null>(null);
  const [scoreError, setScoreError] = useState("");
  const [retry, setRetry] = useState(0);
  const path = "/groups/" + group.id + "/matchday-competitions";
  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const data = await request<GroupCompetition[]>(path, { signal });
        if (signal?.aborted) return;
        setRows(data);
        setSelected((id) =>
          data.some((row) => row.id === id) ? id : (data[0]?.id ?? null),
        );
        setError("");
      } catch (e) {
        if (!signal?.aborted) setError(errText(e));
      }
    },
    [path],
  );
  useEffect(() => {
    const ctrl = new AbortController();
    void load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);
  const active = rows?.find((row) => row.id === selected);
  useEffect(() => {
    if (!selected) return;
    const ctrl = new AbortController();
    setScoreError("");
    void request<CompetitionStandings>(path + "/" + selected + "/standings", {
      signal: ctrl.signal,
    })
      .then((data) => {
        if (!ctrl.signal.aborted) setScores({ id: selected, data });
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setScoreError(errText(e));
      });
    return () => ctrl.abort();
  }, [path, selected, active?.version, retry]);
  const board = scores?.id === selected ? scores.data : null;
  return (
    <section className="md-hub" aria-label="Group competitions">
      <header className="md-directory-hero">
        <div>
          <h2>Group competitions</h2>
          <p>
            Give a series of matchdays its own leaderboard. Final results score
            the shared picks.
          </p>
        </div>
        <div className="actions">
          <button className="button" onClick={onMatchdays}>
            View matchdays
          </button>
          {canHost(group) && (
            <button className="button primary" onClick={() => setEditor("new")}>
              New competition
            </button>
          )}
        </div>
      </header>
      {error && (
        <div className="feed-feedback" role="alert">
          {error}
          <button className="button small" onClick={() => void load()}>
            Retry
          </button>
        </div>
      )}
      {!rows && !error && (
        <p className="muted" role="status">
          Loading competitions…
        </p>
      )}
      {rows?.length === 0 && (
        <div className="md-empty">
          <b>No competitions yet</b>
          <p>
            {canHost(group)
              ? "Create a competition and add upcoming matchdays."
              : "Your group’s competitions will appear here."}
          </p>
        </div>
      )}
      {!!rows?.length && (
        <nav className="md-tabs" aria-label="Choose a competition">
          {rows.map((row) => (
            <button
              className="button ghost"
              aria-pressed={selected === row.id}
              key={row.id}
              onClick={() => setSelected(row.id)}
            >
              {row.name}
            </button>
          ))}
        </nav>
      )}
      {active && (
        <div className="md-section">
          <div className="md-section-head">
            <div>
              <h3>{active.name}</h3>
              {active.description && <p>{active.description}</p>}
            </div>
            {canHost(group) && (
              <button className="button" onClick={() => setEditor("edit")}>
                Edit competition
              </button>
            )}
          </div>
          <div className="md-results-grid">
            <div>
              <h4>Matchdays</h4>
              {active.rounds.length ? (
                active.rounds.map((day) => (
                  <button
                    className="md-flow-row"
                    key={day.roomId}
                    onClick={() => onRoom(day.roomId)}
                  >
                    <b>{day.name}</b>
                    <small>{dateTime(day.startsAt)}</small>
                  </button>
                ))
              ) : (
                <p className="small muted">No matchdays added yet.</p>
              )}
            </div>
            <div>
              <h4>Competition standings</h4>
              {!board && !scoreError && (
                <p className="small muted" role="status">
                  Loading standings…
                </p>
              )}
              {scoreError && (
                <div className="feed-feedback" role="status">
                  {scoreError}
                  <button
                    className="button small"
                    onClick={() => setRetry((n) => n + 1)}
                  >
                    Retry
                  </button>
                </div>
              )}
              {board && board.rows.length === 0 && (
                <p className="small muted">
                  Standings appear once opted-in picks have final results.
                </p>
              )}
              {board?.rows.map((row) => (
                <div className="md-flow-row" key={row.userId}>
                  <b>
                    {row.rank}.{" "}
                    {row.userId === viewer ? "You" : row.displayName}
                  </b>
                  <span>
                    {row.correct}/{row.settled} ·{" "}
                    {Math.round((100 * row.correct) / row.settled)}%
                  </span>
                </div>
              ))}
              <p className="small muted">
                Accuracy ranks first. More scored picks break ties.
              </p>
            </div>
          </div>
        </div>
      )}
      {editor && canHost(group) && (
        <CompetitionEditor
          group={group}
          existing={editor === "edit" ? active : undefined}
          onClose={() => setEditor(null)}
          onSaved={async (id) => {
            await load();
            setSelected(id);
            setRetry((n) => n + 1);
            setEditor(null);
          }}
        />
      )}
    </section>
  );
}
