"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ConsumerError, request } from "@vertigo/consumer-contracts";
import type {
  ActivityFeed,
  ActivityItem,
  ActivityKind,
  ActivityTarget,
  SentActivityInvite,
} from "../lib/activity-contract";
import { InterfaceIcon } from "./interface-icon";
import "../app/activity.css";

type LegacyItem = {
  id: string;
  message: string;
  createdAt: string;
  readAt: string | null;
};
const loadError = (error: unknown) =>
  error instanceof Error ? error.message : "Couldn't load Activity.";
const canFallback = (e: unknown) =>
  e instanceof ConsumerError && ["NOT_FOUND", "UNAVAILABLE"].includes(e.code);
const post = <T,>(path: string, input: unknown) =>
  request<T>(path, { method: "POST", body: JSON.stringify(input) });

export function useActivity(accountId: string | null, visible: boolean) {
  const [state, setState] = useState<{
    accountId: string;
    items: ActivityItem[];
    partial: boolean;
    legacy: boolean;
  } | null>(null);
  const [issue, setIssue] = useState<{
    accountId: string;
    message: string;
  } | null>(null);
  const [asking, setAsking] = useState(false);
  const active = useRef(accountId);
  active.current = accountId;
  const requestIndex = useRef(0);
  const markVersion = useRef(0);
  const refresh = useCallback(async () => {
    if (!accountId) return;
    const index = ++requestIndex.current;
    const mark = markVersion.current;
    setAsking(true);
    const current = () =>
      active.current === accountId && index === requestIndex.current;
    try {
      let feed: ActivityFeed;
      let legacy = false;
      try {
        feed = await request<ActivityFeed>("/activity");
        if (!feed || !Array.isArray(feed.items))
          throw new ConsumerError("UNAVAILABLE", "Activity is unavailable.");
      } catch (error) {
        if (!canFallback(error)) throw error;
        legacy = true;
        const inbox = await request<LegacyItem[]>("/inbox");
        feed = {
          items: inbox.map((i) => ({
            id: i.id,
            kind: "update",
            title: i.message,
            detail: null,
            occurredAt: i.createdAt,
            readAt: i.readAt,
            needsAction: false,
            target: null,
          })),
          partial: false,
        };
      }
      if (!current()) return;
      if (mark === markVersion.current)
        setState({ accountId, ...feed, legacy });
      setIssue(null);
    } catch (e) {
      if (!current()) return;
      setIssue({ accountId, message: loadError(e) });
      if (
        e instanceof ConsumerError &&
        ["AUTH_REQUIRED", "FORBIDDEN"].includes(e.code)
      )
        setState(null);
    } finally {
      if (current()) setAsking(false);
    }
  }, [accountId]);
  useEffect(() => {
    if (!accountId) {
      setState(null);
      setIssue(null);
      setAsking(false);
      return;
    }
    void refresh();
    const tick = () => {
      if (!document.hidden) void refresh();
    };
    const timer = window.setInterval(tick, visible ? 15000 : 45000);
    window.addEventListener("focus", tick);
    return () => {
      requestIndex.current++;
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, [accountId, visible, refresh]);
  const current = state?.accountId === accountId ? state : null;
  const mark = async (ids: string[]) => {
    if (!accountId || !ids.length) return;
    let readAt: string;
    if (current?.legacy) {
      await Promise.all(
        ids.map((id) => post("/inbox/" + encodeURIComponent(id) + "/read", {})),
      );
      readAt = new Date().toISOString();
    } else
      ({ readAt } = await post<{ readAt: string }>("/activity/read", { ids }));
    if (active.current !== accountId) return;
    markVersion.current++;
    const keys = new Set(ids);
    setState((prev) =>
      prev?.accountId === accountId
        ? {
            ...prev,
            items: prev.items.map((i) =>
              keys.has(i.id) ? { ...i, readAt: i.readAt ?? readAt } : i,
            ),
          }
        : prev,
    );
  };
  const respond = async (inviteId: string, accept: boolean, itemId: string) => {
    const result = await post<{ groupId: string | null }>(
      "/activity/invites/" + encodeURIComponent(inviteId) + "/respond",
      { accept },
    );
    if (active.current !== accountId) return null;
    await mark([itemId]).catch(() => {
      /* Joining succeeded even if marking read failed. */
    });
    void refresh();
    return result.groupId;
  };
  return {
    items: current?.items ?? [],
    partial: current?.partial ?? false,
    error: issue?.accountId === accountId ? issue.message : "",
    loading: !!accountId && asking,
    unread: current?.items.filter((i) => !i.readAt).length ?? 0,
    refresh,
    mark,
    respond,
  };
}

export function targetHref(target: ActivityTarget): string | null {
  switch (target.kind) {
    case "group":
      return "/app#/g/" + target.groupId + "/matchdays";
    case "matchday":
      return "/app#/g/" + target.groupId + "/matchdays/" + target.roomId;
    case "slip":
      return "/app#parlay=" + target.groupId + "." + target.draftId;
    case "pool":
      return "/app#pool=" + target.address;
    case "parlay":
      return "/app#slip=" + target.address;
    case "predictions":
      return "/app#/predictions";
    case "receipt":
      return (
        "https://explorer.solana.com/tx/" +
        encodeURIComponent(target.signature) +
        "?cluster=" +
        (target.network === "localnet" ? "custom" : target.network)
      );
    case "market":
      return (
        "https://explorer.solana.com/address/" +
        encodeURIComponent(target.address) +
        "?cluster=" +
        (target.network === "localnet" ? "custom" : target.network)
      );
    case "invite":
      return null;
  }
}

const labels: Record<ActivityKind, string> = {
  invite: "Invitation",
  approval: "Approval",
  funding: "Funding",
  result: "Result",
  payout: "Payout",
  update: "Update",
  reminder: "Reminder",
};
const icons = {
  invite: "invite",
  approval: "picks",
  funding: "picks",
  result: "explore",
  payout: "account",
  update: "activity",
  reminder: "clock",
} as const;
function actionLabel(item: ActivityItem) {
  if (item.kind === "approval" && item.needsAction) return "Review slip";
  if (item.kind === "funding" && item.needsAction) return "Open funding";
  switch (item.target?.kind) {
    case "slip":
      return "Open slip";
    case "group":
      return "Open group";
    case "matchday":
      return "Open matchday";
    case "receipt":
      return "View transaction";
    case "predictions":
      return "My predictions";
    case "pool":
      return item.kind === "reminder" ? "Open pool" : "View result";
    case "parlay":
    case "market":
      return "View result";
    default:
      return "Open";
  }
}
const filters = [
  ["all", "All"],
  ["actions", "Needs action"],
  ["unread", "Unread"],
  ["invite", "Invites"],
  ["reminder", "Reminders"],
  ["result", "Results"],
  ["payout", "Payouts"],
] as const;
type Filter = (typeof filters)[number][0];

export function ActivityInbox({
  activity,
  onJoin,
}: {
  activity: ReturnType<typeof useActivity>;
  onJoin: (groupId: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const active = useRef(false);
  const act = async (key: string, fn: () => Promise<void>) => {
    if (active.current) return;
    active.current = true;
    setWorking(key);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(loadError(e));
    } finally {
      active.current = false;
      setWorking("");
    }
  };
  const items = activity.items.filter(
    (i) =>
      filter === "all" ||
      (filter === "actions"
        ? i.needsAction
        : filter === "unread"
          ? !i.readAt
          : i.kind === filter),
  );
  const renderRow = (item: ActivityItem) => {
    const baseHref = item.target ? targetHref(item.target) : null;
    const href =
      baseHref &&
      item.target?.kind === "slip" &&
      (item.kind === "approval" || item.kind === "funding")
        ? baseHref + "&focus=review"
        : baseHref;
    const external = !!href?.startsWith("https://explorer.solana.com/");
    const inviteId =
      item.target?.kind === "invite" ? item.target.inviteId : null;
    return (
      <article
        key={item.id}
        data-unread={!item.readAt}
        data-action={item.needsAction}
        data-kind={item.kind}
        className="activity-row"
        aria-label={labels[item.kind] + ": " + item.title}
      >
        <div aria-hidden="true" className="activity-icon">
          <InterfaceIcon name={icons[item.kind]} />
        </div>
        <div className="activity-copy">
          <div className="activity-meta">
            <span className="activity-category">{labels[item.kind]}</span>
            <time dateTime={item.occurredAt}>
              {new Date(item.occurredAt).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
            </time>
            {!item.readAt && <span className="activity-new">Unread</span>}
          </div>
          <h4>{item.title}</h4>
          {item.detail && <p>{item.detail}</p>}
        </div>
        <div className="activity-actions">
          {inviteId && (
            <>
              <button
                className="button primary small"
                disabled={!!working}
                onClick={() =>
                  void act(item.id, async () => {
                    const gid = await activity.respond(inviteId, true, item.id);
                    if (gid) onJoin(gid);
                  })
                }
              >
                Accept invite
              </button>
              <button
                className="button ghost small"
                disabled={!!working}
                onClick={() =>
                  void act(item.id, async () => {
                    await activity.respond(inviteId, false, item.id);
                  })
                }
              >
                Decline
              </button>
            </>
          )}
          {href && (
            <a
              href={href}
              className={"button small" + (item.needsAction ? " primary" : "")}
              target={external ? "_blank" : undefined}
              rel={external ? "noreferrer" : undefined}
              onClick={() => {
                if (!item.readAt) void activity.mark([item.id]).catch(() => {});
              }}
            >
              {actionLabel(item)}
              {external && " ↗"}
            </a>
          )}
          {!item.readAt && !inviteId && (
            <button
              className="button ghost small"
              aria-label={"Mark read: " + item.title}
              disabled={!!working}
              onClick={() => void act(item.id, () => activity.mark([item.id]))}
            >
              Mark read
            </button>
          )}
        </div>
      </article>
    );
  };
  const needs = items.filter((i) => i.needsAction);
  const updates = items.filter((i) => !i.needsAction);
  return (
    <section className="activity-panel" aria-label="Notifications">
      <header className="activity-panel-heading">
        <div>
          <h2>Activity</h2>
          <p>
            Respond to invites, review shared slips and follow results and
            payouts.
          </p>
        </div>
        <div className="activity-actions">
          {activity.unread > 0 && (
            <button
              className="button small"
              disabled={!!working}
              onClick={() =>
                void act("all", () =>
                  activity.mark(
                    activity.items.filter((i) => !i.readAt).map((i) => i.id),
                  ),
                )
              }
            >
              Mark all read
            </button>
          )}
          <button
            className="button ghost small"
            disabled={activity.loading}
            onClick={() => void activity.refresh()}
          >
            Refresh
          </button>
        </div>
      </header>
      <div
        className="activity-filters"
        role="group"
        aria-label="Filter notifications"
      >
        {filters.map(([id, label]) => (
          <button
            className="button ghost small"
            key={id}
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
          >
            {label}
            {id === "unread" && activity.unread > 0 && (
              <span> {activity.unread}</span>
            )}
          </button>
        ))}
      </div>
      {(activity.error || error) && (
        <p className="activity-error" role="alert">
          {error || activity.error}
        </p>
      )}
      {activity.partial && (
        <p role="status" className="muted small">
          Some on-chain updates couldn't refresh. Your invitations are still
          available.
        </p>
      )}
      {!items.length && (
        <div className="activity-empty" role="status">
          {activity.loading
            ? "Loading activity…"
            : activity.error
              ? "Activity couldn't refresh. Try again shortly."
              : filter === "all"
                ? "You're all caught up."
                : filter === "actions"
                  ? "No actions waiting for you."
                  : "No updates in this view."}
        </div>
      )}
      {[
        { title: "Needs action", list: needs },
        { title: "Updates", list: updates },
      ]
        .filter((s) => s.list.length > 0)
        .map((s) => (
          <section
            key={s.title}
            className="activity-section"
            aria-label={s.title}
          >
            <div className="activity-section-heading">
              <h3>{s.title}</h3>
              <span aria-hidden="true">{s.list.length}</span>
            </div>
            <div className="activity-list">{s.list.map(renderRow)}</div>
          </section>
        ))}
    </section>
  );
}

export function AddressedInvites({ groupId }: { groupId: string }) {
  const path = "/groups/" + groupId + "/activity-invites";
  const [sent, setSent] = useState<SentActivityInvite[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [username, setUsername] = useState("");
  const [working, setWorking] = useState(false);
  const load = useCallback(() => request<SentActivityInvite[]>(path), [path]);
  useEffect(() => {
    let alive = true;
    void load()
      .then((rows) => {
        if (alive) setSent(rows);
      })
      .catch((e) => {
        if (alive && !canFallback(e)) setError(loadError(e));
      });
    return () => {
      alive = false;
    };
  }, [load]);
  const act = async (fn: () => Promise<unknown>, text: string) => {
    if (working) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(text);
      setSent(await load());
    } catch (e) {
      setError(loadError(e));
    } finally {
      setWorking(false);
    }
  };
  if (!sent && !error) return null;
  return (
    <section className="addressed-invites" aria-label="Invite by username">
      <h3>Send an in-app invite</h3>
      <p className="muted small">
        Friends with a Sledge username can accept from Activity. The invite
        expires in 24 hours.
      </p>
      <form
        className="activity-actions"
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => {
            await post(path, {
              username: username.trim().replace(/^@/, ""),
              hours: 24,
            });
            setUsername("");
          }, "Invitation sent.");
        }}
      >
        <label className="field">
          <span>Sledge username</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            maxLength={25}
            autoComplete="off"
            placeholder="@username"
            required
          />
        </label>
        <button
          type="submit"
          className="button"
          disabled={working || username.trim().length < 3}
        >
          Send invite
        </button>
      </form>
      {notice && (
        <p role="status" className="small">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="activity-error">
          {error}
        </p>
      )}
      {sent
        ?.filter((i) => i.status === "pending")
        .map((i) => (
          <div key={i.id} className="activity-sent">
            <span>
              @{i.username}
              <small>
                Pending · expires {new Date(i.expiresAt).toLocaleDateString()}
              </small>
            </span>
            <button
              className="button small ghost"
              disabled={working}
              onClick={() =>
                void act(
                  () => post(path + "/" + i.id + "/revoke", {}),
                  "Invitation revoked.",
                )
              }
            >
              Revoke
            </button>
          </div>
        ))}
    </section>
  );
}
