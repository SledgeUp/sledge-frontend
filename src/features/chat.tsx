"use client";
// Group chat channels (#general and one per room), Discord-style. Messages are polled with a cursor
// every few seconds. Sledge posts cards into the feed for new pools, parlays, go-live and results;
// pool cards take live odds from the group's pool list and back a side without leaving the chat.
import { Fragment, useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import {
  request,
  type ChatMessage,
  type ChatPage,
  type GroupDetail,
  type MarketPoolSummary,
  type Profile,
} from "@vertigo/consumer-contracts";
import { solanaConfigured } from "../lib/solana-wallet";
import { MarketCard, SledgePools, errText, money, post, useNow } from "./sledge";
import { eventPhoto, photoClass } from "./event-photo";
import { JoinAndStake } from "./sledge-live";

const POLL_MS = 2500;
const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase())
    .join("") || "?";
const dayKey = (iso: string) => new Date(iso).toDateString();
const dayLabel = (iso: string) => {
  if (dayKey(iso) === new Date().toDateString()) return "Today";
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
};
const stamp = (iso: string) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return today ? `Today at ${time}` : `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${time}`;
};

/** Polls one channel. Resets when the channel changes; pauses while the tab is hidden. */
function useChannel(groupId: string, roomId: string | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [canPost, setCanPost] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const cursor = useRef<number | null>(null);
  const key = groupId + ":" + (roomId ?? "");
  const keyRef = useRef(key);
  keyRef.current = key;
  const poll = useCallback(async () => {
    const mine = key;
    const q = new URLSearchParams();
    if (roomId) q.set("roomId", roomId);
    if (cursor.current !== null) q.set("after", String(cursor.current));
    try {
      const qs = q.toString();
      const page = await request<ChatPage>(`/groups/${groupId}/messages${qs ? "?" + qs : ""}`);
      if (keyRef.current !== mine) return;
      const removed = new Set(page.removed);
      setMessages((old) => {
        const first = cursor.current === null;
        const base = first ? [] : old.filter((m) => !removed.has(m.id));
        const seen = new Set(base.map((m) => m.id));
        return [...base, ...page.messages.filter((m) => !seen.has(m.id))].slice(-300);
      });
      cursor.current = page.cursor;
      setCanPost(page.canPost);
      setLoaded(true);
      setError("");
    } catch (e) {
      if (keyRef.current === mine) setError(errText(e));
    }
  }, [groupId, roomId, key]);
  useEffect(() => {
    cursor.current = null;
    setMessages([]);
    setLoaded(false);
    setError("");
    void poll();
    const t = window.setInterval(() => {
      if (!document.hidden) void poll();
    }, POLL_MS);
    return () => window.clearInterval(t);
  }, [poll]);
  return { messages, setMessages, canPost, loaded, error, poll };
}

/** Live numbers for pool cards: the group's pool list, refreshed while the channel is open. */
function useGroupPools(groupId: string, enabled: boolean) {
  const [pools, setPools] = useState<Map<string, MarketPoolSummary>>(new Map());
  const load = useCallback(async () => {
    try {
      const list = await request<MarketPoolSummary[]>(`/groups/${groupId}/pools`);
      setPools(new Map(list.map((p) => [p.id, p])));
    } catch {
      /* cards fall back to their snapshot */
    }
  }, [groupId]);
  useEffect(() => {
    if (!enabled) return;
    void load();
    const t = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 8000);
    return () => window.clearInterval(t);
  }, [load, enabled]);
  return { pools, reload: load };
}

type ChatChannelProps = {
  group: GroupDetail;
  profile: Profile;
  roomId: string | null;
  channelName: string;
  topic?: string;
  onJoin: () => void;
  onOpenPools?: () => void;
  onSharedSlips?: () => void;
  onOpenParlays: () => void;
  onWatch: () => void;
  roomTabs?: boolean;
  onTurnIntoPool?:(body:string)=>void;
};

