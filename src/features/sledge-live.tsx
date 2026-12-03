"use client";
// Engineer A: the public Explore feed and live match rooms. Anyone can browse signed out; staking
// asks them to sign in, joins the public group, and opens the usual pool sheet. Live rooms replay
// real past matches (labelled) and Sledge opens a micro-pool for every over or 10-minute window.
import { useCallback, useEffect, useState } from "react";
import {
  request,
  type ExploreFeed,
  type ExplorePool,
  type LiveMarket,
  type LiveMatch,
  type LiveMatchSummary,
  type Profile,
  type WalletLink,
} from "@vertigo/consumer-contracts";
import { solanaConfigured } from "../lib/solana-wallet";
import { Bar, MarketCard, PoolSheet, Surface, WalletPicker, chance, errText, money, until, useNow, useSolanaWallet, volume } from "./sledge";

type OpenGroup = (groupId: string, slipId?: string) => Promise<void>;
type Side = "yes" | "no";
const FILTERS = ["All", "Live", "Streams", "Cricket", "Football", "Ending soon", "Parlays"] as const;
type Filter = (typeof FILTERS)[number];

function LiveBadge({ replay }: { replay: boolean }) {
  return <span className={"live-badge" + (replay ? " replay" : "")}>{replay ? "REPLAY" : "LIVE"}</span>;
}

function MarketLine({ market, now }: { market: LiveMarket; now: number }) {
  const pool = market.pool;
  const yes = BigInt(pool?.yesTotal ?? "0");
  const no = BigInt(pool?.noTotal ?? "0");
  const left = until(market.closeAt, now);
  return (
    <div className="live-market">
      <div className="spread">
        <b>{market.question}</b>
        <span className="pm-mini-chance">{chance(yes, no)}%</span>
      </div>
      <Bar yes={yes} no={no} />
      <div className="spread small">
        <span className="muted">{volume(yes + no)} USDC Vol.</span>
        <span className="muted">{(pool?.yesPeople ?? 0) + (pool?.noPeople ?? 0)} in</span>
        <span className="muted">{left ? `closes in ${left}` : "closed"}</span>
      </div>
    </div>
  );
}

function LiveCard({ match, now, onOpen }: { match: LiveMatchSummary; now: number; onOpen: () => void }) {
  return (
    <button className="sledge-card live-card" onClick={onOpen}>
      <div className="spread">
        <span className="small muted">
          {match.sport === "cricket" ? "Cricket" : "Football"} · {match.title}
        </span>
        {match.status === "finished" ? <span className="chip">Full time</span> : <LiveBadge replay={match.replay} />}
      </div>
      <h4 className="live-score">{match.scoreline}</h4>
      <span className="small muted">{match.status === "finished" ? match.result : match.clock}</span>
      {match.current ? (
        <MarketLine market={match.current} now={now} />
      ) : match.status !== "finished" ? (
        <p className="small muted">Next micro-pool opening soon…</p>
      ) : null}
    </button>
  );
}

// ------------------------------------------------------------------ explore

