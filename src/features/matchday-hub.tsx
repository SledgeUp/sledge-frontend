"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  request,
  ConsumerError,
  type GroupDetail,
  type Profile,
  type MarketPoolSummary,
  type MarketParlaySummary,
  type MarketPool,
  type MarketParlay,
  type WalletLink,
  type ExploreFeed,
  type ResolutionFixtures,
} from "@vertigo/consumer-contracts";
import {
  type Matchday,
  type MatchdayCall,
  type MatchdayInput,
  type MatchdayScore,
  rankCalls,
} from "../lib/matchday";
import type { InviteDestination } from "../lib/social-entry";
import {
  MarketCard,
  CreatePoolSheet,
  SledgeSheet,
  WalletPicker,
  startConnect,
  useSolanaWallet,
  useNow,
  money,
  post,
} from "./sledge";
import { JoinAndStake } from "./sledge-live";
import { ChatChannel } from "./chat";
import { eventPhoto, photoClass } from "./event-photo";
import { InterfaceIcon } from "./interface-icon";
import { initials } from "./shell";
import { Select } from "./select";
import { MatchdayTemplates } from "./matchday-templates";
import { MatchdayParticipationPanel, ReminderSelect, useMatchdayParticipation } from "./matchday-participation";
import "../app/matchday.css";

type Calls = {
  shared: MatchdayCall[];
  eligible: { poolId: string; side: "yes" | "no" }[];
};
const emptyCalls: Calls = { shared: [], eligible: [] };
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Couldn't load this matchday.";
const date = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
const localDate = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
const scoreStatus = (s: string) =>
  (
    ({
      IN_PLAY: "In play",
      PAUSED: "Half-time",
      FINISHED: "Full time",
      SCHEDULED: "Scheduled",
      TIMED: "Scheduled",
      POSTPONED: "Postponed",
      CANCELLED: "Cancelled",
      SUSPENDED: "Suspended",
    }) as Record<string, string>
  )[s] ?? s.replace(/_/g, " ");
const sportName = (s: Matchday["sport"]) =>
  s === "football" ? "Football" : s === "cricket" ? "Cricket" : "Custom event";
const open = (p: { status: string; closeAt: string }, now: number) =>
  p.status === "open" && Date.parse(p.closeAt) > now;
const belongs = (p: { groupId: string }, group: string) => p.groupId === group;
const canManage = (g: GroupDetail) => g.role === "owner" || g.role === "host";