export function MatchRoomChannel(props: Omit<ChatChannelProps, "roomId" | "roomTabs"> & { roomId: string }) {
  const [question,setQuestion]=useState("");
  const [tab, setTab] = useState<"chat" | "pools">("chat");
  const id = useId();

  if (!solanaConfigured) return <ChatChannel {...props} />;

  const photo = eventPhoto(`${props.group.name} ${props.channelName} ${props.topic ?? ""}`);
  return (
    <div className="room-channel">
      <header className={"group-cover room-cover" + photoClass(photo)}>
        <span className="group-emblem" aria-hidden="true">{initials(props.channelName)}</span>
        <div>
          <h2>{props.channelName}</h2>
          {props.topic && <p>{props.topic}</p>}
        </div>
      </header>
      <div className="room-tabs" role="tablist" aria-label="Room views">
        {(["chat", "pools"] as const).map((view) => (
          <button key={view} type="button" role="tab" id={`${id}-${view}-tab`}
            aria-controls={`${id}-${view}`} aria-selected={tab === view} tabIndex={tab === view ? 0 : -1}
            onClick={() => {setQuestion("");setTab(view)}}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? "chat" : event.key === "End" ? "pools" : view === "chat" ? "pools" : "chat";
              setQuestion("");setTab(next);
              document.getElementById(`${id}-${next}-tab`)?.focus();
            }}>
            {view === "chat" ? "Chat" : "Pools"}
          </button>
        ))}
      </div>
      <section className="room-tab-panel" id={`${id}-chat`} role="tabpanel"
        aria-labelledby={`${id}-chat-tab`} hidden={tab !== "chat"}>
        <ChatChannel {...props} roomTabs onOpenPools={() => setTab("pools")} onTurnIntoPool={body=>{setQuestion(body);setTab("pools")}}/>
      </section>
      <section className="room-tab-panel room-pools-panel" id={`${id}-pools`} role="tabpanel"
        aria-labelledby={`${id}-pools-tab`} tabIndex={0} hidden={tab !== "pools"}>
        {tab === "pools" && <SledgePools fromChat={question} group={props.group} profile={props.profile} roomId={props.roomId} compact />}
      </section>
    </div>
  );
}