export function ExploreLive({
  profile,
  onLogin,
  onOpenGroup,
  onWatch,
  onRoom,
}: {
  profile: Profile | null;
  onLogin: () => void;
  onOpenGroup: OpenGroup;
  onWatch: (streamId: string) => void;
  onRoom: (matchId: string) => void;
}) {
  const [feed, setFeed] = useState<ExploreFeed | null>(null);
  const [error, setError] = useState("");
  const [pool, setPool] = useState<{ p: ExplorePool; side?: Side } | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const now = useNow(1000);
  const load = useCallback(async () => {
    try {
      setFeed(await request<ExploreFeed>("/explore"));
      setError("");
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(t);
  }, [load]);
  if (!solanaConfigured) return null;
  const show = (section: "streams" | "live" | "pools" | "parlays") =>
    filter === "All" ||
    (filter === "Streams" && section === "streams") ||
    (filter === "Live" && (section === "live" || section === "streams")) ||
    (filter === "Parlays" && section === "parlays") ||
    ((filter === "Cricket" || filter === "Football" || filter === "Ending soon") && (section === "pools" || section === "live"));
  const live = (feed?.live ?? []).filter((m) => filter !== "Cricket" && filter !== "Football" ? true : (m.sport === "cricket") === (filter === "Cricket"));
  const pools = (feed?.pools ?? [])
    .filter((p) => (filter === "Cricket" || filter === "Football" ? p.category === filter : true))
    .filter((p) => (filter === "Ending soon" ? p.status === "open" && Date.parse(p.closeAt) - now < 86_400_000 : true))
    .sort((a, b) => (filter === "Ending soon" ? Date.parse(a.closeAt) - Date.parse(b.closeAt) : 0));
  const back = (p: ExplorePool, side?: Side) => (profile ? setPool({ p, side }) : onLogin());
  return (
    <>
      <div className="chips explore-filters" role="group" aria-label="Filter markets">
        {FILTERS.map((f) => (
          <button key={f} className={"chip" + (filter === f ? " selected" : "")} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === "Live" && <span className="live-dot" aria-hidden />}
            {f}
          </button>
        ))}
      </div>
      {error && <p className="sheet-error">{error}</p>}
      {show("streams") && feed && feed.streams.length > 0 && (
        <>
          <section className="section-head">
            <div>
              <h2>Live streams</h2>
              <p className="muted">Hosts call the action live. Watch, chat and back their quick bets.</p>
            </div>
          </section>
          <div className="stream-row">
            {feed.streams.map((s) => (
              <button key={s.id} className="sledge-card live-card stream-card" onClick={() => onWatch(s.id)}>
                <div className="stream-thumb" aria-hidden>
                  <span className="live-badge">LIVE</span>
                  <span className="chip">👀 {s.viewers}</span>
                </div>
                <h4>{s.title}</h4>
                <span className="small muted">
                  {s.hostName} · {s.groupName} · 👀 {s.viewers} watching
                </span>
                {s.current ? <p className="small">Open bet: {s.current.question}</p> : <p className="small muted">Waiting for the next bet…</p>}
              </button>
            ))}
          </div>
        </>
      )}
      {show("live") && (
        <>
          <section className="section-head">
            <div>
              <h2>Live now</h2>
              <p className="muted">Back a side every over or 10 minutes. Sledge opens and settles each micro-pool on Solana.</p>
            </div>
            <a className="button ghost small" href="/stats">
              Live stats ↗
            </a>
          </section>
          {live.length ? (
            <div className="sledge-grid">
              {live.map((m) => (
                <LiveCard key={m.id} match={m} now={now} onOpen={() => onRoom(m.id)} />
              ))}
            </div>
          ) : (
            <p className="small muted">{feed ? "No live rooms right now." : "Loading live rooms…"}</p>
          )}
          {feed && feed.scores.length > 0 && (
            <div className="live-scores">
              {feed.scores.map((s) => (
                <span key={s.id} className="chip">
                  <LiveBadge replay={false} /> {s.title}: {s.scoreline || s.status}
                </span>
              ))}
              <span className="small muted">Scores: {feed.scores[0]!.source}</span>
            </div>
          )}
        </>
      )}
      {show("pools") && (
        <>
          <section className="section-head">
            <div>
              <h2>{filter === "Ending soon" ? "Ending soon" : "Open pools"}</h2>
              <p className="muted">Questions from public groups. Join in one tap and back a side.</p>
            </div>
          </section>
          {pools.length ? (
            <div className="pm-grid">
              {pools.map((p) => (
                <MarketCard key={p.id} pool={p} now={now} groupName={p.groupName} onOpen={() => back(p)} onBack={(side) => back(p, side)} />
              ))}
            </div>
          ) : (
            <p className="small muted">{feed ? "No public pools yet. Start a public group and ask the first question." : ""}</p>
          )}
        </>
      )}
      {show("parlays") && feed && feed.parlays.length > 0 && (
        <>
          <section className="section-head">
            <div>
              <h2>Open parlays</h2>
              <p className="muted">Pick every leg; tickets that hit split the pot.</p>
            </div>
          </section>
          <div className="pm-grid">
            {feed.parlays.map((p) => (
              <button key={p.id} className="pm-card pm-parlay" onClick={() => (profile ? void onOpenGroup(p.groupId, p.id) : onLogin())}>
                <span className="pm-cat">
                  <b className="pm-group">{p.groupName}</b>
                  {p.legCount} legs
                </span>
                <span className="pm-title">{p.title}</span>
                <div className="pm-foot">
                  <span>Ticket {money(p.entryFee)}</span>
                  <span>{p.ticketCount} tickets</span>
                  <span className="pm-vol">pot {money(p.pot)}</span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
      {pool && profile && (
        <JoinAndStake poolId={pool.p.id} groupId={pool.p.groupId} initialSide={pool.side} profile={profile} onClose={() => setPool(null)} />
      )}
    </>
  );
}

/** Opens a pool from a public group: signs the wallet in if needed, joins the group, then stakes. */
export function JoinAndStake({
  poolId,
  groupId,
  profile,
  onClose,
  initialSide,
  join = true,
}: {
  poolId: string;
  groupId: string;
  profile: Profile;
  onClose: () => void;
  initialSide?: Side;
  /** Join the (public) group before staking. Off for people already in the group. */
  join?: boolean;
}) {
  const [linked, setLinked] = useState<WalletLink[]>([]);
  const [picking, setPicking] = useState(false);
  const refreshLinked = useCallback(async () => setLinked(await request<WalletLink[]>("/wallets")), []);
  const wallet = useSolanaWallet(linked, refreshLinked);
  useEffect(() => {
    void refreshLinked().catch(() => {});
  }, [refreshLinked]);
  return (
    <>
      <PoolSheet
        key={poolId}
        id={poolId}
        initialSide={initialSide}
        profile={profile}
        wallet={wallet}
        joinGroupId={join ? groupId : undefined}
        onConnect={() => setPicking(true)}
        onClose={onClose}
      />
      {picking && (
        <WalletPicker
          signers={wallet.signers}
          onClose={() => setPicking(false)}
          onPick={(s) => void wallet.connect(s).then(() => setPicking(false))}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------------ match room

export function MatchRoom({
  id,
  profile,
  onLogin,
  onClose,
  variant = "sheet",
}: {
  id: string;
  profile: Profile | null;
  onLogin: () => void;
  onClose: () => void;
  variant?: "sheet" | "pane";
}) {
  const [match, setMatch] = useState<LiveMatch | null>(null);
  const [error, setError] = useState("");
  const [stake, setStake] = useState<{ poolId: string; groupId: string; side?: Side } | null>(null);
  const now = useNow(1000);
  const load = useCallback(async () => {
    try {
      setMatch(await request<LiveMatch>(`/live/${id}`));
    } catch (e) {
      setError(errText(e));
    }
  }, [id]);
  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 3000);
    return () => window.clearInterval(t);
  }, [load]);
  // The stake sheet opens over the room, so the scoreboard keeps updating underneath.
  const stakeSheet = stake && profile && (
    <JoinAndStake poolId={stake.poolId} groupId={stake.groupId} initialSide={stake.side} profile={profile} onClose={() => setStake(null)} />
  );
  if (!match)
    return (
      <Surface variant={variant} title="Match room" onClose={onClose} error={error} testId="match-pane" className="match-pane">
        <p className="muted">Loading the match…</p>
      </Surface>
    );
  const back = (m: LiveMarket, side?: Side) => {
    if (!m.pool) return;
    if (!profile) return onLogin();
    setStake({ poolId: m.pool.id, groupId: match.groupId, side });
  };
  const opensIn = match.next ? until(match.next.opensAt, now) : null;
  return (
    <>
    <Surface variant={variant} title={match.title} onClose={onClose} error={error} testId="match-pane" className="match-pane">
      <div className="sledge-detail">
        <div className="live-header">
          <div className="spread">
            <span className="small muted">
              {match.home} v {match.away}
            </span>
            {match.status === "finished" ? <span className="chip">Full time</span> : <LiveBadge replay={match.replay} />}
          </div>
          <h3 className="live-score big">{match.scoreline}</h3>
          <span className="muted">{match.status === "finished" ? match.result : match.clock}</span>
          {match.cricket && match.cricket.lastOvers.length > 0 && (
            <div className="live-overs" aria-label="Runs in recent overs">
              {match.cricket.lastOvers.map((o) => (
                <span key={o.n} className={"chip" + (o.runs >= 10 ? " hit" : "") + (o.wickets ? " wicket" : "")}>
                  Ov {o.n}: {o.runs}
                  {o.wickets ? ` · ${o.wickets}W` : ""}
                </span>
              ))}
            </div>
          )}
          {match.football && match.football.goals.length > 0 && (
            <div className="live-overs" aria-label="Goals">
              {match.football.goals.map((g, i) => (
                <span key={i} className="chip hit">
                  ⚽ {g.minute}′ {g.player ?? g.team}
                  {g.penalty ? " (pen)" : ""}
                </span>
              ))}
            </div>
          )}
        </div>

        {match.current ? (
          <div className="live-current">
            <h4 className="sledge-subhead">Open now</h4>
            {match.current.pool ? (
              <MarketCard
                pool={match.current.pool}
                now={now}
                compact
                onOpen={() => back(match.current!)}
                onBack={until(match.current.closeAt, now) ? (side) => back(match.current!, side) : undefined}
              />
            ) : (
              <MarketLine market={match.current} now={now} />
            )}
            {until(match.current.closeAt, now) ? (
              <p className="small muted">First stake comes with 50 free test USDC. No SOL needed.</p>
            ) : (
              <p className="small muted">Entries closed. The next micro-pool opens with the next {match.sport === "cricket" ? "over" : "window"}.</p>
            )}
          </div>
        ) : match.status !== "finished" ? (
          <p className="callout">Next micro-pool {opensIn ? `opens in ${opensIn}` : "opening soon"}.</p>
        ) : null}
        {match.next && match.current && (
          <p className="small muted">
            Up next: {match.next.question} {opensIn ? `(opens in ${opensIn})` : ""}
          </p>
        )}

        <h4 className="sledge-subhead">Micro-pools</h4>
        {match.markets.length ? (
          <ul className="live-history">
            {match.markets.map((m) => (
              <li key={m.slot}>
                <button className="link-row" disabled={!m.pool} onClick={() => back(m)}>
                  <span>{m.question}</span>
                  <b className={m.outcome ?? ""}>
                    {m.outcome ? m.outcome.toUpperCase() : Date.parse(m.closeAt) > now ? "Open" : "Waiting for result"}
                  </b>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">The first micro-pool opens with the next over or window.</p>
        )}

        <p className="small muted">
          {match.replay ? "Replay of a real match. " : ""}Match data:{" "}
          <a href={match.sourceUrl} target="_blank" rel="noreferrer">
            {match.source}
          </a>
          . Results are proposed by Sledge from this data; anyone who staked can object during the window.
        </p>
      </div>
    </Surface>
    {stakeSheet}
    </>
  );
}