function MatchdayEditor({
  group,
  days,
  existing,
  parlays,
  roomId,
  onClose,
  onSaved,
}: {
  group: GroupDetail;
  days: Matchday[];
  existing?: Matchday;
  parlays: MarketParlaySummary[];
  roomId?: string;
  onClose: () => void;
  onSaved: (id: string) => Promise<void>;
}) {
  const existingRoom = group.rooms.find((r) => r.id === roomId);
  const [attach, setAttach] = useState(existingRoom?.id ?? "");
  const [title, setTitle] = useState(
    existing?.name ?? existingRoom?.name ?? "",
  );
  const [description, setDescription] = useState(
    existing?.description ?? existingRoom?.description ?? "",
  );
  const [sport, setSport] = useState<Matchday["sport"]>(
    existing?.sport ?? "football",
  );
  const [starts, setStarts] = useState(
    localDate(
      existing?.startsAt ?? new Date(Date.now() + 86400000).toISOString(),
    ),
  );
  const [score, setScore] = useState<MatchdayInput["score"]>(
    existing?.score ?? null,
  );
  const [included, setIncluded] = useState<string[]>(existing?.parlayIds ?? []);
  const [fixtures, setFixtures] = useState<ResolutionFixtures["matches"]>([]);
  const [cricket, setCricket] = useState<ExploreFeed["scores"]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const guard = useRef(false);
  useEffect(() => {
    let alive = true;
    void request<ResolutionFixtures>("/resolution/fixtures")
      .then((x) => {
        if (alive) setFixtures(x.matches);
      })
      .catch(() => {});
    void request<ExploreFeed>("/explore")
      .then((x) => {
        if (alive) setCricket(x.scores);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const rooms = group.rooms.filter((r) => !days.some((d) => d.roomId === r.id));
  const save = async () => {
    if (guard.current) return;
    const parsed = new Date(starts);
    if (!title.trim() || Number.isNaN(parsed.getTime())) {
      setError("Enter a name and a start time.");
      return;
    }
    guard.current = true;
    setBusy(true);
    setError("");
    try {
      const input: MatchdayInput = {
        name: title.trim(),
        description: description.trim(),
        sport,
        startsAt: parsed.toISOString(),
        score,
        parlayIds: included,
      };
      const path =
        "/groups/" +
        group.id +
        "/matchdays" +
        (existing ? "/" + existing.roomId : "");
      const r = await request<{ roomId: string }>(path, {
        method: existing ? "PATCH" : "POST",
        body: JSON.stringify({
          ...input,
          ...(existing
            ? { version: existing.version }
            : attach
              ? { existingRoomId: attach }
              : {}),
        }),
      });
      await onSaved(r.roomId);
    } catch (e) {
      setError(errorText(e));
    } finally {
      guard.current = false;
      setBusy(false);
    }
  };
  return (
    <SledgeSheet
      title={existing ? "Edit matchday" : "Plan a matchday"}
      onClose={onClose}
      error={error}
      busy={busy}
    >
      <form
        className="md-editor"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p className="muted">
          Give friends one place to make predictions, follow the event and talk.
        </p>
        {!existing && rooms.length > 0 && (
          <label className="field">
            <span>Use a room</span>
            <Select
              ariaLabel="Use a room"
              value={attach}
              onChange={(id) => {
                setAttach(id);
                const r = rooms.find((x) => x.id === id);
                if (r) {
                  setTitle(r.name);
                  setDescription(r.description);
                }
              }}
              options={[
                { value: "", label: "Create a new room" },
                ...rooms.map((r) => ({ value: r.id, label: r.name })),
              ]}
            />
          </label>
        )}
        <div className="md-form-grid">
          <label className="field">
            <span>Sport or event type</span>
            <Select
              ariaLabel="Sport or event type"
              value={sport}
              onChange={(v) => {
                setSport(v as Matchday["sport"]);
                setScore(null);
              }}
              options={[
                { value: "football", label: "Football" },
                { value: "cricket", label: "Cricket" },
                { value: "other", label: "Other" },
              ]}
            />
          </label>
          <label className="field">
            <span>Starts (your local time)</span>
            <input
              type="datetime-local"
              value={starts}
              onChange={(e) => setStarts(e.target.value)}
              required
            />
          </label>
        </div>
        {sport === "football" && (
          <label className="field">
            <span>Official fixture (optional)</span>
            <Select
              ariaLabel="Official fixture"
              value={score?.provider === "football-data" ? score.ref : ""}
              onChange={(v) => {
                if (!v) {
                  setScore(null);
                  return;
                }
                const f = fixtures.find((f) => String(f.matchId) === v);
                if (f) {
                  setScore({ provider: "football-data", ref: v });
                  setTitle((f.home + " vs " + f.away).slice(0, 80));
                  setStarts(localDate(f.kickoff));
                }
              }}
              options={[
                { value: "", label: "No linked score" },
                ...(score?.provider === "football-data" &&
                !fixtures.some((f) => String(f.matchId) === score.ref)
                  ? [{ value: score.ref, label: "Previously linked fixture" }]
                  : []),
                ...fixtures.map((f) => ({
                  value: String(f.matchId),
                  label: f.home + " vs " + f.away + " · " + date(f.kickoff),
                })),
              ]}
            />
            <small className="muted">
              Uses the existing football-data.org feed when available; pool
              resolution rules stay separate.
            </small>
          </label>
        )}
        {sport === "cricket" && (
          <label className="field">
            <span>Live cricket score (optional)</span>
            <Select
              ariaLabel="Live cricket score"
              value={score?.provider === "cricketdata" ? score.ref : ""}
              onChange={(v) => {
                setScore(v ? { provider: "cricketdata", ref: v } : null);
                const f = cricket.find((x) => x.id === v);
                if (f && !title) setTitle(f.title.slice(0, 80));
              }}
              options={[
                { value: "", label: "No linked score" },
                ...(score?.provider === "cricketdata" &&
                !cricket.some((f) => f.id === score.ref)
                  ? [{ value: score.ref, label: "Previously linked match" }]
                  : []),
                ...cricket.map((f) => ({ value: f.id, label: f.title })),
              ]}
            />
            <small className="muted">
              Link a match when the live provider lists it. You can update this
              later.
            </small>
          </label>
        )}
        <label className="field">
          <span>Matchday name</span>
          <input
            placeholder="Arsenal vs Liverpool"
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Message to your group (optional)</span>
          <textarea
            rows={3}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Kickoff, where you're watching, or what to predict."
          />
        </label>
        <fieldset className="md-editor-picks">
          <legend>Include published parlays</legend>
          <p className="muted small">
            Choose from this group. Set up additional parlays later.
          </p>
          {parlays
            .filter((p) => p.status !== "pending" || included.includes(p.id))
            .map((p) => (
              <label key={p.id}>
                <input
                  type="checkbox"
                  checked={included.includes(p.id)}
                  disabled={!included.includes(p.id) && included.length >= 20}
                  onChange={(e) =>
                    setIncluded((old) =>
                      e.target.checked
                        ? [...old, p.id]
                        : old.filter((id) => id !== p.id),
                    )
                  }
                />
                <span>
                  {p.title}
                  <small>{p.legCount} picks</small>
                </span>
              </label>
            ))}
          {!parlays.length && (
            <p className="muted small">No published parlays in this group.</p>
          )}
        </fieldset>
        <button
          className="button primary wide"
          type="submit"
          disabled={busy || title.trim().length < 2}
        >
          {busy ? "Saving…" : existing ? "Save matchday" : "Create matchday"}
        </button>
      </form>
    </SledgeSheet>
  );
}

export function MatchdayHub({
  group,
  profile,
  roomId,
  onRoom,
  onChat,
  onWatch,
  onParlay,
  onParlays,
  onStandings,
  onSlips,
  onInvite,
  onGroupRefresh,
}: {
  group: GroupDetail;
  profile: Profile;
  roomId?: string;
  onRoom: (id?: string) => void;
  onChat: (id?: string) => void;
  onWatch: () => void;
  onParlay: (id: string) => void;
  onParlays: () => void;
  onStandings: () => void;
  onSlips: () => void;
  onInvite: (target?: InviteDestination) => void;
  onGroupRefresh: () => void;
}) {
  const [days, setDays] = useState<Matchday[] | null>(null),
    [pools, setPools] = useState<MarketPoolSummary[]>([]),
    [parlays, setParlays] = useState<MarketParlaySummary[]>([]);
  const [calls, setCalls] = useState<Calls>(emptyCalls),
    [score, setScore] = useState<MatchdayScore | null>(null);
  const [missing, setMissing] = useState(false),
    [error, setError] = useState(""),
    [callError, setCallError] = useState(""),
    [callBusy, setCallBusy] = useState(false);
  const [templates, setTemplates] = useState(false);
  const [editor, setEditor] = useState<"create" | "edit" | null>(null),
    [tab, setTab] = useState<"predictions" | "chat" | "results">("predictions");
  const [selected, setSelected] = useState<{
    id: string;
    side?: "yes" | "no";
  } | null>(null);
  const [creating, setCreating] = useState(false),
    [walletPicker, setWalletPicker] = useState(false),
    [walletBusy, setWalletBusy] = useState(false);
  const [walletError, setWalletError] = useState(""),
    [links, setLinks] = useState<WalletLink[]>([]);
  const active = useRef(true);
  const loading = useRef(false);
  const now = useNow(5000),
    root = "/groups/" + group.id + "/matchdays";
  const host = canManage(group);
  const refreshWallets = useCallback(
    async () => setLinks(await request<WalletLink[]>("/wallets")),
    [],
  );
  const wallet = useSolanaWallet(links, refreshWallets);
  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const [d, p, q] = await Promise.allSettled([
        request<Matchday[]>(root),
        request<MarketPoolSummary[]>("/groups/" + group.id + "/pools"),
        request<MarketParlaySummary[]>("/groups/" + group.id + "/parlays"),
      ]);
      if (!active.current) return;
      if (d.status === "fulfilled") {
        const data = d.value;
        if (!Array.isArray(data)) throw new Error("Couldn't read matchdays.");
        setDays(data);
        setMissing(false);
      } else {
        if (
          d.reason instanceof ConsumerError &&
          ["NOT_FOUND", "UNAVAILABLE"].includes(d.reason.code)
        ) {
          setMissing(true);
          setDays([]);
        } else throw d.reason;
      }
      if (p.status === "fulfilled")
        setPools(p.value.filter((x) => belongs(x, group.id)));
      if (q.status === "fulfilled")
        setParlays(q.value.filter((x) => belongs(x, group.id)));
      const accessError = [p, q].some(
        (x) =>
          x.status === "rejected" &&
          x.reason instanceof ConsumerError &&
          ["FORBIDDEN", "NOT_FOUND", "AUTH_REQUIRED"].includes(x.reason.code),
      );
      if (accessError) {
        setPools([]);
        setParlays([]);
        setDays([]);
      }
      setError(
        p.status === "rejected" || q.status === "rejected"
          ? "Some market data couldn't refresh."
          : "",
      );
      // Matchday associations remain visible even when the group's recent list rolls past 100.
      if (d.status === "fulfilled" && roomId) {
        const day = d.value.find((x) => x.roomId === roomId);
        if (day && p.status === "fulfilled" && q.status === "fulfilled") {
          const absentPools = day.poolIds.filter(
            (id) => !p.value.some((x) => x.id === id),
          );
          const absentParlays = day.parlayIds.filter(
            (id) => !q.value.some((x) => x.id === id),
          );
          const [morePools, moreParlays] = await Promise.all([
            Promise.allSettled(
              absentPools.map((id) => request<MarketPool>("/pools/" + id)),
            ),
            Promise.allSettled(
              absentParlays.map((id) =>
                request<MarketParlay>("/parlays/" + id),
              ),
            ),
          ]);
          if (active.current) {
            setPools((old) => [
              ...old,
              ...morePools.flatMap((r) =>
                r.status === "fulfilled" && belongs(r.value, group.id)
                  ? [r.value]
                  : [],
              ),
            ]);
            setParlays((old) => [
              ...old,
              ...moreParlays.flatMap((r) =>
                r.status === "fulfilled" && belongs(r.value, group.id)
                  ? [r.value]
                  : [],
              ),
            ]);
          }
        }
      }
    } catch (e) {
      if (active.current) {
        setError(errorText(e));
        if (
          e instanceof ConsumerError &&
          ["FORBIDDEN", "NOT_FOUND", "AUTH_REQUIRED"].includes(e.code)
        ) {
          setDays([]);
          setPools([]);
          setParlays([]);
        }
      }
    } finally {
      loading.current = false;
    }
  }, [root, group.id, roomId]);
  useEffect(() => {
    active.current = true;
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 10000);
    return () => {
      active.current = false;
      window.clearInterval(timer);
    };
  }, [load]);
  useEffect(() => {
    setTab("predictions");
    setCalls(emptyCalls);
    setScore(null);
    setCallError("");
  }, [roomId]);
  useEffect(() => {
    void refreshWallets().catch(() => {});
  }, [refreshWallets]);
  const day = days?.find((d) => d.roomId === roomId);
  const participation = useMatchdayParticipation(group.id, day?.roomId, day?.version);
  const room = group.rooms.find((r) => r.id === roomId);
  const loadCalls = useCallback(async () => {
    if (!day) return;
    try {
      const a = await request<Calls>(root + "/" + day.roomId + "/calls");
      if (active.current) {
        setCalls(a);
        setCallError("");
      }
    } catch (e) {
      if (active.current) {
        setCalls(emptyCalls);
        setCallError(errorText(e));
      }
    }
    // day objects refresh every poll; the identity of the day is what changes the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, day?.roomId]);
  useEffect(() => {
    let live = true;
    const current = day;
    if (!current) return;
    const tick = async () => {
      if (document.hidden) return;
      await loadCalls();
      try {
        if (current.score?.provider === "football-data") {
          const a = await request<MatchdayScore | null>(
            root + "/" + current.roomId + "/score",
          );
          if (live) setScore(a);
        } else if (current.score?.provider === "cricketdata") {
          const feed = await request<ExploreFeed>("/explore");
          const match = feed.scores.find((x) => x.id === current.score?.ref);
          if (live)
            setScore(
              match
                ? {
                    title: match.title,
                    scoreline: match.scoreline,
                    status: match.status,
                    source: match.source,
                    updatedAt: "",
                  }
                : null,
            );
        } else if (live) setScore(null);
      } catch {
        if (live) setScore(null);
      }
    };
    void tick();
    const t = setInterval(() => void tick(), 15000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [root, day?.roomId, day?.score?.ref, day?.score?.provider, loadCalls]);
  const share = async (poolId: string, side: "yes" | "no" | null) => {
    if (!day || callBusy) return;
    setCallBusy(true);
    setCallError("");
    try {
      await post(root + "/" + day.roomId + "/calls", { poolId, side });
      await loadCalls();
    } catch (e) {
      setCallError(errorText(e));
    } finally {
      setCallBusy(false);
    }
  };
  const visiblePools = roomId
    ? pools.filter((p) => p.roomId === roomId)
    : pools.filter((p) => open(p, now)).slice(0, 8);
  const visibleParlays = roomId
    ? parlays.filter((p) => day?.parlayIds.includes(p.id))
    : parlays.filter((p) => open(p, now)).slice(0, 5);
  const activeCount = visiblePools.filter((p) => open(p, now)).length;
  const finalCount = visiblePools.filter((p) => p.status === "final").length;
  const ranked = rankCalls(calls.shared, visiblePools);
  const name = day?.name ?? room?.name ?? "Matchdays";
  const next =
    days
      ?.filter((d) => Date.parse(d.startsAt) > now)
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)) ?? [];
  const past =
    days
      ?.filter((d) => Date.parse(d.startsAt) <= now)
      .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt)) ?? [];
  const openPool = (id: string, side?: "yes" | "no") =>
    setSelected({ id, side });
  const save = async (id: string) => {
    setEditor(null);
    await load();
    onGroupRefresh();
    if (roomId !== id) onRoom(id);
  };
  const cards = visiblePools.length ? (
    <div className="md-market-grid">
      {visiblePools.map((pool) => {
        const shared = calls.shared.filter((c) => c.poolId === pool.id);
        const mine = shared.find((c) => c.userId === profile.id);
        const eligible = calls.eligible.find((c) => c.poolId === pool.id);
        return (
          <div className="md-market-stack" key={pool.id}>
            <MarketCard
              pool={pool}
              now={now}
              onOpen={() => openPool(pool.id)}
              onBack={(side) => openPool(pool.id, side)}
            />
            {day && participation.data && open(pool, now) && (
              <ReminderSelect label={"Deadline reminder for "+pool.question} title="Entries reminder"
                value={participation.data.poolReminders.find(item=>item.poolId===pool.id)?.leadMinutes??null}
                disabled={participation.busy} onChange={leadMinutes=>void participation.update({leadMinutes},pool.id)}/>
            )}
            {(day || host) && (
              <div className="md-call-panel">
                {day && shared.length > 0 && (
                  <div className="md-call-list">
                    {shared.map((c) => (
                      <span
                        className="md-call"
                        key={c.userId}
                        title={c.displayName}
                      >
                        <span className="md-avatar">
                          {initials(c.displayName)}
                        </span>
                        <span>
                          {c.userId === profile.id ? "You" : c.displayName}
                        </span>
                        <b className={c.side}>{c.side.toUpperCase()}</b>
                      </span>
                    ))}
                  </div>
                )}
                {day && mine ? (
                  <button
                    className="button small ghost"
                    disabled={callBusy}
                    onClick={() => void share(pool.id, null)}
                  >
                    Hide my shared call
                  </button>
                ) : day && eligible && open(pool, now) ? (
                  <button
                    className="button small"
                    disabled={callBusy}
                    onClick={() => void share(pool.id, eligible.side)}
                  >
                    Share my {eligible.side.toUpperCase()} call
                  </button>
                ) : day && open(pool, now) ? (
                  <small className="muted">
                    Share your prediction after it is confirmed.
                  </small>
                ) : null}
                {host && (
                  <button
                    className="button small ghost"
                    onClick={() => onInvite({ kind: "pool", id: pool.id })}
                  >
                    <InterfaceIcon name="invite" /> Invite to this pool
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  ) : (
    <div className="md-empty">
      <strong>No predictions here yet.</strong>
      <p>
        {host && roomId
          ? "Create the first pool for this matchday."
          : "Your group's open pools will appear here."}
      </p>
      {host && roomId && (
        <button className="button primary" onClick={() => setCreating(true)}>
          Create a pool
        </button>
      )}
    </div>
  );
  const linkedParlays = (
    <section className="md-section">
      <div className="md-section-head">
        <div>
          <h3>{roomId ? "Matchday parlays" : "Open group parlays"}</h3>
          <p>Pick several outcomes and share a ticket with friends.</p>
        </div>
        <button className="button small" onClick={onParlays}>
          All parlays
        </button>
      </div>
      {visibleParlays.length ? (
        visibleParlays.map((p) => (
          <div className="md-parlay-row" key={p.id}>
            <span className="md-ticket-mark">
              <InterfaceIcon name="picks" />
            </span>
            <button className="md-parlay-title" onClick={() => onParlay(p.id)}>
              <b>{p.title}</b>
              <small>
                {p.legCount} picks · {money(p.entryFee)} test USDC · {p.status}
              </small>
            </button>
            {host && (
              <button
                className="button small ghost"
                onClick={() => onInvite({ kind: "parlay", id: p.id })}
              >
                Invite
              </button>
            )}
            <button className="button small" onClick={() => onParlay(p.id)}>
              Open
            </button>
          </div>
        ))
      ) : (
        <p className="muted small">
          {day
            ? "No parlays added to this matchday."
            : "No open group parlays."}
        </p>
      )}
      <div className="md-actions">
        <button className="button" onClick={onSlips}>
          Shared slips
        </button>
        {host && day && (
          <button className="button ghost" onClick={() => setEditor("edit")}>
            Choose parlays
          </button>
        )}
      </div>
    </section>
  );
  return (
    <section className="md-hub" aria-label="Matchday hub">
      <div className="md-topline">
        <div>
          {roomId && (
            <button className="button ghost small" onClick={() => onRoom()}>
              ‹ All matchdays
            </button>
          )}
          <span>{group.name}</span>
        </div>
        <div className="md-actions">
          {host && !missing && (
            <button
              className="button primary"
              onClick={() => setEditor(roomId && day ? "edit" : "create")}
            >
              {day
                ? "Edit matchday"
                : roomId
                  ? "Schedule this room"
                  : "New matchday"}
            </button>
          )}
          {host&&!missing&&(!roomId||day)&&<button className="button ghost" onClick={()=>setTemplates(true)}>{day?"Save as template":"Templates"}</button>}
          {!roomId && <button className="button ghost" onClick={onStandings}>Season standings</button>}
          <button className="button ghost" onClick={() => void load()}>
            Refresh
          </button>
        </div>
      </div>
      {error && (
        <p className="md-warning" role="alert">
          {error}{" "}
          <button className="button small" onClick={() => void load()}>
            Refresh
          </button>
        </p>
      )}
      {missing && (
        <p className="md-warning" role="status">
          Scheduled matchdays aren't enabled yet. Existing rooms and predictions
          still work.
        </p>
      )}
      {!roomId ? (
        <>
          <div className="md-directory-hero">
            <div>
              <h2>Your matchdays</h2>
              <p>
                Bring your group together before kickoff, make your calls and
                compare the results.
              </p>
            </div>
            <div className="md-member-strip">
              {group.members.slice(0, 5).map((m) => (
                <span
                  className="md-avatar"
                  key={m.userId}
                  title={m.displayName}
                >
                  {initials(m.displayName)}
                </span>
              ))}
              <span>{group.members.length} friends</span>
            </div>
          </div>
          {!days && !error ? (
            <p role="status" className="muted">
              Loading matchdays…
            </p>
          ) : null}
          {[
            [next, "Upcoming"],
            [past, "Earlier matchdays"],
          ].map(([list, label]) => {
            const rows = list as Matchday[];
            if (!rows.length) return null;
            return (
              <section className="md-section" key={label as string}>
                <div className="md-section-head">
                  <h3>{label as string}</h3>
                  <small className="muted">{rows.length} events</small>
                </div>
                <div className="md-day-list">
                  {rows.map((d) => (
                    <button
                      className="md-day-row"
                      key={d.roomId}
                      onClick={() => onRoom(d.roomId)}
                    >
                      <span className="md-date-block">
                        <b>{new Date(d.startsAt).getDate()}</b>
                        <small>
                          {new Date(d.startsAt).toLocaleDateString(undefined, {
                            month: "short",
                          })}
                        </small>
                      </span>
                      <span className="md-day-name">
                        <b>{d.name}</b>
                        <small>
                          {sportName(d.sport)} · {date(d.startsAt)}
                        </small>
                      </span>
                      <span className="md-day-count">
                        {d.poolIds.length} pools · {d.parlayIds.length} parlays
                      </span>
                      <InterfaceIcon name="chevron" />
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
          {days?.length === 0 && (
            <div className="md-empty">
              <strong>Plan the next match together.</strong>
              <p>
                {host && !missing
                  ? "Schedule an event and invite your friends."
                  : "When your host schedules a matchday, you'll find it here."}
              </p>
              {host && !missing && (
                <button
                  className="button primary"
                  onClick={() => setEditor("create")}
                >
                  Plan a matchday
                </button>
              )}
            </div>
          )}
          {group.rooms.filter((r) => !days?.some((d) => d.roomId === r.id))
            .length > 0 && (
            <section className="md-section">
              <div className="md-section-head">
                <h3>Group rooms</h3>
              </div>
              <div className="md-day-list">
                {group.rooms
                  .filter((r) => !days?.some((d) => d.roomId === r.id))
                  .map((r) => (
                    <button
                      className="md-day-row"
                      key={r.id}
                      onClick={() => onRoom(r.id)}
                    >
                      <span className="md-avatar">{initials(r.name)}</span>
                      <span className="md-day-name">
                        <b>{r.name}</b>
                        <small>
                          {r.description || "Room discussion and predictions"}
                        </small>
                      </span>
                      <InterfaceIcon name="chevron" />
                    </button>
                  ))}
              </div>
            </section>
          )}
          <section className="md-section">
            <div className="md-section-head">
              <div>
                <h3>Open predictions</h3>
                <p>
                  Make your first call or pick another outcome with your group.
                </p>
              </div>
              {host && (
                <button className="button small" onClick={() => onInvite()}>
                  Invite friends
                </button>
              )}
            </div>
            {cards}
          </section>
          {linkedParlays}
        </>
      ) : (
        <>
          <div
            className={
              "md-cover" +
              photoClass(
                eventPhoto(
                  name +
                    " " +
                    (day?.sport ?? "") +
                    " " +
                    (day?.description ?? room?.description ?? ""),
                ),
              )
            }
          >
            <div className="md-cover-copy">
              <span className="md-cover-meta">
                {day ? sportName(day.sport) : "Group room"}
                {day ? " · " + date(day.startsAt) : ""}
              </span>
              <h2>{name}</h2>
              {(day?.description || room?.description) && (
                <p>{day?.description || room?.description}</p>
              )}
              <div className="md-actions">
                {host && (
                  <button
                    className="button primary"
                    onClick={() => onInvite({ kind: "room", id: roomId })}
                  >
                    <InterfaceIcon name="invite" /> Invite friends
                  </button>
                )}
                <button className="button" onClick={() => setTab("chat")}>
                  Join the conversation
                </button>
              </div>
            </div>
            <div className="md-score">
              <span>
                {score ? score.source : day?.score ? "Score feed" : "Matchday"}
              </span>
              <strong>
                {score?.scoreline ||
                  (!day
                    ? "Room"
                    : Date.parse(day.startsAt) > now
                      ? "Upcoming"
                      : "Scheduled time passed")}
              </strong>
              <small>
                {score
                  ? scoreStatus(score.status)
                  : day?.score
                    ? "Score unavailable right now"
                    : "No score source linked"}
              </small>
              {score?.updatedAt && (
                <small>
                  Updated {new Date(score.updatedAt).toLocaleTimeString()}
                </small>
              )}
            </div>
          </div>
          {day && <MatchdayParticipationPanel day={day} groupId={group.id} viewer={profile.id} now={now} state={participation}/>}
          <div className="md-summary">
            <div>
              <span>Open pools</span>
              <b>{activeCount}</b>
            </div>
            <div>
              <span>Shared calls</span>
              <b>{calls.shared.length}</b>
            </div>
            <div>
              <span>Final pools</span>
              <b>{finalCount}</b>
            </div>
            <div>
              <span>Group members</span>
              <b>{group.members.length}</b>
            </div>
          </div>
          <div className="md-tabs" role="group" aria-label="Matchday views">
            {(["predictions", "chat", "results"] as const).map((t) => (
              <button
                key={t}
                className="button ghost"
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
              >
                {t === "predictions"
                  ? "Predictions"
                  : t === "chat"
                    ? "Chat"
                    : "Results & rankings"}
              </button>
            ))}
          </div>
          {tab === "predictions" && (
            <>
              <section className="md-section">
                <div className="md-section-head">
                  <div>
                    <h3>Make your calls</h3>
                    <p>
                      Review the rules, back a side, then choose whether to
                      share it.
                    </p>
                  </div>
                  {host && (
                    <button
                      className="button primary"
                      onClick={() => setCreating(true)}
                    >
                      New pool
                    </button>
                  )}
                </div>
                {callError && (
                  <p className="md-warning" role="alert">
                    {callError}
                  </p>
                )}
                {cards}
              </section>
              {linkedParlays}
            </>
          )}
          {tab === "chat" &&
            (room ? (
              <div className="md-chat">
                <ChatChannel
                  key={roomId}
                  group={group}
                  profile={profile}
                  roomId={roomId}
                  channelName={room.name}
                  topic={room.description}
                  roomTabs
                  onJoin={() => {}}
                  onOpenParlays={onParlays}
                  onWatch={onWatch}
                />
              </div>
            ) : (
              <div className="md-empty">
                <button className="button" onClick={() => onChat(roomId)}>
                  Open room discussion
                </button>
              </div>
            ))}
          {tab === "results" && (
            <>
              <section className="md-section">
                <div className="md-section-head">
                  <div>
                    <h3>Matchday standings</h3>
                    <p>
                      Accuracy of voluntarily shared calls on finalized pools.
                      Voids don't count; no balances or stakes are shared.
                    </p>
                  </div>
                  <button className="button ghost small" onClick={onStandings}>Season standings</button>
                </div>
                {ranked.length ? (
                  <div className="md-ranks">
                    {ranked.map((r, i) => (
                      <div key={r.userId}>
                        <span className="md-rank-no">{i + 1}</span>
                        <span className="md-avatar">
                          {initials(r.displayName)}
                        </span>
                        <strong>
                          {r.userId === profile.id ? "You" : r.displayName}
                        </strong>
                        <span>
                          {r.correct}/{r.settled} correct
                        </span>
                        <b>{Math.round((r.correct / r.settled) * 100)}%</b>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="md-empty">
                    <strong>Standings update after results are final.</strong>
                    <p>
                      Share a confirmed call before entries close to appear
                      here.
                    </p>
                  </div>
                )}
              </section>
              <section className="md-section">
                <div className="md-section-head">
                  <h3>Final results</h3>
                </div>
                {visiblePools
                  .filter((p) => p.status === "final")
                  .map((p) => (
                    <div className="md-day-row" key={p.id}>
                      <span className="md-day-name">
                        <b>{p.question}</b>
                        <small>Result: {p.outcome.toUpperCase()}</small>
                      </span>
                      <button
                        className="button small"
                        onClick={() => openPool(p.id)}
                      >
                        View result &amp; payout
                      </button>
                    </div>
                  ))}
                {!finalCount && (
                  <p className="muted">No pools have finalized yet.</p>
                )}
              </section>
              {linkedParlays}
            </>
          )}
        </>
      )}
      {templates&&host&&<MatchdayTemplates groupId={group.id} days={days??[]} source={day}
        onClose={()=>setTemplates(false)} onScheduled={async()=>{await load();onGroupRefresh();}}/>}
      {editor && (
        <MatchdayEditor
          group={group}
          days={days ?? []}
          existing={editor === "edit" ? day : undefined}
          roomId={roomId}
          parlays={parlays}
          onClose={() => setEditor(null)}
          onSaved={save}
        />
      )}
      {selected && (
        <JoinAndStake
          poolId={selected.id}
          groupId={group.id}
          initialSide={selected.side}
          join={false}
          profile={profile}
          onClose={() => {
            setSelected(null);
            void load();
            void loadCalls();
          }}
        />
      )}
      {creating && (
        <CreatePoolSheet
          group={group}
          initialRoomId={roomId}
          wallet={wallet}
          onConnect={() => startConnect(wallet, () => setWalletPicker(true))}
          onClose={() => setCreating(false)}
          onCreated={async (id) => {
            setCreating(false);
            await load();
            openPool(id);
          }}
        />
      )}
      {walletPicker && (
        <WalletPicker
          signers={wallet.signers}
          busy={walletBusy}
          error={walletError}
          onClose={() => setWalletPicker(false)}
          onPick={async (signer) => {
            setWalletBusy(true);
            setWalletError("");
            try {
              await wallet.connect(signer);
              setWalletPicker(false);
            } catch (e) {
              setWalletError(errorText(e));
            } finally {
              setWalletBusy(false);
            }
          }}
        />
      )}
    </section>
  );
}
