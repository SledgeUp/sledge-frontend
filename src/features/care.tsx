"use client";
import { PilotFunnelPanel } from "./pilot-funnels";
import { Select } from "./select";
import { OperationsDashboard } from "./operations-dashboard";
import type { AccountSection } from "./account-settings";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  request,
  type CareCase,
  type CareCaseInput,
  type CarePreferencesInput,
  type CareSettings,
  type AnalyticsSummary,
  type GroupModerationRecord,
  type GroupDetail,
  type Profile,
  type OpsDispute,
} from "@vertigo/consumer-contracts";
const post = <T,>(path: string, data: unknown) =>
  request<T>(path, { method: "POST", body: JSON.stringify(data) });
const patch = <T,>(path: string, data: unknown) =>
  request<T>(path, { method: "PATCH", body: JSON.stringify(data) });
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Request failed. Try again.";
const statusLabel: Record<CareCase["status"], string> = {
  received: "Received",
  "in-review": "In review",
  resolved: "Resolved",
  cancelled: "Withdrawn",
};
const caseLabel: Record<CareCase["kind"], string> = {
  support: "Support",
  report: "Report",
  closure: "Account deletion request",
};
function useTask() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const pending = useRef(false),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const run = (fn: () => Promise<void>, message?: string) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    void fn()
      .then(() => {
        if (alive.current && message) setNotice(message);
      })
      .catch((e) => {
        if (alive.current) setError(errorText(e));
      })
      .finally(() => {
        pending.current = false;
        if (alive.current) setBusy(false);
      });
  };
  return { busy, error, notice, run };
}
function Feedback({
  error,
  notice,
  busy,
}: {
  error: string;
  notice: string;
  busy: boolean;
}) {
  return (
    <>
      {error && (
        <p className="sheet-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="practice-success" role="status">
          {notice}
        </p>
      )}
      {busy && (
        <p className="muted small" role="status">
          Updating…
        </p>
      )}
    </>
  );
}
type Target = {
  type: CareCaseInput["targetType"];
  id: string | null;
  groupId: string | null;
  label: string;
};
export function CaseComposer({
  target,
  kind = "report",
  title,
  onCreated,
}: {
  target: Target;
  kind?: "report" | "support";
  title?: string;
  onCreated?: () => void;
}) {
  const task = useTask(),
    [details, setDetails] = useState(""),
    [category, setCategory] = useState<CareCaseInput["category"]>(
      kind === "support" ? "account" : "abuse",
    ),
    [shareWithHost, setShareWithHost] = useState(false),
    [created, setCreated] = useState<CareCase | null>(null);
  const requestId = useRef<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    task.run(async () => {
      const result = await post<CareCase>("/care/cases", {
        requestId:
          requestId.current ?? (requestId.current = crypto.randomUUID()),
        kind,
        category: target.type === "receipt" ? "receipt" : category,
        targetType: target.type,
        targetId: target.id,
        groupId: target.groupId,
        details,
        shareWithHost,
      });
      setCreated(result);
      setDetails("");
      requestId.current = null;
      onCreated?.();
    }, "Request received.");
  };
  return (
    <details className="care-disclosure">
      <summary>
        {title ?? (kind === "support" ? "Get help" : "Report a concern")}
      </summary>
      <p className="small muted">
        About: {target.label}. Do not include passwords, private keys, recovery
        phrases or other sensitive credentials.
      </p>
      {created ? (
        <div className="care-confirm">
          <b>{caseLabel[created.kind]} received</b>
          <p className="small">
            Reference {created.id.slice(0, 8)}. Follow updates in Account →
            Support requests.
          </p>
          <button className="button small" onClick={() => setCreated(null)}>
            Write another request
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="care-form">
          {target.type !== "receipt" && (
            <label className="field">
              <span>Topic</span>
              <Select
                value={category}
                onChange={(v) => setCategory(v as typeof category)}
                options={(kind === "report"
                  ? ["abuse", "spam", "misleading", "result", "other"]
                  : ["account", "access", "result", "receipt", "other"]
                ).map((c) => ({ value: c, label: c.charAt(0).toUpperCase() + c.slice(1) }))}
              />
            </label>
          )}
          <label className="field">
            <span>What happened?</span>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              required
              minLength={10}
              maxLength={2000}
              rows={3}
              placeholder="Describe the issue and what you need."
            />
          </label>
          {kind === "report" && target.groupId && (
            <label className="parlay-check">
              <input
                type="checkbox"
                checked={shareWithHost}
                onChange={(e) => setShareWithHost(e.target.checked)}
              />{" "}
              Also share this report's wording and target with the group hosts.
              Your account ID is hidden from them; do not identify yourself in
              the text if you prefer anonymity.
            </label>
          )}
          <button
            className="button primary"
            disabled={task.busy || details.trim().length < 10}
          >
            {kind === "report" ? "Send report" : "Send support request"}
          </button>
        </form>
      )}
      <Feedback {...task} />
    </details>
  );
}
function CaseCard({
  item,
  scope,
  onChange,
}: {
  item: CareCase;
  scope: "reporter" | "host" | "operator";
  onChange: () => Promise<void>;
}) {
  const task = useTask(),
    [note, setNote] = useState(""),
    [type, setType] = useState<"in-review" | "resolved" | "cancelled">(
      scope === "reporter" ? "cancelled" : "in-review",
    );
  const open = item.status === "received" || item.status === "in-review";
  const path =
    scope === "reporter"
      ? "/care/cases/"
      : scope === "host"
        ? "/care/group-cases/"
        : "/care/operator/cases/";
  return (
    <details className="practice-receipt care-case">
      <summary>
        <div>
          <b>
            {caseLabel[item.kind]} · {item.category}
          </b>
          <small>
            #{item.id.slice(0, 8)} ·{" "}
            {new Date(item.createdAt).toLocaleDateString()}
          </small>
        </div>
        <span className="badge">{statusLabel[item.status]}</span>
      </summary>
      <p className="small muted">
        {item.targetType}
        {item.targetId ? " · " + item.targetId : ""}{" "}
        {item.shareWithHost ? " · Shared with group hosts" : ""}
      </p>
      {scope === "operator" && (
        <p className="small muted">Account: {item.ownerId}</p>
      )}
      <p className="care-text">{item.details}</p>
      {item.notes.map((n, i) => (
        <div key={i} className="care-note">
          <b>
            {statusLabel[n.status]} · {n.by}
          </b>
          <p className="care-text">{n.note}</p>
          <small>{new Date(n.createdAt).toLocaleString()}</small>
        </div>
      ))}
      {open && (
        <form
          className="care-form"
          onSubmit={(e) => {
            e.preventDefault();
            task.run(async () => {
              await post(path + item.id + "/actions", {
                version: item.version,
                status: type,
                note,
              });
              setNote("");
              await onChange();
            }, "Request updated.");
          }}
        >
          {scope !== "reporter" && (
            <label className="field">
              <span>Update status</span>
              <Select
                value={type}
                onChange={(v) => setType(v as typeof type)}
                options={[
                  { value: "in-review", label: "In review" },
                  ...(item.kind !== "closure" && (scope === "operator" || item.status === "in-review")
                    ? [{ value: "resolved", label: "Resolved" }]
                    : []),
                ]}
              />
            </label>
          )}
          <label className="field">
            <span>
              {scope === "reporter"
                ? "Reason for withdrawing"
                : "Response / action taken"}
            </span>
            <textarea
              rows={2}
              required
              minLength={3}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button
            className="button small"
            disabled={task.busy || note.trim().length < 3}
          >
            {scope === "reporter" ? "Withdraw request" : "Save update"}
          </button>
          {item.kind === "closure" && scope !== "reporter" && (
            <p className="small muted">
              This does not delete an account. Final erasure is held until the
              identity and financial retention review.
            </p>
          )}
        </form>
      )}
      <Feedback {...task} />
    </details>
  );
}
export function Onboarding({
  profile,
  onGroup,
  onAccount,
  onExploreGroups,
}: {
  profile: Profile;
  onGroup: () => void;
  onAccount: () => void;
  onExploreGroups: () => void;
}) {
  const [prefs, setPrefs] = useState<CareSettings | null>(null),
    task = useTask();
  useEffect(() => {
    let active = true;
    void request<CareSettings>("/care/settings")
      .then((p) => {
        if (active) setPrefs(p);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile.id]);
  if (!prefs || prefs.onboardingDismissed) return null;
  const steps = [
    {
      title: "Set a display name",
      done: profile.displayName !== "New member",
      action: onAccount,
    },
    {
      title: "Start or join a group",
      done: prefs.hasGroup,
      action: prefs.hasGroup ? onExploreGroups : onGroup,
    },
    {
      title: "Invite friends",
      done: prefs.hasInvite,
      action: onExploreGroups,
    },
    {
      title: "Build a shared slip",
      done: prefs.hasDraft,
      action: onExploreGroups,
    },
  ];
  const completed = steps.filter((step) => step.done).length;
  if (completed === steps.length) return null;

  return (
    <section className="care-onboard" aria-label="Getting started">
      <details>
        <summary>
          <strong>Getting started</strong>
          <span>{completed} of {steps.length} complete</span>
        </summary>
        <ul className="onboard-steps">
          {steps.map((step) => (
            <li key={step.title}>
              {step.done ? (
                <span className="onboard-step"><span aria-label="Complete" role="img">✓</span>{step.title}</span>
              ) : (
                <button type="button" className="onboard-step" onClick={step.action}>
                  <span aria-hidden="true">○</span>{step.title}
                </button>
              )}
            </li>
          ))}
        </ul>
      </details>
      <button type="button" className="onboard-dismiss" aria-label="Dismiss getting started" disabled={task.busy}
        onClick={() => task.run(async () => {
          setPrefs(await patch<CareSettings>("/care/settings", { onboardingDismissed: true }));
        })}>×</button>
      <Feedback {...task} />
    </section>
  );
}
export function GroupCare({
  group,
  profile,
}: {
  group: GroupDetail;
  profile: Profile;
}) {
  const task = useTask(),
    [queue, setQueue] = useState<{
      cases: CareCase[];
      audit: GroupModerationRecord[];
    } | null>(null),
    [member, setMember] = useState("");
  const manager = group.role === "owner" || group.role === "host";
  const refresh = async () =>
    setQueue(await request("/care/groups/" + group.id));
  return (
    <section className="subsection care-group">
      <div className="spread">
        <h3>Safety & moderation</h3>
        <span className="badge">Private reporting</span>
      </div>
      <CaseComposer
        target={{
          type: "group",
          id: group.id,
          groupId: group.id,
          label: group.name,
        }}
        title="Report this group"
      />
      {group.role && group.members.some((m) => m.userId !== profile.id) && (
        <div className="care-form">
          <label className="field">
            <span>Report a member</span>
            <Select
              value={member || null}
              onChange={setMember}
              placeholder="Choose member"
              options={group.members
                .filter((m) => m.userId !== profile.id)
                .map((m) => ({ value: m.userId, label: m.displayName }))}
            />
          </label>
          {member && (
            <CaseComposer
              key={member}
              target={{
                type: "member",
                id: member,
                groupId: group.id,
                label:
                  group.members.find((m) => m.userId === member)?.displayName ??
                  "Group member",
              }}
              title="Write member report"
            />
          )}
        </div>
      )}
      {manager && (
        <details
          className="care-disclosure"
          onToggle={(e) => {
            if (e.currentTarget.open && !queue) task.run(refresh);
          }}
        >
          <summary>Host moderation queue</summary>
          <p className="small muted">
            Only explicitly shared reports appear here. Resolution means a
            report was handled, not an event result or financial override.
          </p>
          <button
            className="button small"
            disabled={task.busy}
            onClick={() => task.run(refresh)}
          >
            Refresh queue
          </button>
          {queue && (
            <>
              <h4>
                Reports ·{" "}
                {
                  queue.cases.filter(
                    (c) => c.status === "received" || c.status === "in-review",
                  ).length
                }{" "}
                open
              </h4>
              {queue.cases.length ? (
                queue.cases.map((c) => (
                  <CaseCard
                    key={c.id}
                    item={c}
                    scope="host"
                    onChange={refresh}
                  />
                ))
              ) : (
                <p className="muted small">No shared reports.</p>
              )}
              <h4>Membership & invite action history</h4>
              {queue.audit.length ? (
                queue.audit.map((a) => (
                  <div className="care-note" key={a.id}>
                    <b>{a.action.replaceAll("-", " ")}</b>
                    <p>{a.reason}</p>
                    <small>
                      {new Date(a.createdAt).toLocaleString()} · target{" "}
                      {a.targetId.slice(0, 8)}
                    </small>
                  </div>
                ))
              ) : (
                <p className="small muted">No moderation actions yet.</p>
              )}
            </>
          )}
          <Feedback {...task} />
        </details>
      )}
    </section>
  );
}
/** Operators settle disputed (or stalled) markets with the Sledge arbiter key, after reading the
 *  evidence and every objection. Each decision is recorded and posted to the group. */
function DisputesPanel() {
  const task = useTask(),
    [items, setItems] = useState<OpsDispute[] | null>(null),
    [notes, setNotes] = useState<Record<string, string>>({});
  const refresh = async () => setItems(await request<OpsDispute[]>("/ops/disputes"));
  useEffect(() => {
    task.run(refresh);
  }, []);
  const decide = (d: OpsDispute, choice: string) =>
    task.run(async () => {
      const note = (notes[d.id] ?? "").trim();
      if (note.length < 3) throw new Error("Write a short note explaining the decision.");
      if (d.kind === "pool") await post(`/ops/pools/${d.id}/arbitrate`, { outcome: choice, note });
      else await post(`/ops/parlays/${d.id}/arbitrate`, { decision: choice, note });
      await refresh();
    }, "Decision sent to Solana and posted to the group.");
  const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <section className="panel care-panel care-wide">
      <div className="spread">
        <div>
          <p className="eyebrow">Sledge arbiter</p>
          <h2>Disputes</h2>
        </div>
        <button className="button small" disabled={task.busy} onClick={() => task.run(refresh)}>
          Refresh
        </button>
      </div>
      <p className="muted">
        Disputed markets, and closed markets nobody has resolved. Read the evidence and every objection, then decide. Decisions are signed with the arbiter key on Solana.
      </p>
      <Feedback error={task.error} notice={task.notice} busy={task.busy} />
      {items && !items.length && <p className="muted small">Nothing to decide right now.</p>}
      <div className="ops-disputes">
        {(items ?? []).map((d) => {
          const choices: { value: string; label: string }[] =
            d.kind === "parlay"
              ? [
                  { value: "uphold", label: "Uphold results" },
                  { value: "void", label: "Void every leg" },
                ]
              : [
                  ...(d.proposed ? [{ value: d.proposed, label: `Uphold ${d.proposed.toUpperCase()}` }] : []),
                  ...(["yes", "no", "void"] as const).filter((o) => o !== d.proposed).map((o) => ({ value: o, label: o === "void" ? "Void (refund all)" : o.toUpperCase() })),
                ];
          return (
            <article key={d.kind + d.id} className="ops-dispute">
              <header>
                <div>
                  <b>{d.question}</b>
                  <p className="small muted">
                    {d.groupName} · {d.kind === "pool" ? (d.auto ? "auto-resolved pool" : "creator-resolved pool") : "parlay"} · closed {when(d.closeAt)} · refunds after {when(d.resolveBy)}
                  </p>
                </div>
                <span className={"ops-state " + d.state}>{d.state}</span>
              </header>
              <p className="small">
                Proposed: <b>{d.proposed ? d.proposed.toUpperCase() : "nothing yet"}</b> · {d.people} {d.people === 1 ? "person" : "people"} ·{" "}
                <a href={d.explorerUrl} target="_blank" rel="noopener noreferrer">
                  On-chain ↗
                </a>
              </p>
              {d.resolution?.evidence && (
                <details>
                  <summary className="small">
                    Evidence from {d.resolution.source} · SHA-256 {d.resolution.evidenceHash?.slice(0, 12)}…
                  </summary>
                  <pre className="ops-evidence">{JSON.stringify(d.resolution.evidence, null, 2)}</pre>
                </details>
              )}
              {d.events.length > 0 && (
                <ul className="small">
                  {d.events.map((e, i) => (
                    <li key={i}>
                      {when(e.createdAt)} · {e.kind}
                      {e.userName ? ` by ${e.userName}` : ""}
                      {e.outcome ? ` · ${e.outcome.toUpperCase()}` : ""}
                      {e.reason ? ` · “${e.reason}”` : ""}
                      {e.note ? ` · ${e.note}` : ""}
                    </li>
                  ))}
                </ul>
              )}
              <label className="field">
                <span>Decision note (posted to the group)</span>
                <input value={notes[d.id] ?? ""} maxLength={500} placeholder="e.g. Official table shows Arsenal 2nd; objection upheld." onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))} />
              </label>
              <div className="actions">
                {choices.map((c) => (
                  <button key={c.value} className={"button small" + (c.value === d.proposed || c.value === "uphold" ? " primary" : "")} disabled={task.busy} onClick={() => decide(d, c.value)}>
                    {c.label}
                  </button>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function OperatorPanel() {
  const task = useTask(),
    [queue, setQueue] = useState<{
      cases: CareCase[];
      analytics: AnalyticsSummary;
    } | null>(null),
    [userId, setUserId] = useState(""),
    [cohort, setCohort] = useState<"pilot" | "internal" | "none">("pilot");
  const refresh = async () => setQueue(await request("/care/operator"));
  useEffect(() => {
    task.run(refresh);
  }, []);
  return (
    <section className="panel care-panel care-wide">
      <div className="spread">
        <div>
          <p className="eyebrow">Operator workspace</p>
          <h2>Support & pilot metrics</h2>
        </div>
        <button
          className="button small"
          disabled={task.busy}
          onClick={() => task.run(refresh)}
        >
          Refresh
        </button>
      </div>
      <p className="muted">
        Authorized support triage only. No balance edits, forced payouts or
        financial overrides.
      </p>
      {queue && (
        <>
          <div className="care-stat-grid">
            <div>
              <b>
                {
                  queue.cases.filter((c) =>
                    ["received", "in-review"].includes(c.status),
                  ).length
                }
              </b>
              <span>Open requests (latest 200)</span>
            </div>
            <div>
              <b>{queue.analytics.enrolled}</b>
              <span>Enrolled pilot members</span>
            </div>
            <div>
              <b>{queue.analytics.consented}</b>
              <span>Opted in</span>
            </div>
          </div>
          <h3>Pilot cohort</h3>
          <p className="small muted">
            Enroll only recruited pilot testers who agree to participate.
            Internal accounts and non-consenting members do not count. Analytics
            is {queue.analytics.enabled ? "enabled" : "disabled"} in this
            environment.
          </p>
          <form
            className="care-form"
            onSubmit={(e) => {
              e.preventDefault();
              task.run(async () => {
                await post("/care/operator/cohort", {
                  userId: userId.trim(),
                  cohort,
                });
                setUserId("");
                await refresh();
              }, "Cohort updated.");
            }}
          >
            <label className="field">
              <span>Consumer account ID</span>
              <input
                required
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="UUID from Account"
              />
            </label>
            <label className="field">
              <span>Cohort</span>
              <Select
                value={cohort}
                onChange={(v) => setCohort(v as typeof cohort)}
                options={[
                  { value: "pilot", label: "Recruited pilot" },
                  { value: "internal", label: "Internal / QA" },
                  { value: "none", label: "Remove cohort" },
                ]}
              />
            </label>
            <button className="button" disabled={task.busy}>
              Assign cohort
            </button>
          </form>
          <PilotFunnelPanel/>
          <h3>Measured actions</h3>
          <p className="small muted">
            Event counts and distinct participating accounts, not revenue.
            Authoritative economics appear only after the funding/provider
            adapter emits verified facts.
          </p>
          {queue.analytics.counts.length ? (
            <div
              className="care-table"
              role="region"
              aria-label="Pilot activity metrics"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Source / mode</th>
                    <th>Events</th>
                    <th>Users</th>
                  </tr>
                </thead>
                <tbody>
                  {queue.analytics.counts.map((c) => (
                    <tr key={c.event + c.mode + c.provenance}>
                      <td>{c.event.replaceAll("_", " ")}</td>
                      <td>
                        {c.provenance} / {c.mode}
                      </td>
                      <td>{c.events}</td>
                      <td>{c.users}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="callout small">
              No eligible measured actions yet. Practice quotes, fills,
              settlements and seeded activity are excluded.
            </p>
          )}
          <h3>Support queue</h3>
          {queue.cases.length ? (
            queue.cases.map((c) => (
              <CaseCard
                key={c.id}
                item={c}
                scope="operator"
                onChange={refresh}
              />
            ))
          ) : (
            <p className="muted">No requests yet.</p>
          )}
        </>
      )}
      <Feedback {...task} />
    </section>
  );
}
export function CareAccount({ profile, section, onOperatorChange }: {
  profile: Profile; section: AccountSection; onOperatorChange: (operator: boolean) => void;
}) {
  const task = useTask(),
    [prefs, setPrefs] = useState<CareSettings | null>(null),
    [cases, setCases] = useState<CareCase[]>([]),
    [confirm, setConfirm] = useState("");
  const closureRequestId = useRef<string | null>(null);
  const refresh = async () => {
    const [p, c] = await Promise.all([
      request<CareSettings>("/care/settings"),
      request<CareCase[]>("/care/cases"),
    ]);
    setPrefs(p);
    setCases(c);
    onOperatorChange(!!p.operator);
  };
  useEffect(() => {
    task.run(refresh);
  }, [profile.id]);
  const preference = (p: CarePreferencesInput) =>
    task.run(
      async () => setPrefs(await patch<CareSettings>("/care/settings", p)),
      "Preference saved.",
    );
  const download = () =>
    task.run(async () => {
      const data = await request<unknown>("/care/export");
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "sledge-personal-data.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "Your consumer data export is ready.");
  return (
    <>
      <section className="account-section care-panel" hidden={section !== "preferences"}>
        <div className="spread">
          <div>
            <h2>Privacy & preferences</h2>
          </div>
          <button
            className="button small"
            disabled={task.busy}
            onClick={() => task.run(refresh)}
          >
            Refresh
          </button>
        </div>
        <p className="small muted">
          Account reference: <code>{profile.id}</code>
        </p>
        {prefs ? (
          <div className="care-preferences">
            <label className="parlay-check">
              <input
                type="checkbox"
                checked={prefs.notifications}
                disabled={task.busy}
                onChange={(e) =>
                  preference({ notifications: e.target.checked })
                }
              />{" "}
              Receive in-app notifications
            </label>
            <label className="parlay-check">
              <input
                type="checkbox"
                checked={prefs.analyticsConsent}
                disabled={task.busy}
                onChange={(e) =>
                  preference({ analyticsConsent: e.target.checked })
                }
              />{" "}
              Allow aggregate pilot product measurements
            </label>
            <p className="small muted">
              Only explicitly enrolled pilot accounts count. No tracking pixels,
              prediction text, monetary amounts or practice settlement metrics.
              Turning off removes your stored pilot facts.
            </p>
            <button
              className="button small"
              disabled={task.busy}
              onClick={() => preference({ onboardingDismissed: false })}
            >
              Show getting started guide
            </button>
          </div>
        ) : (
          <p className="muted">Loading preferences…</p>
        )}
        <div className="care-divider">
          <h3>Export my data</h3>
          <p className="small muted">
            Download your own profile, social records, receipts, support
            requests and measurements. Other members' private data and login
            credentials are excluded.
          </p>
          <button className="button" disabled={task.busy} onClick={download}>
            Download personal data
          </button>
        </div>
        <details className="care-disclosure">
          <summary>Account recovery & deletion</summary>
          <p>
            Sign in using the same Google account or wallet you originally used.
            Never send anyone your wallet recovery phrase. If you can no longer
            access your original login, contact support with your previous
            account reference; support does not bypass ownership verification.
          </p>
          <p className="small muted">
            Request account deletion. Your request is retained for review;
            existing receipts, membership history and any unsettled commitments
            must be preserved until safely handled. No account is erased
            automatically. You can withdraw a pending request below.
          </p>
          {prefs?.closurePending ? (
            <p className="callout small">
              You have a pending deletion request in your support history.
            </p>
          ) : (
            <form
              className="care-form"
              onSubmit={(e) => {
                e.preventDefault();
                task.run(async () => {
                  await post("/care/cases", {
                    requestId:
                      closureRequestId.current ??
                      (closureRequestId.current = crypto.randomUUID()),
                    kind: "closure",
                    category: "deletion",
                    targetType: "account",
                    targetId: null,
                    groupId: null,
                    details:
                      "I request account deletion after the identity and record-retention review.",
                    shareWithHost: false,
                    confirmation: confirm,
                  });
                  setConfirm("");
                  closureRequestId.current = null;
                  await refresh();
                }, "Deletion request received; no records were erased.");
              }}
            >
              <label className="field">
                <span>Type REQUEST DELETION to confirm</span>
                <input
                  autoComplete="off"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="REQUEST DELETION"
                />
              </label>
              <button
                className="button"
                disabled={task.busy || confirm !== "REQUEST DELETION"}
              >
                Request account deletion
              </button>
            </form>
          )}
        </details>
        <Feedback {...task} />
      </section>
      <section className="account-section care-panel" hidden={section !== "support"}>
        <h2>Support requests</h2>
        <p className="muted">
          Ask for help or follow your submitted reports. Responses are private
          unless you explicitly shared the report with hosts.
        </p>
        <CaseComposer
          key={profile.id}
          kind="support"
          target={{
            type: "account",
            id: null,
            groupId: null,
            label: "Your account",
          }}
          title="Contact support"
          onCreated={() => task.run(refresh)}
        />
        {cases.length ? (
          cases.map((c) => (
            <CaseCard key={c.id} item={c} scope="reporter" onChange={refresh} />
          ))
        ) : (
          <p className="small muted">No requests yet.</p>
        )}
      </section>
      {prefs?.operator && section === "operator" && (
        <>
          <OperationsDashboard />
          <DisputesPanel />
          <OperatorPanel />
        </>
      )}
    </>
  );
}
