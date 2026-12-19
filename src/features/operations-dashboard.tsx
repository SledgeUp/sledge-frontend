"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  GroupDetail,
  HostQueue,
  HostQueueItem,
  HostQueueState,
  KeeperHealth,
  NetworkControls,
  OpsQueueItem,
  SettlementRecord,
  PayoutRecord,
} from "@vertigo/consumer-contracts";
import {
  operationsRequest,
  operationsDate,
  minorAmount,
  OperationsError,
} from "../lib/operations-api";
import "../app/operations.css";

const states: { id: HostQueueState; label: string }[] = [
  { id: "needs_result", label: "Needs result" },
  { id: "objection_window", label: "Objection window" },
  { id: "disputed", label: "Disputed" },
  { id: "awaiting_payout", label: "Awaiting payout" },
  { id: "complete", label: "Complete" },
];
const labelOf = (state: HostQueueState) =>
  states.find((s) => s.id === state)?.label ?? state;
const emptyReason = (error: unknown) =>
  error instanceof OperationsError && error.status === 404
    ? "Operations data is not available yet."
    : error instanceof Error
      ? error.message
      : "Unable to load operations.";
const toneOf = (state: HostQueueState) =>
  state === "complete"
    ? "good"
    : state === "disputed"
      ? "attention"
      : "waiting";

function useOperationsResource<T>(
  path: string | null,
  validate: (data: T) => boolean,
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!!path);
  const epoch = useRef(0);
  const missing = useRef(false);
  const refresh = useCallback(async () => {
    if (!path) return;
    const sequence = ++epoch.current;
    setLoading(true);
    try {
      const result = await operationsRequest<T>(path);
      if (!validate(result)) throw new Error("Operations data is unavailable.");
      if (sequence === epoch.current) {
        missing.current = false;
        setData(result);
        setError("");
      }
    } catch (e) {
      if (sequence === epoch.current) {
        missing.current = e instanceof OperationsError && e.status === 404;
        setError(emptyReason(e));
        setData(null);
      }
    } finally {
      if (sequence === epoch.current) setLoading(false);
    }
  }, [path, validate]);
  useEffect(() => {
    missing.current = false;
    setData(null);
    setError("");
    void refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden && !missing.current) void refresh();
    }, 15000);
    return () => {
      epoch.current++;
      window.clearInterval(timer);
    };
  }, [refresh]);
  return { data, error, loading, refresh, missing: missing.current };
}
const validHostQueue = (data: HostQueue) =>
  !!data &&
  Array.isArray(data.items) &&
  !!data.counts &&
  typeof data.asOf === "string";
const validKeeper = (data: KeeperHealth) =>
  !!data &&
  !!data.deployment &&
  !!data.overdue &&
  !!data.failures &&
  !!data.relayer;
const validQueue = (data: OpsQueueItem[]) =>
  Array.isArray(data) && data.every((i) => Array.isArray(i.settlements));
const validControl = (data: NetworkControls) =>
  !!data && typeof data.entriesPaused === "boolean";
const validSettlements = (data: PayoutRecord[]) =>
  Array.isArray(data) &&
  data.every(
    (s) =>
      typeof s.id === "string" &&
      !!s.reference &&
      typeof s.expected === "string" &&
      typeof s.mine === "boolean" &&
      typeof s.message === "string",
  );

function ResourceMessage({
  loading,
  error,
  refresh,
}: {
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
}) {
  return error ? (
    <div className="ops-message" role="alert">
      <span>{error}</span>
      <button className="button small" onClick={() => void refresh()}>
        Refresh
      </button>
    </div>
  ) : loading ? (
    <p className="ops-muted" role="status">
      Loading…
    </p>
  ) : null;
}