export function ChatChannel({
  group,
  profile,
  roomId,
  channelName,
  topic,
  onJoin,
  onOpenPools,
  onOpenParlays,
  onWatch,
  onSharedSlips, roomTabs = false, onTurnIntoPool,
}: ChatChannelProps) {
  const { messages, setMessages, canPost, loaded, error, poll } = useChannel(group.id, roomId);
  const { pools, reload } = useGroupPools(group.id, solanaConfigured && !roomTabs);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [stake, setStake] = useState<{ poolId: string; side?: "yes" | "no" } | null>(null);
  const now = useNow(5000);
  const logRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const member = !!group.role;
  const recentPicks = [...messages].reverse().filter((message) =>
    message.refId && (message.embed?.kind === "pool" || message.embed?.kind === "parlay"),
  ).filter((message, index, rows) => rows.findIndex((row) => row.refId === message.refId) === index).slice(0, 3);
  const showRoomRail = Boolean(onOpenPools || recentPicks.length);

  // Keep the newest message in view, unless the reader scrolled up.
  useEffect(() => {
    const el = logRef.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [messages.length]);
  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setSendError("");
    try {
      const m = await post<ChatMessage>(`/groups/${group.id}/messages`, { body, roomId });
      setText("");
      pinned.current = true;
      setMessages((old) => (old.some((x) => x.id === m.id) ? old : [...old, m]));
      void poll();
    } catch (e) {
      setSendError(errText(e));
    } finally {
      setSending(false);
    }
  };
  const remove = async (m: ChatMessage) => {
    try {
      await post(`/messages/${m.id}/remove`);
      setMessages((old) => old.filter((x) => x.id !== m.id));
    } catch (e) {
      setSendError(errText(e));
    }
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };
  return (
    <div className={"chat" + (showRoomRail ? " thread-chat" : "")}>
      <div
        className="chat-log"
        role="log"
        aria-label={`Messages in #${channelName}`}
        ref={logRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        {!roomTabs && <div className={"chat-welcome group-cover"+photoClass(eventPhoto(group.name+" "+topic))}>
          <span className="group-emblem" aria-hidden="true">{initials(roomId ? channelName : group.name)}</span>
          <div>
            <h2>{roomId ? channelName : group.name}</h2>
            <p>{topic || (roomId ? "Discuss picks with everyone in this room." : "Make the call together, then see how it plays out.")}</p>
          </div>
          {solanaConfigured && onOpenPools && <button className="button" onClick={onOpenPools}>View pools</button>}
        </div>}
        {error && <p className="sheet-error">{error}</p>}
        {!loaded && !error && <p className="small muted chat-loading">Loading messages…</p>}
        {loaded && !error && !messages.length && (
          <div className="chat-empty">
            <b>No messages yet</b>
            <p>{member && canPost ? "Start the conversation with a pick or a question." : "New messages will appear here."}</p>
          </div>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
          const grouped =
            !!prev && !newDay &&
            !!m.author &&
            prev.author?.userId === m.author.userId &&
            m.kind === "text" &&
            prev.kind === "text" &&
            Date.parse(m.createdAt) - Date.parse(prev.createdAt) < 5 * 60_000;
          return (
            <Fragment key={m.id}>
              {newDay && <div className="chat-day"><time dateTime={m.createdAt}>{dayLabel(m.createdAt)}</time></div>}
              <div className={"chat-msg" + (grouped ? " grouped" : "") + (m.author ? "" : " bot")}
                data-kind={m.kind} data-own={m.author?.userId === profile.id}>
                {!grouped && (
                  <span className={"chat-avatar" + (m.author ? "" : " bot")} aria-hidden>
                    {m.author ? initials(m.author.displayName) : "S"}
                  </span>
                )}
                <div className="chat-body">
                  {!grouped && (
                    <div className="chat-meta">
                      <b className={"chat-name role-" + (m.author?.role ?? (m.author ? "guest" : "bot"))}>{m.author?.displayName ?? "Sledge"}</b>
                      {!m.author && <span className="bot-tag">BOT</span>}
                      {m.author?.role === "owner" && <span className="role-tag">owner</span>}
                      {m.author?.role === "host" && <span className="role-tag host">host</span>}
                      <time dateTime={m.createdAt}>{stamp(m.createdAt)}</time>
                    </div>
                  )}
                  {m.kind === "text" ? (
                    <><p className="chat-text">{m.body}</p>
                    {onTurnIntoPool && m.author?.userId===profile.id && (group.role==="host"||group.role==="owner") &&
                      <button className="make-call" onClick={()=>onTurnIntoPool(m.body.slice(0,160))}>Turn into pool ↗</button>}</>
                  ) : (
                    <Card
                      m={m}
                      pool={m.refId ? pools.get(m.refId) : undefined}
                      now={now}
                      compactPool={roomTabs || showRoomRail}
                      onBack={(side) => (m.refId ? setStake({ poolId: m.refId, side }) : undefined)}
                      onOpenParlays={() => {
                        if (m.refId) sessionStorage.setItem("sledge-open-slip", m.refId);
                        onOpenParlays();
                      }}
                      onWatch={onWatch}
                    />
                  )}
                </div>
                {m.canDelete && (
                  <div className="chat-actions">
                    <button className="icon small" aria-label="Delete message" title="Delete message" onClick={() => void remove(m)}>
                      🗑
                    </button>
                  </div>
                )}
              </div>
            </Fragment>
          );
        })}
      </div>
      <div className="chat-composer">
        {sendError && (
          <p className="sheet-error" role="alert">
            {sendError}
          </p>
        )}
        {member && canPost ? (
          <div className="chat-input">
            <textarea
              aria-label={`Message #${channelName}`}
              placeholder={`Message #${channelName}`}
              value={text}
              maxLength={500}
              rows={1}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKey}
            />
            <button className="button primary small" aria-label="Send message" disabled={sending || !text.trim()} onClick={() => void send()}>
              Send
            </button>
          </div>
        ) : member ? (
          <div className="chat-locked">
            <span className="muted">{error ? "Chat is temporarily unavailable." : loaded ? "This conversation is read-only." : "Connecting to chat…"}</span>
          </div>
        ) : (
          <div className="chat-locked">
            <span className="muted">Join {group.name} to chat and back its pools.</span>
            <button className="button primary small" onClick={onJoin}>
              Join group
            </button>
          </div>
        )}
      </div>
      {showRoomRail && (
        <aside className="thread-room-rail" aria-label="Picks in this conversation">
          <div className="thread-rail-heading">
            <h3>Room picks</h3>
            {solanaConfigured && onOpenPools && <button type="button" className="button small" onClick={onOpenPools}>View pools</button>}
          </div>
          {solanaConfigured && member && onSharedSlips && <div className="club-ticket">
            <div className="club-players">{group.members.slice(0,5).map(m=><span className="avatar" key={m.userId} title={m.displayName}>{initials(m.displayName)}</span>)}</div>
            <h3>Shared parlay</h3>
            <p>Make picks together and split the ticket with your group.</p>
            <button type="button" className="button primary" onClick={onSharedSlips}>Open shared slips</button>
          </div>}
          {recentPicks.length > 0 ? <ul>
            {recentPicks.map((message) => {
              const item = message.embed;
              if (item?.kind !== "pool" && item?.kind !== "parlay") return null;
              return <li key={message.id}>
                <button type="button" onClick={() => {
                  if (item.kind === "parlay") onOpenParlays();
                  else if (message.refId) setStake({ poolId: message.refId });
                }}>
                  <small>{item.kind === "pool" ? "Pool" : "Parlay"}</small>
                  <b>{item.kind === "pool" ? item.question : item.title}</b>
                </button>
              </li>;
            })}
          </ul> : <p className="small muted">Pools and parlays shared here appear beside the conversation.</p>}
          {solanaConfigured && <button type="button" className="button small" onClick={onOpenParlays}>Browse parlays</button>}
        </aside>
      )}
      {stake && (
        <JoinAndStake
          poolId={stake.poolId}
          groupId={group.id}
          initialSide={stake.side}
          join={!member}
          profile={profile}
          onClose={() => {
            setStake(null);
            if (!roomTabs) void reload();
          }}
        />
      )}
    </div>
  );
}

