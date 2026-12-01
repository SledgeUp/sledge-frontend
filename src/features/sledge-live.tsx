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
import { Bar, PoolCard, PoolSheet, SledgeSheet, WalletPicker, errText, money, until, useNow, useSolanaWallet } from "./sledge";
import { StreamViewer } from "./sledge-stream";

type OpenGroup = (groupId: string, slipId?: string) => Promise<void>;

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
        <span className="small muted">{left ? `closes in ${left}` : "closed"}</span>
      </div>
      <Bar yes={yes} no={no} />
      <div className="spread small">
        <span className="yes">YES {money(yes, 0)}</span>
        <span className="muted">{(pool?.yesPeople ?? 0) + (pool?.noPeople ?? 0)} in</span>
        <span className="no">NO {money(no, 0)}</span>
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

export function ExploreLive({ profile, onLogin, onOpenGroup }: { profile: Profile | null; onLogin: () => void; onOpenGroup: OpenGroup }) {
  const [feed, setFeed] = useState<ExploreFeed | null>(null);
  const [error, setError] = useState("");
  const [room, setRoom] = useState<string | null>(null);
  const [pool, setPool] = useState<ExplorePool | null>(null);
  const [watching, setWatching] = useState<string | null>(null);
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
  return (
    <>
      {feed && feed.streams.length > 0 && (
        <>
          <section className="section-head">
            <div>
              <h2>Live streams</h2>
              <p className="muted">Hosts call the action live. Watch, chat and back their quick bets.</p>
            </div>
          </section>
          <div className="sledge-grid">
            {feed.streams.map((s) => (
              <button key={s.id} className="sledge-card live-card stream-card" onClick={() => setWatching(s.id)}>
                <div className="spread">
                  <span className="small muted">{s.groupName}</span>
                  <span className="live-badge">LIVE</span>
                </div>
                <h4>{s.title}</h4>
                <span className="small muted">
                  {s.hostName} · 👀 {s.viewers} watching
                </span>
                {s.current ? <p className="small">Open bet: {s.current.question}</p> : <p className="small muted">Waiting for the next bet…</p>}
              </button>
            ))}
          </div>
        </>
      )}
      <section className="section-head">
        <div>
          <h2>Live now</h2>
          <p className="muted">Back a side every over or 10 minutes. Sledge opens and settles each micro-pool on Solana.</p>
        </div>
        <a className="button ghost small" href="/stats">
          Live stats ↗
        </a>
      </section>
      {error && <p className="sheet-error">{error}</p>}
      {feed?.live.length ? (
        <div className="sledge-grid">
          {feed.live.map((m) => (
            <LiveCard key={m.id} match={m} now={now} onOpen={() => setRoom(m.id)} />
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

      <section className="section-head">
        <div>
          <h2>Open pools</h2>
          <p className="muted">Questions from public groups. Join in one tap and back a side.</p>
        </div>
      </section>
      {feed?.pools.length ? (
        <div className="sledge-grid">
          {feed.pools.map((p) => (
            <div key={p.id} className="explore-item">
              <span className="small muted">{p.groupName}</span>
              <PoolCard pool={p} now={now} onOpen={() => (profile ? setPool(p) : onLogin())} />
            </div>
          ))}
        </div>
      ) : (
        <p className="small muted">{feed ? "No public pools yet. Start a public group and ask the first question." : ""}</p>
      )}

      {feed && feed.parlays.length > 0 && (
        <>
          <section className="section-head">
            <div>
              <h2>Open parlays</h2>
              <p className="muted">Pick every leg; tickets that hit split the pot.</p>
            </div>
          </section>
          <div className="sledge-grid">
            {feed.parlays.map((p) => (
              <button key={p.id} className="sledge-card" onClick={() => (profile ? void onOpenGroup(p.groupId, p.id) : onLogin())}>
                <span className="small muted">
                  {p.groupName} · {p.legCount} legs
                </span>
                <h4>{p.title}</h4>
                <div className="spread small">
                  <span>Ticket {money(p.entryFee)}</span>
                  <span>
                    {p.ticketCount} tickets · pot <b>{money(p.pot)}</b>
                  </span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {room && <MatchRoom id={room} profile={profile} onLogin={onLogin} onClose={() => setRoom(null)} />}
      {watching && <StreamViewer id={watching} profile={profile} onLogin={onLogin} onClose={() => setWatching(null)} />}
      {pool && profile && <JoinAndStake poolId={pool.id} groupId={pool.groupId} profile={profile} onClose={() => setPool(null)} />}
    </>
  );
}

/** Opens a pool from a public group: signs the wallet in if needed, joins the group, then stakes. */
export function JoinAndStake({ poolId, groupId, profile, onClose }: { poolId: string; groupId: string; profile: Profile; onClose: () => void }) {
  const [linked, setLinked] = useState<WalletLink[]>([]);
  const [picking, setPicking] = useState(false);
  const refreshLinked = useCallback(async () => setLinked(await request<WalletLink[]>("/wallets")), []);
  const wallet = useSolanaWallet(linked, refreshLinked);
  useEffect(() => {
    void refreshLinked().catch(() => {});
  }, [refreshLinked]);
  return (
    <>
      <PoolSheet id={poolId} profile={profile} wallet={wallet} joinGroupId={groupId} onConnect={() => setPicking(true)} onClose={onClose} />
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

export function MatchRoom({ id, profile, onLogin, onClose }: { id: string; profile: Profile | null; onLogin: () => void; onClose: () => void }) {
  const [match, setMatch] = useState<LiveMatch | null>(null);
  const [error, setError] = useState("");
  const [stake, setStake] = useState<{ poolId: string; groupId: string } | null>(null);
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
  if (stake && profile) return <JoinAndStake poolId={stake.poolId} groupId={stake.groupId} profile={profile} onClose={() => setStake(null)} />;
  if (!match)
    return (
      <SledgeSheet title="Match room" onClose={onClose} error={error}>
        <p className="muted">Loading the match…</p>
      </SledgeSheet>
    );
  const back = (m: LiveMarket) => {
    if (!m.pool) return;
    if (!profile) return onLogin();
    setStake({ poolId: m.pool.id, groupId: match.groupId });
  };
  const opensIn = match.next ? until(match.next.opensAt, now) : null;
  return (
    <SledgeSheet title={match.title} onClose={onClose} error={error}>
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
            <MarketLine market={match.current} now={now} />
            {until(match.current.closeAt, now) ? (
              <>
                <div className="sledge-sides">
                  <button className="sledge-side yes" onClick={() => back(match.current!)}>
                    Back YES
                  </button>
                  <button className="sledge-side no" onClick={() => back(match.current!)}>
                    Back NO
                  </button>
                </div>
                <p className="small muted">First stake comes with 50 free test USDC. No SOL needed.</p>
              </>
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
    </SledgeSheet>
  );
}