function QueueDetails({ item }: { item: HostQueueItem }) {
  const resolver =
    item.resolver === "you"
      ? "You"
      : item.resolver === "sledge"
        ? "Official data"
        : "Another group member";
  return (
    <>
      <div className="ops-meta">
        <span>Resolver: {resolver}</span>
        <span>
          {item.dueAt && item.dueAction
            ? ({void_and_refund: "Refund deadline", finalize: "Finalizes", proposal_stands: "Proposal stands after"}[item.dueAction]) + " · " + operationsDate(item.dueAt)
            : "Updated " + operationsDate(item.since)}
        </span>
        {!!item.objections && (
          <span>
            {item.objections} objection{item.objections !== 1 ? "s" : ""}
          </span>
        )}
      </div>
      {item.proposed && (
        <span className="ops-muted">
          Proposed: {item.proposed.toUpperCase()}
        </span>
      )}
      {item.delay && <p className="ops-delay">{item.delay.message}</p>}
      {item.payouts && (
        <div className="ops-payout-progress">
          <div className="ops-row">
            <span>
              {item.payouts.paid} of {item.payouts.due} payments
            </span>
            <strong>
              {minorAmount(item.payouts.amountPaid, item.reference.collateral)}{" "}
              / {minorAmount(item.payouts.amountDue, item.reference.collateral)}
            </strong>
          </div>
          {item.payouts.due > 0 && (
            <progress
              max={item.payouts.due}
              value={item.payouts.paid}
              aria-label="Payments completed"
            />
          )}
        </div>
      )}
    </>
  );
}

function QueueFilters({
  counts,
  value,
  onChange,
}: {
  counts: Record<HostQueueState, number>;
  value: HostQueueState | "all";
  onChange: (v: HostQueueState | "all") => void;
}) {
  return (
    <div className="ops-filters" role="group" aria-label="Filter by status">
      <button
        className="button small"
        aria-pressed={value === "all"}
        onClick={() => onChange("all")}
      >
        All <span>{Object.values(counts).reduce((a, b) => a + b, 0)}</span>
      </button>
      {states.map((s) => (
        <button
          key={s.id}
          className="button small"
          aria-pressed={value === s.id}
          onClick={() => onChange(s.id)}
        >
          {s.label} <span>{counts[s.id] ?? 0}</span>
        </button>
      ))}
    </div>
  );
}