function Card({
  m,
  pool,
  now,
  compactPool,
  onBack,
  onOpenParlays,
  onWatch,
}: {
  m: ChatMessage;
  pool: MarketPoolSummary | undefined;
  now: number;
  compactPool: boolean;
  onBack: (side?: "yes" | "no") => void;
  onOpenParlays: () => void;
  onWatch: () => void;
}) {
  const e = m.embed;
  if (!e) return <p className="chat-text muted">{m.body}</p>;
  if (e.kind === "pool") {
    if (compactPool) {
      return (
        <div className="chat-embed" data-kind="pool">
          <p className="chat-text"><b>{e.creatorName}</b> opened a pool.</p>
          {m.refId ? (
            <button type="button" className="room-pool-link" onClick={() => onBack()}>
              {e.question} <span aria-hidden="true">↗</span>
            </button>
          ) : <p className="chat-text">{e.question}</p>}
        </div>
      );
    }
    // Until the pool list loads (or for a pool that dropped off it), show the snapshot.
    const shown: MarketPoolSummary = pool ?? {
      id: m.refId ?? m.id,
      address: e.address,
      groupId: m.groupId,
      question: e.question,
      category: e.category,
      kind: e.poolKind,
      status: Date.parse(e.closeAt) > now ? "open" : "closed",
      outcome: "pending",
      closeAt: e.closeAt,
      yesTotal: "0",
      noTotal: "0",
      yesPeople: 0,
      noPeople: 0,
      shareUrl: "",
      roomId: m.roomId,
      createdAt: m.createdAt,
    };
    return (
      <div className="chat-embed" data-kind="pool">
        <p className="chat-text">
          <b>{e.creatorName}</b> opened a pool. Back a side:
        </p>
        <MarketCard pool={shown} now={now} compact onOpen={() => onBack()} onBack={(side) => onBack(side)} />
      </div>
    );
  }
  if (e.kind === "parlay")
    return (
      <div className="chat-embed" data-kind="parlay">
        <p className="chat-text">
          <b>{e.creatorName}</b> opened a parlay.
        </p>
        <div className="embed-card">
          <span className="pm-cat">{e.legCount} legs · ticket {money(e.entryFee)}</span>
          <b className="embed-title">{e.title}</b>
          <button className="button primary small" onClick={onOpenParlays}>
            Build a ticket
          </button>
        </div>
      </div>
    );
  if (e.kind === "stream")
    return (
      <div className="chat-embed" data-kind="stream">
        <div className="embed-card live">
          <span className="live-badge">LIVE</span>
          <b className="embed-title">
            {e.hostName} went live: {e.title}
          </b>
          <button className="button primary small" onClick={onWatch}>
            Watch
          </button>
        </div>
      </div>
    );
  if (e.kind === "win") {
    const yes = BigInt(e.yesTotal);
    const no = BigInt(e.noTotal);
    const winners = e.outcome === "yes" ? e.yesPeople : e.outcome === "no" ? e.noPeople : 0;
    const pot = e.outcome === "yes" ? no : e.outcome === "no" ? yes : 0n;
    return (
      <div className="chat-embed" data-kind="win">
        <div className="embed-card win">
          <b className="embed-title">{e.outcome === "void" ? "↩ Void: everyone refunded" : `🏆 ${e.outcome.toUpperCase()} won`}</b>
          <span className="muted">{e.question}</span>
          {e.outcome !== "void" && (
            <span className="small">
              {winners} {winners === 1 ? "winner splits" : "winners split"} {money(pot)} test USDC
            </span>
          )}
          <button className="button small" onClick={() => onBack()}>
            View pool
          </button>
        </div>
      </div>
    );
  }
  return <p className="chat-text">{m.body}</p>;
}
