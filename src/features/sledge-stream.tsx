"use client";
import { useRecovery, operationNotice, PaymentRecovery, type PreparedMeta } from "./transaction-recovery";
// Engineer A: group live streams. A group owner or host goes live from their camera or screen
// (LiveKit WebRTC), fires quick bets that viewers back without leaving the stream, and resolves
// them on stream. Viewers watch (signed out too), chat, react and back the current bet; win
// alerts and a leaderboard come from the backend's settled bets. Streams are the host's own
// camera or commentary, never a rebroadcast of match footage.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Room,
  RoomEvent,
  Track,
  createLocalScreenTracks,
  createLocalTracks,
  type LocalTrack,
  type RemoteParticipant,
  type RemoteTrack,
} from "livekit-client";
import { youtubeEmbedUrl, youtubeId, youtubeMeta, youtubeWatchUrl } from "../lib/youtube";
import { LiveScorecard, parseScore, type LiveScore } from "./live-score";
import {
  request,
  type GroupDetail,
  type MarketPoolSummary,
  type MarketPrepared,
  type MarketStream,
  type Profile,
  type StreamStart,
  type StreamSummary,
  type StreamToken,
  type WalletLink,
} from "@vertigo/consumer-contracts";
import { signAndSend, solanaAccountRef } from "../lib/solana-wallet";
import { MarketCard, Surface, WalletPicker, startConnect, errText, money, post, until, useNow, useSolanaWallet } from "./sledge";
import { JoinAndStake } from "./sledge-live";

type ChatMessage = { id: string; from: string; name: string; text: string; mine?: boolean; reaction?: boolean; at?: number };

/** Adds a reaction to the chat as its own message (one line per tap). */
function withReaction(list: ChatMessage[], r: { from: string; name: string; emoji: string; mine?: boolean }): ChatMessage[] {
  const now = Date.now();
  return [...list.slice(-100), { id: `${now}-${Math.random()}`, from: r.from, name: r.name, text: r.emoji, mine: r.mine, reaction: true, at: now }];
}
type Burst = { id: number; emoji: string; left: number };
const REACTIONS = ["🔥", "😂", "😱", "👏", "🏏", "⚽"];
const enc = new TextEncoder();
const dec = new TextDecoder();
const userIdOf = (identity: string) => (identity.startsWith("u:") ? identity.slice(2) : null);

/** Joins the stream's LiveKit room: plays the host's video and audio, carries chat and reactions. */
type RoomMessage = { type: string; text?: string; emoji?: string } & Record<string, unknown>;
/** Only the host's token can publish tracks, so host-only messages (the live score) must come from a publisher. */
const isPublisher = (p: RemoteParticipant | undefined) =>
  !!p && (p.permissions?.canPublish === true || [...p.trackPublications.values()].some((t) => t.kind === Track.Kind.Video));

function useStreamRoom(credentials: StreamToken | null, onData: (msg: RoomMessage, from: RemoteParticipant | undefined) => void) {
  const roomRef = useRef<Room | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [connected, setConnected] = useState(false);
  const [hasVideo, setHasVideo] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const onDataRef = useRef(onData);
  onDataRef.current = onData;
  useEffect(() => {
    if (!credentials) return;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;
    const attach = (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Video && videoRef.current) {
        track.attach(videoRef.current);
        setHasVideo(true);
      }
      if (track.kind === Track.Kind.Audio && audioRef.current) track.attach(audioRef.current);
    };
    room
      .on(RoomEvent.TrackSubscribed, (track) => attach(track))
      .on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach();
        if (track.kind === Track.Kind.Video) setHasVideo(false);
      })
      .on(RoomEvent.AudioPlaybackStatusChanged, () => setAudioBlocked(!room.canPlaybackAudio))
      .on(RoomEvent.DataReceived, (payload, participant) => {
        try {
          onDataRef.current(JSON.parse(dec.decode(payload)), participant);
        } catch {
          /* ignore malformed */
        }
      })
      .on(RoomEvent.Disconnected, () => setConnected(false));
    let cancelled = false;
    void room
      .connect(credentials.url, credentials.token)
      .then(() => {
        if (cancelled) return;
        setConnected(true);
        setAudioBlocked(!room.canPlaybackAudio);
        // Open the data channel now: a viewer's first message (chat or reaction) can be lost while
        // LiveKit sets up its publisher connection on demand. Others ignore this message type.
        if (room.localParticipant.permissions?.canPublishData)
          void room.localParticipant.publishData(enc.encode(JSON.stringify({ type: "hello" })), { reliable: true, topic: "hello" }).catch(() => undefined);
        for (const p of room.remoteParticipants.values()) for (const pub of p.trackPublications.values()) if (pub.track) attach(pub.track as RemoteTrack);
      })
      .catch(() => setConnected(false));
    return () => {
      cancelled = true;
      void room.disconnect();
      roomRef.current = null;
    };
  }, [credentials]);
  const send = useCallback(async (msg: object, topic: string) => {
    await roomRef.current?.localParticipant.publishData(enc.encode(JSON.stringify(msg)), { reliable: true, topic });
  }, []);
  return { roomRef, videoRef, audioRef, connected, hasVideo, audioBlocked, send, startAudio: () => roomRef.current?.startAudio() };
}