export function HostDashboard({
  group,
  onOpen,
}: {
  group: GroupDetail;
  onOpen: (item: HostQueueItem) => void;
}) {
  const canHost = group.role === "owner" || group.role === "host";
  const { data, error, loading, refresh } = useOperationsResource<HostQueue>(
    canHost ? `/groups/${group.id}/host-queue` : null,
    validHostQueue,
  );
  const [search,setSearch]=useState("");
  const [filter, setFilter] = useState<HostQueueState | "all">("all");
  if (!canHost) return <p className="ops-muted">Host access is required.</p>;
  const items =
    data?.items.filter(
      (i) => i.groupId === group.id && (i.title+" "+i.id).toLowerCase().includes(search.trim().toLowerCase()) && (filter === "all" || i.state === filter),
    ) ?? [];
  return (
    <section className="ops-workspace" aria-label="Host dashboard">
      <header className="ops-heading group-page-heading">
        <div>
          <h2>Host dashboard</h2>
          <p>Track results, objections and payouts for {group.name}.</p>
        </div>
        <button
          className="button"
          disabled={loading}
          onClick={() => void refresh()}
        >
          Refresh
        </button>
      </header>
      <ResourceMessage
        loading={loading && !data}
        error={error}
        refresh={refresh}
      />
      {data && (
        <>
          <input type="search" aria-label="Search queue" placeholder="Search markets or references" value={search} onChange={e=>setSearch(e.target.value)}/>
          <QueueFilters
            counts={data.counts}
            value={filter}
            onChange={setFilter}
          />
          <p className="ops-muted small">Updated {operationsDate(data.asOf)}</p>
          {!items.length && (
            <div className="ops-empty">No markets in this state.</div>
          )}
          <div className="ops-queue">
            {items.map((item) => (
              <article
                key={item.kind + item.id}
                className="ops-panel ops-queue-card"
              >
                <div className="ops-row">
                  <div>
                    <small className="ops-muted">
                      {item.kind === "pool" ? "Pool" : "Parlay"}
                    </small>
                    <h3>{item.title}</h3>
                  </div>
                  <span className="ops-status" data-tone={toneOf(item.state)}>
                    {labelOf(item.state)}
                  </span>
                </div>
                <QueueDetails item={item} />
                <div className="ops-actions">
                  <button
                    className="button small primary"
                    onClick={() => onOpen(item)}
                  >
                    {item.canPropose ? "Open result controls" : "Open market"}
                  </button>
                  <a
                    className="button small ghost"
                    href={item.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    On-chain ↗
                  </a>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function SettlementLine({
  record,
  operator,
  onRetry,
  busy,
}: {
  record: SettlementRecord | PayoutRecord;
  operator?: boolean;
  onRetry?: (id: string, note: string) => Promise<void>;
  busy?: boolean;
}) {
  const [note, setNote] = useState("");
  const eligible = ["due", "retrying", "failed"].includes(record.status);
  return (
    <div className="ops-settlement">
      <div className="ops-row">
        <div>
          <strong>{record.kind === "refund" ? "Refund" : "Payout"}{"mine" in record ? (record.mine ? " · You" : " · Co-owner") : ""}{record.side ? ` · ${record.side.toUpperCase()}` : ""}</strong>
          <small className="ops-muted ops-address" title={record.recipient}>
            {record.recipient}
          </small>
        </div>
        <span
          className="ops-status"
          data-tone={
            record.status === "paid"
              ? "good"
              : record.status === "mismatch" || record.status === "failed"
                ? "attention"
                : "waiting"
          }
        >
          {record.status === "mismatch" ? "Under review" : record.status}
        </span>
      </div>
      <div className="ops-meta">
        <span>
          Expected {minorAmount(record.expected, record.reference.collateral)}
        </span>
        <span>
          Paid{" "}
          {record.paid === null
            ? "—"
            : minorAmount(record.paid, record.reference.collateral)}
        </span>
      </div>
      {record.paidAt && <time className="ops-muted" dateTime={record.paidAt}>Payment confirmed · {new Date(record.paidAt).toLocaleString()}</time>}
      {"message" in record && <p className="ops-muted">{record.message}</p>}
      {record.explorerUrl && (
        <a
          className="button small ghost"
          href={record.explorerUrl}
          target="_blank"
          rel="noreferrer"
        >
          View payment ↗
        </a>
      )}
      {operator && "attempts" in record && (
        <>
          <p className="ops-muted small">
            {record.attempts} attempts · {operationsDate(record.updatedAt)}
          </p>
          {record.lastError && <p className="ops-delay">{record.lastError}</p>}
          {eligible && onRetry && (
            <form
              className="ops-form-inline"
              onSubmit={(e) => {
                e.preventDefault();
                if (note.trim().length >= 3)
                  void onRetry(record.id, note.trim());
              }}
            >
              <label className="field">
                <span>Retry note</span>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  minLength={3}
                  maxLength={300}
                  required
                  disabled={busy}
                />
              </label>
              <button
                className="button small"
                type="submit"
                disabled={busy || note.trim().length < 3}
              >
                Retry settlement
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}

/** The personal settlement endpoint is part of the agreed additions to PR #10.
 * Older hosts may return 404. Existing receipt and on-chain views remain available. */
export function PersonalSettlements({
  resourceId,
  kind,
  ticket,
  network,
  recipients,
}: {
  resourceId?: string;
  kind?: "pool" | "parlay";
  ticket?: string;
  network?: string;
  recipients?: string[];
}) {
  const path = resourceId && kind ? `/${kind === "pool" ? "pools" : "parlays"}/${encodeURIComponent(resourceId)}/payouts` : "/account/payouts";
  const { data, refresh, loading, error, missing } = useOperationsResource<
    PayoutRecord[]
  >(path, validSettlements);
  const items =
    data?.filter(
      (r) =>
        (!resourceId || r.resourceId === resourceId) &&
        (resourceId || r.mine) &&
        (!ticket || r.reference.ticket === ticket) &&
        (!network || r.reference.network === network) &&
        (!recipients || recipients.includes(r.recipient)),
    ) ?? [];
  if (missing || (!items.length && !error)) return null;
  return (
    <section
      className="ops-panel ops-settlements"
      aria-label="Settlement receipts"
    >
      <div className="ops-row">
        <h3>Settlement receipts</h3>
        <button
          className="button small"
          disabled={loading}
          onClick={() => void refresh()}
        >
          Refresh
        </button>
      </div>
      <ResourceMessage
        loading={loading && !data}
        error={error}
        refresh={refresh}
      />
      {items.map((record) => (
        <div key={record.id}>{!resourceId && <h4>{record.title}</h4>}<SettlementLine record={record} /></div>
      ))}
    </section>
  );
}

export function OperationsDashboard() {
  const health = useOperationsResource<KeeperHealth>(
    "/ops/keeper",
    validKeeper,
  );
  const queue = useOperationsResource<OpsQueueItem[]>("/ops/queue", validQueue);
  const control = useOperationsResource<NetworkControls>(
    health.data ? `/ops/networks/${health.data.network}/controls` : null,
    validControl,
  );
  const [search,setSearch]=useState("");
  const [filter, setFilter] = useState<HostQueueState | "all">("all");
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const guard = useRef(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const refreshAll = () =>
    Promise.all([health.refresh(), queue.refresh(), control.refresh()]);
  const run = async (fn: () => Promise<unknown>, message: string) => {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      await fn();
      setNotice(message);
      await refreshAll();
    } catch (e) {
      setActionError(
        e instanceof Error ? e.message : "The action could not be completed.",
      );
    } finally {
      guard.current = false;
      setBusy(false);
    }
  };
  const counts = Object.fromEntries(
    states.map((s) => [
      s.id,
      queue.data?.filter((i) => i.state === s.id).length ?? 0,
    ]),
  ) as Record<HostQueueState, number>;
  const items =
    queue.data?.filter((i) => (filter === "all" || i.state === filter) && [i.groupName,i.title,i.id].join(" ").toLowerCase().includes(search.trim().toLowerCase())) ?? [];
  const h = health.data;
  const controls = control.data;
  return (
    <section
      className="ops-panel ops-operator"
      aria-label="Operations dashboard"
    >
      <header className="ops-heading">
        <div>
          <h2>Operations</h2>
          <p>Keeper health, settlement queue and network controls.</p>
        </div>
        <button
          className="button small"
          disabled={busy || health.loading || queue.loading}
          onClick={() => void refreshAll()}
        >
          Refresh
        </button>
      </header>
      {actionError && (
        <p className="ops-error" role="alert">
          {actionError}
        </p>
      )}
      {notice && (
        <p className="ops-notice" role="status">
          {notice}
        </p>
      )}
      <ResourceMessage
        loading={health.loading && !h}
        error={health.error}
        refresh={health.refresh}
      />
      {h && (
        <>
          <div className="ops-health-head">
            <div>
              <strong>
                {h.network} · {h.deployment.environment}
              </strong>
              <small className="ops-muted">
                Commit {h.deployment.commit.slice(0, 8)} · Every{" "}
                {h.intervalSeconds}s
              </small>
            </div>
            <span
              className="ops-status"
              data-tone={h.state === "healthy" ? "good" : "attention"}
            >
              {h.state}
            </span>
          </div>
          <div className="ops-metrics">
            <div>
              <small>Last success</small>
              <strong>{operationsDate(h.lastSuccessAt)}</strong>
            </div>
            <div>
              <small>Overdue work</small>
              <strong>
                {Object.values(h.overdue).reduce((a, b) => a + b, 0)}
              </strong>
            </div>
            <div>
              <small>Retrying</small>
              <strong>{h.retrying}</strong>
            </div>
            <div>
              <small>Relayer</small>
              <strong>
                {h.relayer.sol} SOL{h.relayer.low ? " · Low" : ""}
              </strong>
            </div>
          </div>
          <div className="ops-meta">
            <span>Last run {operationsDate(h.lastRunAt)}</span>
            <span>
              Duration{" "}
              {h.lastDurationMs == null ? "—" : h.lastDurationMs + " ms"}
            </span>
            <span>Last alert {operationsDate(h.alerts.lastSentAt)}</span>
          </div>
          <details className="ops-details">
            <summary>Overdue tasks and failures</summary>
            <dl className="ops-diagnostics">
              {Object.entries(h.overdue).map(([key, value]) => (
                <div key={key}>
                  <dt>Overdue {key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
              {Object.entries(h.failures).map(([key, value]) => (
                <div key={key}>
                  <dt>{key} failures</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </details>
        </>
      )}
      <div className="ops-divider">
        <h3>Network controls</h3>
        <ResourceMessage
          loading={control.loading && !controls}
          error={control.error}
          refresh={control.refresh}
        />
        {controls && (
          <>
            <div className="ops-row">
              <span>New entries on {controls.network}</span>
              <span
                className="ops-status"
                data-tone={controls.entriesPaused ? "attention" : "good"}
              >
                {controls.entriesPaused ? "Paused" : "Enabled"}
              </span>
            </div>
            <p className="ops-muted">
              Pausing blocks new pools, stakes and ticket contributions.
              Receipts, disputes and settlement continue.
            </p>
            {controls.note && (
              <p className="ops-muted small">
                {controls.note} · {operationsDate(controls.changedAt)}
              </p>
            )}
            {confirm !== null ? (
              <form
                className="ops-form-inline"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (note.trim().length < 3) return;
                  void run(async () => {
                    await operationsRequest(
                      `/ops/networks/${controls.network}/controls`,
                      {
                        entriesPaused: confirm,
                        note: note.trim(),
                      },
                    );
                    setConfirm(null);
                    setNote("");
                  }, "Network controls updated.");
                }}
              >
                <label className="field">
                  <span>
                    Reason for {confirm ? "pausing" : "resuming"} entries
                  </span>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    minLength={3}
                    maxLength={300}
                    required
                    disabled={busy}
                  />
                </label>
                <button
                  className="button small"
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirm(null)}
                >
                  Cancel
                </button>
                <button
                  className="button small primary"
                  disabled={busy || note.trim().length < 3}
                >
                  {confirm ? "Confirm pause" : "Confirm resume"}
                </button>
              </form>
            ) : (
              <button
                className="button small"
                disabled={busy}
                onClick={() => setConfirm(!controls.entriesPaused)}
              >
                {controls.entriesPaused ? "Resume entries" : "Pause entries"}
              </button>
            )}
          </>
        )}
      </div>
      <div className="ops-divider">
        <h3>Settlement queue</h3>
        <ResourceMessage
          loading={queue.loading && !queue.data}
          error={queue.error}
          refresh={queue.refresh}
        />
        {queue.data && (
          <>
            <input type="search" aria-label="Search queue" placeholder="Search markets or references" value={search} onChange={e=>setSearch(e.target.value)}/>
          <QueueFilters counts={counts} value={filter} onChange={setFilter} />
            {!items.length && (
              <div className="ops-empty">No items in this state.</div>
            )}
            {items.map((item) => (
              <article className="ops-queue-card" key={item.kind + item.id}>
                <div className="ops-row">
                  <div>
                    <small className="ops-muted">{item.groupName}</small>
                    <h3>{item.title}</h3>
                  </div>
                  <span className="ops-status" data-tone={toneOf(item.state)}>
                    {labelOf(item.state)}
                  </span>
                </div>
                <QueueDetails item={item} />
                {item.lastError && (
                  <p className="ops-delay">{item.lastError}</p>
                )}
                <a
                  className="button small ghost"
                  href={item.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  View market ↗
                </a>
                {item.settlements.length > 0 && (
                  <details className="ops-details">
                    <summary>
                      {item.settlements.length} settlement records
                    </summary>
                    {item.settlements.map((record) => (
                      <SettlementLine
                        key={record.id}
                        record={record}
                        operator
                        busy={busy}
                        onRetry={(id, note) =>
                          run(
                            () =>
                              operationsRequest(
                                `/ops/settlements/${id}/retry`,
                                { note },
                              ),
                            "Settlement retry requested.",
                          )
                        }
                      />
                    ))}
                  </details>
                )}
              </article>
            ))}
          </>
        )}
      </div>
    </section>
  );
}
