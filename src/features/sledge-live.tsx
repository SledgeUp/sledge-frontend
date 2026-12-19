"use client";
// Engineer A: the public Explore feed and live match rooms. Anyone can browse signed out; staking
// asks them to sign in, joins the public group, and opens the usual pool sheet. Live rooms replay
// real past matches (labelled) and Sledge opens a micro-pool for every over or 10-minute window.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  request,

  type ExplorePool,
  type LiveMarket,
  type LiveMatch,
  type LiveMatchSummary,
  type Profile,
  type WalletLink,
} from "@vertigo/consumer-contracts";
import { solanaConfigured } from "../lib/solana-wallet";
import type { PredictionIntent } from "../lib/prediction-intent";
import {useFeed} from "./use-feed";
import {isOpen} from "../lib/open-pool";
import {scene} from "./event-photo";
import { FeaturedMarkets } from "./featured-markets";
import { InterfaceIcon } from "./interface-icon";
import { initials } from "./shell";
import { Bar, MarketCard, PoolSheet, Surface, WalletPicker, startConnect, yesStakeShare, errText, money, until, useNow, useSolanaWallet, volume } from "./sledge";

type OpenGroup = (groupId: string, slipId: string) => Promise<void>;
type Side = "yes" | "no";
const FILTERS = ["All", "Cricket", "Football", "Live", "Streams", "Ending soon", "Parlays", "Saved", "Results"] as const;
type Filter = (typeof FILTERS)[number];
const savedMarketKey = "sledge-saved-pools";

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
        <span className="pm-mini-chance">{yes + no > 0n ? `${yesStakeShare(yes, no)}% of stakes on Yes` : "No stakes yet"}</span>
      </div>
      <Bar yes={yes} no={no} />
      <div className="spread small">
        <span className="muted">{volume(yes + no)} test USDC staked</span>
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
  onCreateGroup,
  onBrowseGroups,
  onOpenGroup,
  onWatch,
  onRoom,
  onboarding, nextAction,
}: {
  profile: Profile | null;
  onLogin: (intent: PredictionIntent) => void;
  onCreateGroup: () => void;
  onBrowseGroups: () => void;
  onOpenGroup: OpenGroup;
  onWatch: (streamId: string) => void;
  onRoom: (matchId: string) => void;
  onboarding?: ReactNode; nextAction?:ReactNode;
}) {
  const {feed,error,load}=useFeed();
  const [pool, setPool] = useState<{ p: ExplorePool; side?: Side } | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const [order, setOrder] = useState("Trending");
  const [query, setQuery] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const [openingParlay, setOpeningParlay] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const now = useNow(1000);
  useEffect(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(savedMarketKey) ?? "[]");
      if (Array.isArray(value)) setSaved(value.filter((id): id is string => typeof id === "string").slice(0, 100));
    } catch { /* The shortlist is optional when browser storage is unavailable. */ }
  }, []);
  const [restored,setRestored]=useState(false);
  const browseKey="sledge:browse:"+(profile?.id??"guest");
  useEffect(()=>{
    try{
      const cached=JSON.parse(sessionStorage.getItem(browseKey)||"null");
      if(cached && performance.now()-cached.at<600000 && performance.timeOrigin===cached.session){
        if(FILTERS.includes(cached.filter))setFilter(cached.filter);
        setQuery(cached.query);
      }
    }catch{/* storage is optional */}
    setRestored(true);
  },[browseKey]);
  useEffect(()=>{
    if(!restored || !feed)return;
    const parent=document.querySelector(".explore-stage")?.parentElement;
    let target=parent;
    while(target && !/(auto|scroll)/.test(getComputedStyle(target).overflowY)) target=target.parentElement;
    const area=target||document.scrollingElement;
    if(!area)return;
    try {
      const saved=JSON.parse(sessionStorage.getItem(browseKey)||"null");
      if(saved?.session===performance.timeOrigin && saved.filter===filter && saved.query===query && performance.now()-saved.at<600000)area.scrollTop=saved.top;
    }catch{/* storage is optional */}
    function save(){
      try{sessionStorage.setItem(browseKey,JSON.stringify({session:performance.timeOrigin,query,filter,top:area?.scrollTop,at:performance.now()}))}catch{/* optional */}
    }
    const node=target||window;
    save();node.addEventListener("scroll",save,{passive:true});
    return ()=>node.removeEventListener("scroll",save);
  },[restored,!!feed,filter,query,browseKey]);
  if (!solanaConfigured) return null;
  const show = (section: "streams" | "live" | "pools" | "parlays") =>
    (query.trim() ? section === "pools" : filter === "All" && (section!=="parlays" || !!feed?.parlays.some(p=>isOpen(p,now)))) ||
    (filter === "Streams" && section === "streams") ||
    (filter === "Live" && (section === "live" || section === "streams")) ||
    (filter === "Parlays" && section === "parlays") ||
    ((filter === "Cricket" || filter === "Football") && (section === "pools" || section === "live")) ||
    ((filter === "Saved" || filter === "Results" || filter === "Ending soon") && section === "pools");
  const live = (feed?.live ?? []).filter((m) => filter !== "Cricket" && filter !== "Football" ? true : (m.sport === "cricket") === (filter === "Cricket"));
  const pools = (feed?.pools ?? [])
    .filter((p) => filter==="Saved" || (filter==="Results" ? !isOpen(p,now) : isOpen(p,now)))
    .filter((p) => `${p.question} ${p.groupName} ${p.category}`.toLowerCase().includes(query.trim().toLowerCase()))
    .filter((p) => filter !== "Saved" || saved.includes(p.id))
    .filter((p) => (filter === "Cricket" || filter === "Football" ? p.category === filter : true))
    .filter((p) => (filter === "Ending soon" ? p.status === "open" && Date.parse(p.closeAt) > now && Date.parse(p.closeAt) - now < 86_400_000 : true))
    .sort((a, b) => (filter === "Ending soon" ? Date.parse(a.closeAt) - Date.parse(b.closeAt) : 0));
  const biggest=[...pools].sort((a,b)=> Number((BigInt(b.yesTotal)+BigInt(b.noTotal))-(BigInt(a.yesTotal)+BigInt(a.noTotal))));
  const stories = [...new Map([...biggest].reverse().map(p=>[scene(p.question,p.category),p])).values()].reverse().slice(0,3);
  const visible = order==="Biggest pools"?biggest:order==="Closing soon"?[...pools].sort((a,b)=>Date.parse(a.closeAt)-Date.parse(b.closeAt)):pools;
  const showHighlights = filter === "All" && !query;
  const mostPlayed = showHighlights
    ? [...pools]
        .filter(pool => pool.yesPeople + pool.noPeople > 0)
        .sort((a, b) => b.yesPeople + b.noPeople - (a.yesPeople + a.noPeople))
        .slice(0, 3)
    : [];
  const openParlays=feed?.parlays.filter(p=>isOpen(p,now))??[];
  const featuredParlay = openParlays[0];
  const groups = [...new Set((feed?.pools ?? []).map((p) => p.groupName))].slice(0, 3);
  const toggleSaved = (id: string) => {
    const next = saved.includes(id) ? saved.filter((value) => value !== id) : [id, ...saved].slice(0, 100);
    setSaved(next);
    try { localStorage.setItem(savedMarketKey, JSON.stringify(next)); } catch { /* Saving still works for this visit. */ }
  };
  const back = (p: ExplorePool, side?: Side) => profile
    ? setPool({ p, side })
    : onLogin({ kind: "pool", groupId: p.groupId, poolId: p.id, side });
  const openParlay = async (groupId: string, parlayId: string) => {
    if (!profile) return onLogin({ kind: "parlay", groupId, parlayId });
    if (openingParlay) return;
    setOpeningParlay(parlayId);
    setActionError("");
    try {
      await onOpenGroup(groupId, parlayId);
    } catch (error) {
      setActionError(errText(error));
    } finally {
      setOpeningParlay(null);
    }
  };
  return (
    <>
      {nextAction}
      <div className="explore-toolbar">
      <div className="chips explore-filters" role="group" aria-label="Filter markets">
        {FILTERS.filter(f=>f!=="Streams" || !!feed?.streams?.length).map((f) => (
          <button key={f} className={"chip" + (filter === f ? " selected" : "")} aria-pressed={filter === f} onClick={() => {setFilter(f);setOrder("Trending")}}>
            {f === "Saved" && <InterfaceIcon name="bookmark" filled={filter === f} />}
            {f === "Live" ? "Match rooms" : f}{f === "Saved" && saved.length > 0 ? ` ${saved.length}` : ""}
          </button>
        ))}
      </div>
      <label className="market-search">
        <InterfaceIcon name="search" />
        <input type="search" aria-label="Search pools" placeholder="Search pools" value={query} onChange={(event) => {
          setQuery(event.target.value);
          if (filter === "Live" || filter === "Streams" || filter === "Parlays") setFilter("All");
        }} />
      </label>
      </div>
      <div className="explore-stage" hidden={!showHighlights}>
        {!feed && !error ? (
          <div className="race-loading" aria-label="Loading featured pool" />
        ) : (
          <FeaturedMarkets
            saved={saved}
            onSave={toggleSaved}
            pools={feed?.pools ?? []}
            now={now}
            onCreateGroup={onCreateGroup}
            onOpen={back}
          />
        )}
      </div>
      {onboarding}
      {showHighlights && stories.length > 0 && (
        <section className="panorama">
          <h2>In play</h2>
          <div>
            {stories.map(pool => (
              <button
                key={pool.id}
                onClick={() => back(pool)}
                style={{
                  backgroundImage: `linear-gradient(#0006,#0002 22%,#070707f5),url(/pulse/${scene(pool.question, pool.category)}.jpg)`,
                }}
              >
                <span>{pool.category} · {until(pool.closeAt, now)} left</span>
                <strong>{pool.groupName}</strong>
                <small>{pool.question}</small>
              </button>
            ))}
          </div>
        </section>
      )}
      {mostPlayed.length > 0 && (
        <section className="panorama-most">
          <h2>Most played</h2>
          <div className="panorama-most-grid">
            {mostPlayed.map(pool => (
              <button className="panorama-summary" key={pool.id} onClick={() => back(pool)}>
                <span className="panorama-summary-head">
                  <img src={`/pulse/${scene(pool.question, pool.category)}.jpg`} alt="" width={44} height={44} />
                  <span>
                    <b>{pool.question}</b>
                    <small>{pool.groupName} · {until(pool.closeAt, now)} left</small>
                  </span>
                </span>
                <Bar yes={BigInt(pool.yesTotal)} no={BigInt(pool.noTotal)} />
                <small>{volume(BigInt(pool.yesTotal) + BigInt(pool.noTotal))} test USDC staked</small>
              </button>
            ))}
          </div>
        </section>
      )}
      {showHighlights && (
        <aside className="explore-social panorama-community" aria-label="Play with friends">
          {featuredParlay && (
            <button className="feature-ticket" aria-label={`Open parlay: ${featuredParlay.title}`} disabled={!!openingParlay}
              onClick={() => void openParlay(featuredParlay.groupId, featuredParlay.id)}>
              <span className="ticket-tag"><InterfaceIcon name="picks" /> Shared parlay</span>
              <strong>{featuredParlay.title}</strong>
              <span className="ticket-track" aria-hidden="true">
                {Array.from({ length: featuredParlay.legCount }, (_, i) => <i key={i}>{i + 1}</i>)}
              </span>
              <span className="ticket-end"><span>{featuredParlay.legCount} legs · {money(featuredParlay.entryFee)} test USDC</span><InterfaceIcon name="chevron" /></span>
            </button>
          )}
          <button className="feature-groups" onClick={onBrowseGroups}>
            <span className="group-stack" aria-hidden="true">{groups.length ? groups.map((name) => <i key={name}>{initials(name)}</i>) : <InterfaceIcon name="groups" />}</span>
            <span><b>Find your group</b><small>Browse groups or start your own</small></span><InterfaceIcon name="chevron" />
          </button>
        </aside>
      )}
      {error && (
        <div className="feed-feedback" role="status">
          <p>{feed ? "Couldn’t refresh markets. Showing the last update." : "Markets are temporarily unavailable."}</p>
          <button className="button small" onClick={() => void load()}>Retry</button>
        </div>
      )}
      {!feed && !error && <p className="feed-feedback" role="status">Loading markets…</p>}
      {actionError && <p className="sheet-error" role="alert">{actionError}</p>}
      {show("pools") && feed && (
        <>
          <section className="section-head">
            <div>

              <h2>{filter === "Results" ? "Closed pools" : filter === "Saved" ? "Saved pools" : filter === "Ending soon" ? "Ending soon" : "Open pools"}</h2>
              <p className="muted">{filter === "Results" ? "Follow proposed and final results." : filter === "Saved" ? "Your shortlist on this browser." : "Pick a side in a pool from a public group."}</p>
            </div>
            {filter==="All"&&pools.length>1?<div className="pulse-sort" role="group" aria-label="Sort pools">
              {["Trending","Closing soon","Biggest pools"].map(label=><button key={label} aria-pressed={label===order} onClick={()=>setOrder(label)}>{label}</button>)}
            </div>:<span className="pool-count">{pools.length} {pools.length === 1 ? "pool" : "pools"}</span>}
          </section>
          {pools.length ? (
            <div className="pm-grid pulse-grid">
              {visible.map((p) => (
                <MarketCard key={p.id} pool={p} now={now} groupName={p.groupName} onOpen={() => back(p)} onBack={(side) => back(p, side)}
                  saved={saved.includes(p.id)} onSave={() => toggleSaved(p.id)} />
              ))}
            </div>
          ) : (
            <div className="feed-feedback">
              <p>{filter === "Saved" && !query.trim() ? "Save a pool to find it here while it’s open." : (filter === "All" && !query.trim()) ? "No public pools are open right now." : "No open pools match this search."}</p>
              <button className="button small" onClick={() => { if (filter === "All" && !query.trim()) onBrowseGroups(); else { setFilter("All"); setQuery(""); } }}>
                {filter === "All" && !query.trim() ? "Find a group" : "Browse all pools"}
              </button>
            </div>
          )}
        </>
      )}
      {show("streams") && !query.trim() && feed && feed.streams.length > 0 && (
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
      {show("live") && !query.trim() && feed && (live.length > 0 || feed.scores.length > 0 || filter === "Live") && (
        <>
          <section className="section-head">
            <div>
              <h2>Match rooms</h2>
              <p className="muted">Follow the score and make a pick as play unfolds.</p>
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
            <p className="feed-feedback">No match rooms are open right now.</p>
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
      {show("parlays") && !query.trim() && feed && (openParlays.length > 0 || filter === "Parlays") && (
        <>
          <section className="section-head">
            <div>
              <h2>Open parlays</h2>
              <p className="muted">Pick multiple outcomes on one ticket. Enter solo or share it with friends.</p>
            </div>
          </section>
          {!openParlays.length && <p className="feed-feedback">No public parlays are open right now.</p>}
          <div className="pm-grid">
            {openParlays.map((p) => (
              <button key={p.id} className="pm-card pm-parlay" disabled={!!openingParlay} onClick={() => void openParlay(p.groupId, p.id)}>
                <span className="pm-cat">
                  <b className="pm-group">{p.groupName}</b>
                  {p.legCount} legs
                </span>
                <span className="pm-title">{openingParlay === p.id ? "Opening parlay…" : p.title}</span>
                <div className="pm-foot">
                  <span>{money(p.entryFee)} test USDC per ticket</span>
                  <span>{p.ticketCount} tickets</span>
                  <span className="pm-vol">pot {money(p.pot)}</span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
      {filter === "Streams" && feed && !feed.streams.length && <p className="feed-feedback">No public groups are streaming right now.</p>}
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
  initialAmount,
  onDraftChange,
  join = true,
}: {
  poolId: string;
  groupId: string;
  profile: Profile;
  onClose: () => void;
  initialSide?: Side;
  initialAmount?:string;
  onDraftChange?:(side:Side,amount:string)=>void;
  /** Join the (public) group before staking. Off for people already in the group. */
  join?: boolean;
}) {
  const [linked, setLinked] = useState<WalletLink[]>([]);
  const [picking, setPicking] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState("");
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
        initialAmount={initialAmount}
        onDraftChange={onDraftChange}
        profile={profile}
        wallet={wallet}
        joinGroupId={join ? groupId : undefined}
        onConnect={() => startConnect(wallet, () => { setConnectError(""); setPicking(true); })}
        onClose={onClose}
      />
      {picking && (
        <WalletPicker
          signers={wallet.signers}
          busy={connecting}
          error={connectError}
          onClose={() => { if (!connecting) setPicking(false); }}
          onPick={async (signer) => {
            setConnecting(true);
            setConnectError("");
            try {
              await wallet.connect(signer);
              setPicking(false);
            } catch (error) {
              setConnectError(errText(error));
            } finally {
              setConnecting(false);
            }
          }}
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
  onLogin: (intent: PredictionIntent) => void;
  onClose: () => void;
  variant?: "sheet" | "pane";
}) {
  const [match, setMatch] = useState<LiveMatch | null>(null);
  const [error, setError] = useState("");
  const [stake, setStake] = useState<{ poolId: string; groupId: string; side?: Side } | null>(null);
  const now = useNow(1000);
  const [quiet,setQuiet]=useState(false);
  const [received,setReceived]=useState(0);
  const active=useRef<AbortController|null>(null);
  const load = useCallback(async () => {
    if(document.hidden || active.current)return;
    const ctrl=new AbortController();
    active.current=ctrl;
    try {
      const data=await request<LiveMatch>("/live/"+id,{signal:AbortSignal.any([ctrl.signal, AbortSignal.timeout(12000)])});
      if(!ctrl.signal.aborted){setMatch(data);setReceived(Date.now());setError("")}
    } catch (e) {
      if(!ctrl.signal.aborted)setError(errText(e));
    } finally{
      if(active.current===ctrl)active.current=null;
    }
  }, [id]);
  useEffect(() => {
    setMatch(null);setReceived(0);setError("");
    void load();
    const t = window.setInterval(load, 3000);
    document.addEventListener("visibilitychange",load);
    return () => {
      window.clearInterval(t);
      active.current?.abort();active.current=null;
      document.removeEventListener("visibilitychange",load);
    };
  }, [load]);
  // The stake sheet opens over the room, so the scoreboard keeps updating underneath.
  const stakeSheet = stake && profile && (
    <JoinAndStake poolId={stake.poolId} groupId={stake.groupId} initialSide={stake.side} profile={profile} onClose={() => setStake(null)} />
  );
  if (!match)
    return (
      <Surface variant={variant} title="Match room" onClose={onClose} error={error} testId="match-pane" className="match-pane">
        {error ? <button className="button" onClick={() => void load()}>Retry match</button> : <p className="muted" role="status">Loading the match…</p>}
      </Surface>
    );
  const back = (m: LiveMarket, side?: Side) => {
    if (!m.pool) return;
    if (!profile) return onLogin({ kind: "pool", poolId: m.pool.id, groupId: match.groupId, matchId: id, side });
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
          <div className="live-settings">
            <small>Checked {Math.max(0,Math.floor((now-received)/1000))}s ago</small>
            <button className="button small" aria-pressed={quiet} onClick={()=>setQuiet(!quiet)}>Quiet mode {quiet?"on":"off"}</button>
          </div>
          <span className="muted">{match.status === "finished" ? match.result : match.clock}</span>
          {!quiet && match.cricket && match.cricket.lastOvers.length > 0 && (
            <div className="live-overs" aria-label="Runs in recent overs">
              {match.cricket.lastOvers.map((o) => (
                <span key={o.n} className={"chip" + (o.runs >= 10 ? " hit" : "") + (o.wickets ? " wicket" : "")}>
                  Ov {o.n}: {o.runs}
                  {o.wickets ? ` · ${o.wickets}W` : ""}
                </span>
              ))}
            </div>
          )}
          {!quiet && match.football && match.football.goals.length > 0 && (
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

        {!quiet && <><h4 className="sledge-subhead">Micro-pools</h4>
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
        )}</>}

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