function Reactions({ bursts }: { bursts: Burst[] }) {
  return (
    <div className="stream-bursts" aria-hidden>
      {bursts.map((b) => (
        <span key={b.id} style={{ left: `${b.left}%` }}>
          {b.emoji}
        </span>
      ))}
    </div>
  );
}

function Chat({ messages, canChat, onSend, onRemove }: { messages: ChatMessage[]; canChat: boolean; onSend?: (text: string) => void; onRemove?: (m: ChatMessage) => void }) {
  const [text, setText] = useState("");
  const [cooling, setCooling] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);
  return (
    <div className="stream-chat">
      <div className="stream-chat-head">
        <b>Chat</b>
        <span className="small muted">{messages.length ? `${messages.length} message${messages.length === 1 ? "" : "s"}` : "Live"}</span>
      </div>
      <div className="stream-chat-list" ref={listRef}>
        {messages.length === 0 && <p className="small muted">No messages yet. Talk is cheap: start sledging.</p>}
        {messages.map((m) => (
          <p key={m.id} className={(m.mine ? "mine" : "") + (m.reaction ? " reaction" : "")}>
            <b>{m.name}</b> {m.reaction ? <span className="chat-reaction" aria-label={`reacted ${m.text}`}>{m.text}</span> : m.text}
            {onRemove && !m.mine && userIdOf(m.from) && (
              <button className="link small" onClick={() => onRemove(m)} aria-label={`Remove ${m.name}`}>
                remove
              </button>
            )}
          </p>
        ))}
      </div>
      {canChat && onSend ? (
        <form
          className="stream-chat-form"
          onSubmit={(e) => {
            e.preventDefault();
            const t = text.trim();
            if (!t || cooling) return;
            onSend(t.slice(0, 200));
            setText("");
            setCooling(true);
            window.setTimeout(() => setCooling(false), 1200);
          }}
        >
          <input aria-label="Chat message" value={text} maxLength={200} placeholder="Say something…" onChange={(e) => setText(e.target.value)} />
          <button className="button primary" disabled={cooling || !text.trim()}>
            Send
          </button>
        </form>
      ) : (
        <p className="small muted">Sign in to chat and react.</p>
      )}
    </div>
  );
}

function BetCard({
  bet,
  now,
  onBack,
  children,
}: {
  bet: MarketPoolSummary;
  now: number;
  onBack?: (side: "yes" | "no") => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="stream-bet">
      <MarketCard pool={bet} now={now} compact onOpen={() => onBack?.("yes")} onBack={onBack} />
      {children}
    </div>
  );
}

function useBursts() {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const add = useCallback((emoji: string) => {
    const id = Date.now() + Math.random();
    setBursts((b) => [...b.slice(-30), { id, emoji, left: 10 + Math.random() * 80 }]);
    window.setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 2200);
  }, []);
  return { bursts, add };
}

// ------------------------------------------------------------------ viewer

