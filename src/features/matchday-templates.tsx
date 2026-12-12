"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "@vertigo/consumer-contracts";
import type { Matchday } from "../lib/matchday";
import type { GroupCompetition } from "../lib/matchday-competitions";
import type { MatchdayTemplate } from "../lib/community";
import { SledgeSheet, post, errText } from "./sledge";
import { Select } from "./select";
import "../app/community.css";

type Draft = Omit<MatchdayTemplate, "id">;
const empty: Draft = { name: "", description: "", sport: "football" };
const localTime = (d: Date) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
const readable = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export function MatchdayTemplates({
  groupId,
  days,
  source,
  onScheduled,
  onClose,
}: {
  groupId: string;
  days: Matchday[];
  source?: Matchday;
  onScheduled: () => Promise<void>;
  onClose: () => void;
}) {
  const root = "/groups/" + groupId + "/matchday-templates";
  const [rows, setRows] = useState<MatchdayTemplate[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(
    source
      ? {
          name: source.name,
          description: source.description,
          sport: source.sport,
        }
      : null,
  );
  const [schedule, setSchedule] = useState<MatchdayTemplate | null>(null);
  const [competitions,setCompetitions]=useState<GroupCompetition[]>([]);
  const [competitionId,setCompetitionId]=useState("");
  useEffect(()=>{
    if(!schedule)return;
    const controller=new AbortController();
    void request<GroupCompetition[]>("/groups/"+groupId+"/matchday-competitions",{signal:controller.signal})
      .then(rows=>{if(!controller.signal.aborted)setCompetitions(rows);}).catch(()=>{});
    return ()=>controller.abort();
  },[groupId,schedule]);

  const [first, setFirst] = useState(
    localTime(new Date(Date.now() + 86400000)),
  );
  const [weeks, setWeeks] = useState(1);
  const [count, setCount] = useState(4);
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const guard = useRef(false);
  const load = useCallback(async () => {
    try {
      setRows(await request<MatchdayTemplate[]>(root));
      setError("");
    } catch (e) {
      setError(errText(e));
    }
  }, [root]);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (fn: () => Promise<void>) => {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError(errText(e));
    } finally {
      guard.current = false;
      setBusy(false);
    }
  };
  const dates = () => {
    const start = new Date(first);
    if (!first || !Number.isFinite(start.getTime())) return [];
    return Array.from({ length: count }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i * weeks * 7);
      return d.toISOString();
    });
  };
  const times = dates();
  const future =
    times.length === count &&
    times.every(
      (t) =>
        Date.parse(t) > Date.now() &&
        Date.parse(t) <= Date.now() + 366 * 86400000,
    );
  return (
    <SledgeSheet
      title="Matchday templates"
      onClose={onClose}
      error={error}
      busy={busy}
    >
      {notice && (
        <p className="sledge-notice" role="status">
          {notice}
        </p>
      )}
      {!rows && !error && (
        <p className="muted" role="status">
          Loading templates…
        </p>
      )}
      {!rows && error && (
        <button className="button small" onClick={() => void load()}>
          Retry
        </button>
      )}
      {rows && (
        <>
          {!draft && !schedule && (
            <>
              <p className="small muted">
                Save a matchday format and schedule it again for your group. Add
                pools, parlays and fixtures to each new matchday.
              </p>
              <div className="template-list">
                {rows.map((row) => (
                  <article key={row.id} className="template-row">
                    <div>
                      <b>{row.name}</b>
                      <small>{row.sport}</small>
                      {row.description && <p>{row.description}</p>}
                    </div>
                    {remove === row.id ? (
                      <div className="actions">
                        <button
                          className="button small"
                          disabled={busy}
                          onClick={() =>
                            void act(async () => {
                              await post(root + "/" + row.id + "/delete");
                              setRemove(null);
                              await load();
                              setNotice("Template removed.");
                            })
                          }
                        >
                          Confirm removal
                        </button>
                        <button
                          className="button small ghost"
                          onClick={() => setRemove(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="actions">
                        <button
                          className="button small"
                          onClick={() => {
                            setCompetitionId("");setSchedule(row);
                            setError("");
                          }}
                        >
                          Schedule
                        </button>
                        <button
                          className="button small ghost"
                          onClick={() => setRemove(row.id)}
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
              {!rows.length && (
                <p className="small muted">No templates saved yet.</p>
              )}
              <button
                className="button primary"
                onClick={() => {
                  setDraft({ ...empty });
                  setError("");
                }}
              >
                New template
              </button>
            </>
          )}
          {draft && (
            <form
              className="md-editor"
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  await post(root, draft);
                  setDraft(null);
                  await load();
                  setNotice("Template saved.");
                });
              }}
            >
              <h3>Save a template</h3>
              {!source && days.length > 0 && (
                <label className="field">
                  <span>Copy an existing matchday</span>
                  <Select
                    ariaLabel="Copy an existing matchday"
                    placeholder="Choose a matchday"
                    options={days.map((d) => ({
                      value: d.roomId,
                      label: d.name + " · " + readable(d.startsAt),
                    }))}
                    onChange={(id) => {
                      const d = days.find((day) => day.roomId === id);
                      if (d)
                        setDraft({
                          name: d.name,
                          description: d.description,
                          sport: d.sport,
                        });
                    }}
                  />
                </label>
              )}
              <label className="field">
                <span>Template name</span>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Description</span>
                <textarea
                  maxLength={500}
                  value={draft.description}
                  onChange={(e) =>
                    setDraft({ ...draft, description: e.target.value })
                  }
                />
              </label>
              <label className="field">
                <span>Sport or event type</span>
                <Select
                  ariaLabel="Template sport"
                  value={draft.sport}
                  onChange={(sport) => setDraft({ ...draft, sport })}
                  options={[
                    { value: "football", label: "Football" },
                    { value: "cricket", label: "Cricket" },
                    { value: "other", label: "Other" },
                  ]}
                />
              </label>
              <div className="actions">
                <button
                  className="button primary"
                  disabled={busy || draft.name.trim().length < 2}
                >
                  Save template
                </button>
                <button
                  type="button"
                  className="button ghost"
                  disabled={busy}
                  onClick={() => setDraft(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
          {schedule && (
            <form
              className="md-editor"
              onSubmit={(e) => {
                e.preventDefault();
                if (!future) return;
                void act(async () => {
                  const result = await post<{ roomIds: string[] }>(
                    root + "/" + schedule.id + "/schedule",
                    { startsAt: times, ...(competitionId ? {competitionId} : {}) },
                  );
                  setSchedule(null);
                  setNotice(result.roomIds.length + " matchdays scheduled.");
                  await onScheduled();
                });
              }}
            >
              <h3>Schedule {schedule.name}</h3>
              <label className="field">
                <span>First matchday</span>
                <input
                  type="datetime-local"
                  required
                  value={first}
                  onChange={(e) => setFirst(e.target.value)}
                />
              </label>
              <div className="md-form-grid">
                <label className="field">
                  <span>Repeat</span>
                  <Select
                    ariaLabel="Repeat"
                    options={[
                      { value: 1, label: "Every week" },
                      { value: 2, label: "Every two weeks" },
                      { value: 4, label: "Every four weeks" },
                    ]}
                    value={weeks}
                    onChange={setWeeks}
                  />
                </label>
                <label className="field">
                  <span>Occurrences</span>
                  <Select
                    ariaLabel="Occurrences"
                    options={[1, 2, 3, 4, 5, 6, 7, 8].map((value) => ({
                      value,
                      label: String(value),
                    }))}
                    value={count}
                    onChange={setCount}
                  />
                </label>
              </div>
              {competitions.length>0&&<label className="field"><span>Add this series to a competition</span>
                <Select ariaLabel="Competition for these matchdays" value={competitionId} onChange={setCompetitionId}
                  options={[{value:"",label:"No competition"},...competitions.map(c=>({value:c.id,label:c.name}))]}/>
              </label>}
              <ol className="template-dates">
                {times.map((t) => (
                  <li key={t}>{readable(t)}</li>
                ))}
              </ol>
              <p className="small muted">
                Each date creates a new room with the saved name, description
                and sport. Pick the actual fixture and predictions for each one.
              </p>
              <div className="actions">
                <button className="button primary" disabled={busy || !future}>
                  {busy
                    ? "Scheduling…"
                    : "Schedule " +
                      count +
                      " matchday" +
                      (count === 1 ? "" : "s")}
                </button>
                <button
                  type="button"
                  className="button ghost"
                  disabled={busy}
                  onClick={() => setSchedule(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </SledgeSheet>
  );
}