export function StreamViewer({
  id,
  profile,
  onLogin,
  onClose,
  variant = "sheet",
  watchAlong,
}: {
  id: string;
  profile: Profile | null;
  onLogin: () => void;
  onClose: () => void;
  variant?: "sheet" | "pane";
  /** Text holding a YouTube link (the group description). The video becomes the main player, the stream moves to the side. */
  watchAlong?: string | null;
}) {
  const watch = youtubeId(watchAlong);
  const [watchMeta, setWatchMeta] = useState<{ title: string; channel: string; channelUrl: string } | null>(null);
  useEffect(() => {
    if (!watch) return;
    let live = true;
    void youtubeMeta(watch).then((m) => live && setWatchMeta(m));
    return () => {
      live = false;
    };
  }, [watch]);
  const [stream, setStream] = useState<MarketStream | null>(null);
  const [score, setScore] = useState<{ value: LiveScore; at: number } | null>(null);
  const [credentials, setCredentials] = useState<StreamToken | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [alerts, setAlerts] = useState<{ id: string; text: string }[]>([]);
  const [staking, setStaking] = useState<{ id: string; side: "yes" | "no" } | null>(null);
  const [error, setError] = useState("");
  const seenWins = useRef<Set<string> | null>(null);
  const { bursts, add } = useBursts();
  const now = useNow(1000);
  const room = useStreamRoom(credentials, (msg, from) => {
    if (msg.type === "chat" && msg.text) setMessages((m) => [...m.slice(-100), { id: `${Date.now()}-${Math.random()}`, from: from?.identity ?? "", name: from?.name || "Someone", text: msg.text! }]);
    if (msg.type === "reaction" && msg.emoji && REACTIONS.includes(msg.emoji)) {
      add(msg.emoji);
      setMessages((m) => withReaction(m, { from: from?.identity ?? "", name: from?.name || "Someone", emoji: msg.emoji! }));
    }
    if (msg.type === "score" && isPublisher(from)) {
      const value = parseScore(msg);
      if (value) setScore({ value, at: Date.now() });
    }
  });
  const load = useCallback(async () => {
    try {
      const s = await request<MarketStream>(`/streams/${id}`);
      setStream(s);
      if (seenWins.current === null) seenWins.current = new Set(s.wins.map((w) => w.id));
      for (const w of s.wins) {
        if (seenWins.current.has(w.id)) continue;
        seenWins.current.add(w.id);
        const top = w.winners[0];
        if (top) {
          const text = `🏆 ${top.label} won ${money(top.gross)} on "${w.question}"`;
          setAlerts((a) => [...a, { id: w.id, text }]);
          window.setTimeout(() => setAlerts((a) => a.filter((x) => x.id !== w.id)), 7000);
        }
      }
    } catch (e) {
      setError(errText(e));
    }
  }, [id]);
  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 3000);
    return () => window.clearInterval(t);
  }, [load]);
  useEffect(() => {
    setCredentials(null);
    void post<StreamToken>(`/streams/${id}/token`)
      .then(setCredentials)
      .catch((e) => setError(errText(e)));
  }, [id, profile?.id]);
  const sendChat = (text: string) => {
    void room.send({ type: "chat", text }, "chat");
    setMessages((m) => [...m.slice(-100), { id: `${Date.now()}`, from: credentials?.identity ?? "", name: profile?.displayName ?? "You", text, mine: true }]);
  };
  const react = (emoji: string) => {
    if (!credentials?.canChat) return onLogin();
    add(emoji);
    void room.send({ type: "reaction", emoji }, "reaction");
    setMessages((m) => withReaction(m, { from: credentials?.identity ?? "", name: profile?.displayName ?? "You", emoji, mine: true }));
  };
  // Fall back to the host's video if score updates stop (host tool closed or older host).
  const liveScore = watch && score && now - score.at < 15_000 ? score.value : null;
  const back = (bet: MarketPoolSummary, side: "yes" | "no") => (profile ? setStaking({ id: bet.id, side }) : onLogin());
  return (
    <>
    <Surface variant={variant} title={stream?.title ?? "Live stream"} onClose={onClose} error={error} className="stream-sheet" testId="stream-pane">
      <div className="stream-layout">
        <div className="stream-main">
          {watch ? (
            <>
              <div className="stream-video stream-watch">
                <iframe
                  src={youtubeEmbedUrl(watch)}
                  title={watchMeta?.title || "Watch-along video on YouTube"}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
                <Reactions bursts={bursts} />
              </div>
              <p className="watch-credit">
                {watchMeta ? <>© {watchMeta.channel} · </> : null}
                <a href={youtubeWatchUrl(watch)} target="_blank" rel="noreferrer">Watch on YouTube ↗</a>
              </p>
            </>
          ) : (
            <div className="stream-video">
              <video ref={room.videoRef} autoPlay playsInline muted={false} data-testid="stream-video" />
              <audio ref={room.audioRef} autoPlay />
              {!room.hasVideo && <div className="stream-placeholder">{stream?.status === "ended" ? "Stream ended" : room.connected ? "Waiting for the host's video…" : "Connecting…"}</div>}
              <div className="stream-overlay">
                {stream?.status === "live" ? <span className="live-badge">LIVE</span> : <span className="chip">Ended</span>}
                <span className="chip">👀 {stream?.viewers ?? 0} watching</span>
              </div>
              <Reactions bursts={bursts} />
              {room.audioBlocked && room.hasVideo && (
                <button className="button small stream-unmute" onClick={() => void room.startAudio()}>
                  🔊 Tap for sound
                </button>
              )}
            </div>
          )}
          <div className="stream-reactions">
            {REACTIONS.map((e) => (
              <button key={e} className="chip" aria-label={`React ${e}`} onClick={() => react(e)}>
                {e}
              </button>
            ))}
          </div>
          {stream && (
            <p className="small muted">
              {stream.hostName} in {stream.groupName}. Bets are called by the host after they happen; anyone who staked can object.
            </p>
          )}
          {alerts.map((a) => (
            <div key={a.id} className="stream-alert" role="status">
              {a.text}
            </div>
          ))}
        </div>
        <aside className="stream-side">
          {watch && (
            <div className="stream-side-live">
              <p className="small muted">{liveScore ? "Live score" : "Live"} from {stream?.hostName ?? "the host"}</p>
              {liveScore && <LiveScorecard score={liveScore} live={stream?.status === "live"} viewers={stream?.viewers ?? 0} />}
              <div hidden={!!liveScore}>
              <div className="stream-video">
                <video ref={room.videoRef} autoPlay playsInline muted={false} data-testid="stream-video" />
                <audio ref={room.audioRef} autoPlay />
                {!room.hasVideo && <div className="stream-placeholder">{stream?.status === "ended" ? "Stream ended" : room.connected ? "Waiting for the host's video…" : "Connecting…"}</div>}
                <div className="stream-overlay">
                  {stream?.status === "live" ? <span className="live-badge">LIVE</span> : <span className="chip">Ended</span>}
                  <span className="chip">👀 {stream?.viewers ?? 0} watching</span>
                </div>
                <Reactions bursts={bursts} />
                {room.audioBlocked && room.hasVideo && (
                  <button className="button small stream-unmute" onClick={() => void room.startAudio()}>
                    🔊 Tap for sound
                  </button>
                )}
              </div>
              </div>
            </div>
          )}
          {stream?.current ? (
            <BetCard bet={stream.current} now={now} onBack={until(stream.current.closeAt, now) ? (side) => back(stream.current!, side) : undefined} />
          ) : (
            <p className="callout small">No bet open right now. The host fires them during the stream.</p>
          )}
          {stream && stream.leaderboard.length > 0 && (
            <div className="stream-leaders">
              <h4 className="sledge-subhead">Top this stream</h4>
              <ol>
                {stream.leaderboard.map((l, i) => (
                  <li key={i + ":" + l.label}>
                    <span>{l.label}</span>
                    <b className={BigInt(l.net) >= 0n ? "yes" : "no"}>
                      {BigInt(l.net) >= 0n ? "+" : "−"}
                      {money(BigInt(l.net) < 0n ? -BigInt(l.net) : BigInt(l.net))}
                    </b>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <Chat messages={messages} canChat={!!credentials?.canChat} onSend={sendChat} />
        </aside>
      </div>
    </Surface>
    {/* The stake sheet opens on top, so the video and chat keep running underneath. */}
    {staking && profile && stream && (
      <JoinAndStake poolId={staking.id} groupId={stream.groupId} initialSide={staking.side} profile={profile} onClose={() => setStaking(null)} />
    )}
    </>
  );
}

// ------------------------------------------------------------------ host studio

const BET_TEMPLATES = ["Wicket this over?", "10+ runs this over?", "Boundary next ball?", "Six this over?", "Goal in the next 5 minutes?", "Card in the next 10 minutes?", "Penalty given before half time?"];

export function StreamStudio({
  group,
  profile,
  onClose,
  onLive,
  variant = "sheet",
}: {
  group: GroupDetail;
  profile: Profile;
  onClose: () => void;
  /** Reports whether the host is live (and how many watch), for the shell's live bar. */
  onLive?: (state: { live: boolean; viewers: number } | null) => void;
  variant?: "sheet" | "pane";
}) {
  const [linked, setLinked] = useState<WalletLink[]>([]);
  const refreshLinked = useCallback(async () => setLinked(await request<WalletLink[]>("/wallets")), []);
  const wallet = useSolanaWallet(linked, refreshLinked);
  const [picking, setPicking] = useState(false);
  const [title, setTitle] = useState(`${group.name} watch-along`.slice(0, 80));
  const [source, setSource] = useState<"camera" | "screen">("camera");
  const [tracks, setTracks] = useState<LocalTrack[]>([]);
  const [live, setLive] = useState<StreamStart | null>(null);
  const [stream, setStream] = useState<MarketStream | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState(BET_TEMPLATES[0]!);
  const [duration, setDuration] = useState(120);
  const [busy, setBusy] = useState(false);
  const recovery=useRecovery();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const previewRef = useRef<HTMLVideoElement>(null);
  const { bursts, add } = useBursts();
  const now = useNow(1000);
  useEffect(() => {
    void refreshLinked().catch(() => {});
  }, [refreshLinked]);
  const room = useStreamRoom(live, (msg, from) => {
    if (msg.type === "chat" && msg.text) setMessages((m) => [...m.slice(-100), { id: `${Date.now()}-${Math.random()}`, from: from?.identity ?? "", name: from?.name || "Someone", text: msg.text! }]);
    if (msg.type === "reaction" && msg.emoji && REACTIONS.includes(msg.emoji)) {
      add(msg.emoji);
      setMessages((m) => withReaction(m, { from: from?.identity ?? "", name: from?.name || "Someone", emoji: msg.emoji! }));
    }
  });
  // Camera or screen preview before going live.
  useEffect(() => {
    let stop = false;
    let made: LocalTrack[] = [];
    (async () => {
      try {
        made = source === "camera" ? await createLocalTracks({ audio: true, video: true }) : await createLocalScreenTracks({ audio: false });
        if (stop) return made.forEach((t) => t.stop());
        setTracks(made);
        const video = made.find((t) => t.kind === Track.Kind.Video);
        if (video && previewRef.current) video.attach(previewRef.current);
      } catch (e) {
        setError(source === "camera" ? "Allow camera and microphone access to go live." : errText(e));
      }
    })();
    return () => {
      stop = true;
      made.forEach((t) => t.stop());
    };
  }, [source]);
  // Publish once connected.
  useEffect(() => {
    const r = room.roomRef.current;
    if (!room.connected || !r) return;
    for (const t of tracks) void r.localParticipant.publishTrack(t).catch(() => undefined);
  }, [room.connected, tracks, room.roomRef]);
  const loadStream = useCallback(async () => {
    if (!live) return;
    try {
      setStream(await request<MarketStream>(`/streams/${live.id}`));
    } catch (e) {
      setError(errText(e));
    }
  }, [live]);
  useEffect(() => {
    onLive?.(live ? { live: true, viewers: stream?.viewers ?? 0 } : null);
  }, [live, stream?.viewers, onLive]);
  useEffect(() => {
    void loadStream();
    if (!live) return;
    const t = window.setInterval(() => void loadStream(), 3000);
    return () => window.clearInterval(t);
  }, [loadStream, live]);
  const act = async (label: string, fn: (address: string) => Promise<void>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!wallet.address) throw new Error("Connect your Solana wallet first.");
      if (!wallet.isLinked) await wallet.link();
      await fn(wallet.address);
      setNotice(label);
      await loadStream();
    } catch (e) {
      setError(operationNotice(e));
    } finally {
      setBusy(false);
    }
  };
  const goLive = () =>
    act("You're live. Share the link and fire your first bet.", async (address) => {
      setLive(await post<StreamStart>(`/groups/${group.id}/streams`, { title, wallet: solanaAccountRef(address) }));
    });
  const fireBet = () =>
    act(`Bet fired: "${question}"`, async (address) => {
      const prepared = await recovery.prepare<Pick<MarketPrepared, "transaction" | "address" | "faucet"> & { id: string }>(`/streams/${live!.id}/bets`, { question, closeInSeconds: duration, wallet: solanaAccountRef(address) });
      // Stream quick-bet creation is deliberately untracked; save the checked legacy receipt.
      const signature = await signAndSend(prepared.transaction);
      await post(`/pools/${prepared.id}/receipts`, { signature, kind: "create", wallet: solanaAccountRef(address) });
    });
  const resolve = (bet: MarketPoolSummary, outcome: "yes" | "no" | "void") =>
    act(`Called ${outcome.toUpperCase()}. Viewers can object for a minute.`, async (address) => {
      const prepared = await recovery.prepare<MarketPrepared & PreparedMeta>(`/pools/${bet.id}/propose`, { outcome, wallet: solanaAccountRef(address) });
      if(await recovery.execute(prepared,bet.id))return;
      const signature = await signAndSend(prepared.transaction);
      await post(`/pools/${bet.id}/receipts`, { signature, kind: "propose", wallet: solanaAccountRef(address) });
    });
  const end = async () => {
    if (live) await post(`/streams/${live.id}/end`).catch(() => undefined);
    tracks.forEach((t) => t.stop());
    onLive?.(null);
    onClose();
  };
  const sendChat = (text: string) => {
    void room.send({ type: "chat", text }, "chat");
    setMessages((m) => [...m.slice(-100), { id: `${Date.now()}`, from: live?.identity ?? "", name: profile.displayName, text, mine: true }]);
  };
  const remove = (m: ChatMessage) => {
    const userId = userIdOf(m.from);
    if (!userId || !live) return;
    void post(`/streams/${live.id}/remove`, { userId }).then(() => {
      setMessages((list) => list.filter((x) => x.from !== m.from));
      setNotice(`${m.name} was removed from the stream.`);
    });
  };
  const shareUrl = live ? `${window.location.origin}/app#stream=${live.id}` : "";
  return (
    <Surface
      variant={variant}
      title={live ? "You're live" : "Go live"}
      onClose={() => void end()}
      closeLabel={live ? "End stream" : "Cancel"}
      error={error}
      className="stream-sheet"
      testId="studio"
    >
      <div className="stream-layout">
        <div className="stream-main">
          <div className="stream-video">
            <video ref={previewRef} autoPlay playsInline muted data-testid="studio-preview" />
            <div className="stream-overlay">
              {live ? <span className="live-badge">LIVE</span> : <span className="chip">Preview</span>}
              {live && <span className="chip">👀 {stream?.viewers ?? 0} watching</span>}
            </div>
            <Reactions bursts={bursts} />
          </div>
          {!live ? (
            <div className="stream-setup">
              <div className="chips">
                <button className={"chip" + (source === "camera" ? " selected" : "")} onClick={() => setSource("camera")}>
                  📷 Camera
                </button>
                <button className={"chip" + (source === "screen" ? " selected" : "")} onClick={() => setSource("screen")}>
                  🖥 Screen
                </button>
              </div>
              <label className="field">
                <span>Stream title</span>
                <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <p className="small muted">
                Stream yourself or your commentary, not the match broadcast. Re-streaming match footage isn't allowed.
              </p>
              {wallet.address ? (
                <button className="button primary wide" disabled={busy || tracks.length === 0} onClick={() => void goLive()}>
                  {busy ? "Going live…" : "🔴 Go live"}
                </button>
              ) : (
                <button className="button primary wide" onClick={() => startConnect(wallet, () => setPicking(true))}>
                  ◎ Connect wallet to go live
                </button>
              )}
            </div>
          ) : (
            <div className="stream-setup">
              {notice && <p className="sledge-notice">{notice}</p>}
              <div className="sledge-share">
                <button className="button" onClick={() => void navigator.clipboard?.writeText(shareUrl).then(() => setNotice("Stream link copied."))}>
                  Copy link
                </button>
                <a className="button" href={`https://wa.me/?text=${encodeURIComponent(`I'm live on Sledge: ${title}. Watch and bet: ${shareUrl}`)}`} target="_blank" rel="noreferrer">
                  WhatsApp
                </a>
                <button className="button ghost" onClick={() => void end()}>
                  End stream
                </button>
              </div>
            </div>
          )}
        </div>
        <aside className="stream-side">
          {live && (
            <div className="stream-bet-builder">
              <PaymentRecovery compact action="pool.create"/>
              <h4 className="sledge-subhead">Fire a quick bet</h4>
              <div className="chips">
                {BET_TEMPLATES.map((t) => (
                  <button key={t} className={"chip" + (question === t ? " selected" : "")} onClick={() => setQuestion(t)}>
                    {t}
                  </button>
                ))}
              </div>
              <input aria-label="Bet question" value={question} maxLength={160} onChange={(e) => setQuestion(e.target.value)} />
              <div className="chips">
                {[60, 120, 180, 300].map((d) => (
                  <button key={d} className={"chip" + (duration === d ? " selected" : "")} onClick={() => setDuration(d)}>
                    {d / 60} min
                  </button>
                ))}
              </div>
              <button className="button primary wide" disabled={busy || recovery.hasPending(undefined,"pool.create") || question.trim().length < 5} onClick={() => void fireBet()}>
                {busy ? "Waiting for your wallet…" : "Fire bet"}
              </button>
            </div>
          )}
          {stream?.bets.slice(0, 4).map((b) => (
            <BetCard key={b.id} bet={b} now={now}>
              <PaymentRecovery compact resourceId={b.id}/>
              {b.status === "closed" && (
                <div className="actions">
                  {(["yes", "no", "void"] as const).map((o) => (
                    <button key={o} className={"button small " + (o === "void" ? "ghost" : "primary")} disabled={busy || recovery.hasPending(b.id)} onClick={() => void resolve(b, o)}>
                      {o === "void" ? "Void" : `Result: ${o.toUpperCase()}`}
                    </button>
                  ))}
                </div>
              )}
            </BetCard>
          ))}
          {live && <Chat messages={messages} canChat onSend={sendChat} onRemove={remove} />}
        </aside>
      </div>
      {picking && (
        <WalletPicker signers={wallet.signers} onClose={() => setPicking(false)} onPick={(s) => void wallet.connect(s).then(() => setPicking(false))} />
      )}
    </Surface>
  );
}

// ------------------------------------------------------------------ group stream

/** The group's live stream (if any), refreshed every few seconds for the channel list. */
export function useGroupStream(groupId: string | null, enabled = true) {
  const [live, setLive] = useState<StreamSummary | null>(null);
  const load = useCallback(async () => {
    if (!groupId) return setLive(null);
    try {
      setLive(await request<StreamSummary | null>(`/groups/${groupId}/stream`));
    } catch {
      setLive(null);
    }
  }, [groupId]);
  useEffect(() => {
    setLive(null);
    if (!enabled || !groupId) return;
    void load();
    const t = window.setInterval(() => void load(), 8000);
    return () => window.clearInterval(t);
  }, [load, enabled, groupId]);
  return { live, reload: load };
}
