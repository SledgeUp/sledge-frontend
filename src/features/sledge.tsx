"use client";
// Engineer A: Solana-settled pools inside groups. Money only moves in transactions the user's
// wallet signs; the Sledge relayer pays the network fees, so nobody needs SOL.
import {isOpen} from "../lib/open-pool";
import { PaymentRecovery, useRecovery, operationNotice, type PreparedMeta } from "./transaction-recovery";
import { PersonalSettlements } from "./operations-dashboard";
import { Select, minuteOptions } from "./select";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CaseComposer } from "./care";
import {
  describeRule,
  objectionReasons,
  request,
  type ResolutionEvent,
  type ResolutionFixtures,
  type ResolutionRule,
  type GroupDetail,
  type MarketPool,
  type MarketPoolSummary,
  type MarketPrepared,
  type MarketReceipt,
  type Profile,
  type WalletLink,
} from "@vertigo/consumer-contracts";
import {
  connectSolana,
  discoverSolanaWallets,
  linkSolanaWallet,
  onSolanaAccount,
  signAndSend,
  solanaAccountRef,
  solanaCluster,
  solanaConfigured,
  type SolanaSigner,
} from "../lib/solana-wallet";
import { winningPoolReturn } from "../lib/pool-return";
import { InterfaceIcon } from "./interface-icon";
import { scene } from "./event-photo";
import { OddsChart } from "./odds-chart";
import { ShareCard } from "./share-card";

export const post = <T,>(path: string, data: unknown = {}) => request<T>(path, { method: "POST", body: JSON.stringify(data) });
export const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
const UNIT = 1_000_000n;
export const money = (minor: string | bigint, dp = 2) => {
  const v = BigInt(minor);
  const whole = v / UNIT;
  const frac = (v % UNIT).toString().padStart(6, "0").slice(0, dp);
  return `${whole.toLocaleString("en-US")}${dp ? "." + frac : ""}`;
};
/** Exact minor-unit amount for a decimal input, without grouping separators. */
export const amountInput = (minor: string) => money(minor, 6).replaceAll(",", "").replace(/\.?0+$/, "");
export const parseMoney = (text: string) => {
  const m = text.trim().match(/^(\d{1,9})(?:\.(\d{0,6}))?$/);
  if (!m) throw new Error("Enter an amount like 5 or 2.50");
  return BigInt(m[1]!) * UNIT + BigInt((m[2] ?? "").padEnd(6, "0") || "0");
};
export const short = (a: string) => a.slice(0, 4) + "…" + a.slice(-4);
export function until(iso: string, now: number) {
  const s = Math.ceil((Date.parse(iso) - now) / 1000);
  if (s <= 0) return null;
  if (s < 90) return `${s}s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  if (s < 172800) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} d`;
}
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const sync=()=>{if(!document.hidden)setNow(Date.now())};
    const t = window.setInterval(sync, ms);
    document.addEventListener("visibilitychange",sync);
    return () => {window.clearInterval(t);document.removeEventListener("visibilitychange",sync)};
  }, [ms]);
  return now;
}
/** Percentage of deposited stake on Yes. A neutral bar is used for an unfunded pool. */
export const yesStakeShare = (yes: bigint, no: bigint) => (yes + no === 0n ? 50 : Number((yes * 100n) / (yes + no)));
/** Volume in whole test USDC, with a k suffix from 10,000. */
export const volume = (minor: bigint) => {
  const whole = Number(minor / UNIT);
  return whole >= 10_000 ? `${(whole / 1000).toFixed(whole >= 100_000 ? 0 : 1)}k` : whole.toLocaleString("en-US");
};

export function SledgeSheet({
  title,
  children,
  onClose,
  error,
  className,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  error?: string;
  className?: string;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId=useId();
  useEffect(() => {
    const d = ref.current;
    const trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
    if (d && !d.open) d.showModal();
    return () => {
      if (d?.open) d.close();
      if(trigger?.isConnected)trigger.focus();
    };
  }, []);
  return (
    <dialog ref={ref} className={"sheet sledge-sheet" + (className ? " " + className : "")} aria-labelledby={titleId} onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
      <div className="sheet-header">
        <h2 id={titleId}>{title}</h2>
        <button className="icon" aria-label="Close" onClick={onClose} disabled={busy}>
          ×
        </button>
      </div>
      {error && (
        <p className="sheet-error" role="alert">
          {error}
        </p>
      )}
      {children}
    </dialog>
  );
}

/** A sheet (modal dialog) or a pane inside the main column, with the same content. */
export function Surface({
  variant = "sheet",
  title,
  onClose,
  closeLabel,
  error,
  className,
  testId,
  children,
}: {
  variant?: "sheet" | "pane";
  title: string;
  onClose: () => void;
  closeLabel?: string;
  error?: string;
  className?: string;
  testId?: string;
  children: ReactNode;
}) {
  if (variant === "sheet")
    return (
      <SledgeSheet title={title} onClose={onClose} error={error} className={className}>
        {children}
      </SledgeSheet>
    );
  return (
    <section className={"pane" + (className ? " " + className : "")} data-testid={testId} aria-label={title}>
      <header className="pane-header">
        <h2>{title}</h2>
        <button className="button ghost small" onClick={onClose}>
          {closeLabel ?? "Leave"}
        </button>
      </header>
      {error && (
        <p className="sheet-error" role="alert">
          {error}
        </p>
      )}
      {children}
    </section>
  );
}

export function Bar({ yes, no, large }: { yes: bigint; no: bigint; large?: boolean }) {
  const pct = yesStakeShare(yes, no);
  return (
    <div className={"sledge-bar" + (large ? " large" : "") + (yes + no === 0n ? " unfunded" : "")} role="img" aria-label={yes + no === 0n ? "No stakes yet" : `Stake split: Yes ${pct}%, No ${100 - pct}%`}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

export function StatusChip({ status, outcome, closeAt, now }: { status: MarketPool["status"]; outcome: string; closeAt: string; now: number }) {
  const left = until(closeAt, now);
  const text =
    status === "pending"
      ? "Confirming…"
      : status === "open"
        ? left
          ? `Open · closes in ${left}`
          : "Closing"
        : status === "closed"
          ? "Waiting for result"
          : status === "proposed"
            ? "Result proposed"
            : status === "disputed"
              ? "Disputed"
              : outcome === "void"
                ? "Void"
                : `Resolved · ${outcome.toUpperCase()}`;
  return <span className={"chip sledge-chip sledge-" + status}>{text}</span>;
}

// ------------------------------------------------------------------ wallet

export function useSolanaWallet(linked: WalletLink[], onLinked: () => Promise<void> | void) {
  const [signers, setSigners] = useState<SolanaSigner[]>([]);
  const [address, setAddress] = useState<string | null>(null);
  const [preferredId, setPreferredId] = useState<string | null>(null);
  useEffect(() => {
    if (!linked.length) { setPreferredId(null); return; }
    let active=true;
    void request<{preferredWallet:string|null}>("/account/details").then(d=>{if(active)setPreferredId(d.preferredWallet);}).catch(()=>{if(active)setPreferredId(null);});
    return ()=>{active=false;};
  }, [linked]);
  const preferred=linked.find(w=>w.id===preferredId && w.namespace==="solana" && w.network===solanaCluster)?.address ?? null;
  useEffect(() => (solanaConfigured ? discoverSolanaWallets(setSigners) : undefined), []);
  useEffect(() => {
    const off = onSolanaAccount(setAddress);
    return () => {
      off();
    };
  }, []);
  const isLinked = !!address && linked.some((w) => w.namespace === "solana" && w.network === solanaCluster && w.address === address);
  const connect = async (s: SolanaSigner) => {
    await connectSolana(s);
  };
  const link = async () => {
    await linkSolanaWallet();
    await onLinked();
  };
  return { signers, address, isLinked, preferred, connect, link };
}

/** One wallet installed: connect it straight away (its own approval is the only prompt).
 *  Several, or a failure: fall back to the picker. Avoids stacking a picker on a sheet. */
export function startConnect(wallet: { signers: SolanaSigner[]; connect: (s: SolanaSigner) => Promise<void> }, openPicker: () => void) {
  const only = wallet.signers.length === 1 ? wallet.signers[0] : undefined;
  if (!only) return openPicker();
  void wallet.connect(only).catch(() => openPicker());
}

export function WalletPicker({ signers, onPick, onClose, busy, error }: { signers: SolanaSigner[]; onPick: (s: SolanaSigner) => void; onClose: () => void; busy?: boolean; error?: string }) {
  return (
    <SledgeSheet title="Connect a Solana wallet" onClose={onClose} error={error} busy={busy}>
      <p className="muted">Sledge settles pools on Solana {solanaCluster}. You never need SOL: we cover network fees.</p>
      {signers.map((s) => (
        <button key={s.name} className="button login-button" disabled={busy} onClick={() => onPick(s)}>
          {s.icon ? <img src={s.icon} alt="" width={20} height={20} /> : <span>◎</span>}
          {s.name}
          <span>→</span>
        </button>
      ))}
      {!signers.length && (
        <p className="callout">
          No Solana wallet found. Install Phantom or Solflare, switch it to {solanaCluster}, then reload.
        </p>
      )}
    </SledgeSheet>
  );
}

export function WalletChip({ wallet, onConnect, busy }: { wallet: ReturnType<typeof useSolanaWallet>; onConnect: () => void; busy?: boolean }) {
  if (!wallet.address)
    return (
      <button className="button" disabled={busy} onClick={onConnect}>
        ◎ {wallet.preferred ? "Connect · "+short(wallet.preferred) : "Connect wallet"}
      </button>
    );
  return (
    <span className="sledge-wallet">
      <span className="wallet-address" title={wallet.preferred===wallet.address?"Preferred wallet":wallet.preferred?"Preferred: "+wallet.preferred:undefined}>◎ {short(wallet.address)}{wallet.preferred===wallet.address?" · Preferred":""}</span>
      {!wallet.isLinked && (
        <button className="button primary" disabled={busy} onClick={() => void wallet.link()}>
          Verify wallet
        </button>
      )}
    </span>
  );
}

// ------------------------------------------------------------------ pools in a group

export function SledgePools({ group, profile, roomId, compact, fromChat }: { fromChat?:string; group: GroupDetail; profile: Profile; roomId?: string; compact?: boolean }) {
  const [all, setPools] = useState<MarketPoolSummary[]>([]);
  const pools = roomId ? all.filter((p) => p.roomId === roomId) : all;
  const [linked, setLinked] = useState<WalletLink[]>([]);
  const [openPool, setOpenPool] = useState<{ id: string; side?: "yes" | "no" } | null>(null);
  const setOpen = (id: string | null, side?: "yes" | "no") => setOpenPool(id ? { id, side } : null);
  const [creating, setCreating] = useState<{ source?: MarketPool;question?:string } | null>(()=>fromChat?{question:fromChat}:null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const now = useNow(1000);
  const canCreate = group.role === "owner" || group.role === "host";
  const refreshLinked = useCallback(async () => setLinked(await request<WalletLink[]>("/wallets")), []);
  const wallet = useSolanaWallet(linked, refreshLinked);
  const refresh = useCallback(async () => {
    try {
      setPools(await request<MarketPoolSummary[]>(`/groups/${group.id}/pools`));
      setRefreshError("");
    } catch {
      setRefreshError("Couldn’t refresh pools. Try again in a moment.");
    }
  }, [group.id]);
  useEffect(() => {
    void refresh();
    void refreshLinked().catch(() => {});
    const t = window.setInterval(() => void refresh(), 8000);
    return () => window.clearInterval(t);
  }, [refresh, refreshLinked]);
  useEffect(()=>{
    const raw=sessionStorage.getItem("sledge-host-market");
    if(!raw)return;
    try{
      const target=JSON.parse(raw) as {groupId:string;kind:string;id:string};
      if(target.groupId===group.id&&target.kind==="pool"&&target.id){
        sessionStorage.removeItem("sledge-host-market");
        setOpen(target.id);
      }
    }catch{sessionStorage.removeItem("sledge-host-market");}
  },[group.id]);
  useEffect(() => {
    const target = sessionStorage.getItem("sledge-open-pool");
    if (target && pools.some((p) => p.id === target)) {
      sessionStorage.removeItem("sledge-open-pool");
      setOpen(target);
    }
  }, [pools]);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  if (!solanaConfigured) return null;
  return (
    <section className={"subsection sledge-section group-market-list" + (compact ? " compact" : "")}>
      <div className="spread group-page-heading">
        <div>
          <h3>{compact ? "Pools in this room" : "Pools · on Solana"}</h3>
          {!compact && <p className="small muted">Back Yes or No. Winners split the losing side. No house.</p>}
        </div>
        <div className="actions">
          <WalletChip wallet={wallet} busy={busy} onConnect={() => startConnect(wallet, () => setPicking(true))} />
          {canCreate && (
            <button className="button primary" disabled={busy} onClick={() => setCreating({})}>
              ＋ New pool
            </button>
          )}
        </div>
      </div>
      {error && <p className="sheet-error">{error}</p>}
      {refreshError && <div className="feed-feedback" role="status"><span>{refreshError}{pools.length > 0 && " Showing the last update."}</span><button className="button small" onClick={() => void refresh()}>Retry</button></div>}
      {pools.length ? (
        <div className="pm-grid">
          {pools.map((p) => (
            <MarketCard key={p.id} pool={p} now={now} onOpen={() => setOpen(p.id)} onBack={(side) => setOpen(p.id, side)} />
          ))}
        </div>
      ) : compact ? (
        <p className="small muted">No pools in this room yet.</p>
      ) : (
        <div className="empty">
          <span className="empty-symbol">◎</span>
          <h3>No pools yet</h3>
          <p>{canCreate ? "Ask the group a question about the next match." : "Hosts can start a pool for the next match."}</p>
        </div>
      )}
      {picking && (
        <WalletPicker
          signers={wallet.signers}
          busy={busy}
          onClose={() => setPicking(false)}
          onPick={(s) =>
            void act(async () => {
              await wallet.connect(s);
              setPicking(false);
            })
          }
        />
      )}
      {creating && canCreate && (
        <CreatePoolSheet
          group={group}
          rematch={creating.source}
          initialQuestion={creating.question}
          initialRoomId={roomId}
          wallet={wallet}
          onConnect={() => startConnect(wallet, () => setPicking(true))}
          onClose={() => setCreating(null)}
          onCreated={async (id) => {
            setOpen(id);
            setCreating(null);
            await refresh();
          }}
        />
      )}
      {openPool && !creating && (
        <PoolSheet
          key={openPool.id}
          id={openPool.id}
          initialSide={openPool.side}
          onRematch={canCreate ? (source) => setCreating({ source }) : undefined}
          profile={profile}
          wallet={wallet}
          onConnect={() => startConnect(wallet, () => setPicking(true))}
          onClose={() => {
            setOpen(null);
            void refresh();
          }}
        />
      )}
    </section>
  );
}

/** A pool card shows deposited stake. The quote appears once the user chooses an amount. */
export function MarketCard({
  pool,
  now,
  groupName,
  compact,
  onOpen,
  onBack,
  saved,
  onSave,
}: {
  pool: MarketPoolSummary;
  now: number;
  groupName?: string;
  compact?: boolean;
  onOpen: () => void;
  onBack?: (side: "yes" | "no") => void;
  saved?: boolean;
  onSave?: () => void;
}) {
  const yes = BigInt(pool.yesTotal);
  const no = BigInt(pool.noTotal);
  const empty = yes + no === 0n;
  const pct = yesStakeShare(yes, no);
  const left = until(pool.closeAt, now);
  const open = isOpen(pool,now);
  return (
    <article className={"pm-card" + (compact ? " compact" : "")} data-pool-id={pool.id}>
      <div className="pm-top">
        <span className="pulse-thumb" aria-hidden="true" style={{backgroundImage:"url(/pulse/"+scene(pool.question,pool.category)+".jpg)"}}/>
        <span className="pm-cat">
          {groupName && <b className="pm-group">{groupName}</b>}
          {pool.category}
          {pool.kind === "live" && <b className="pm-live">Quick pool</b>}
        </span>
        {onSave && <button className="market-save" aria-label={`Save pool: ${pool.question}`} aria-pressed={saved} onClick={onSave}
          title={saved ? "Remove from saved pools" : "Save pool"}><InterfaceIcon name="bookmark" filled={saved} /></button>}
      </div>
      <button className="pm-title" onClick={onOpen}>
        {pool.question}
      </button>
      {(!open || !onBack) && <div className="market-stake-split">
        <div className="spread small">
          <span>{empty ? "No stakes yet" : "Yes stake share"}</span>
          {!empty && <b>{pct}%</b>}
        </div>
        <Bar yes={yes} no={no} />
      </div>}
      {open && onBack ? (
        <div className="pm-buttons">
          <button className="pm-yes" onClick={() => onBack("yes")} aria-label={`Back YES on ${pool.question}`}>
            <span>Yes</span><i><i style={{width:(empty?0:pct)+"%"}}/></i><strong>{empty?"—":pct+"%"}</strong>
          </button>
          <button className="pm-no" onClick={() => onBack("no")} aria-label={`Back NO on ${pool.question}`}>
            <span>No</span><i><i style={{width:(empty?0:100-pct)+"%"}}/></i><strong>{empty?"—":(100-pct)+"%"}</strong>
          </button>
        </div>
      ) : (
        <div className="pm-status">
          <StatusChip status={pool.status} outcome={pool.outcome} closeAt={pool.closeAt} now={now} />
        </div>
      )}
      <div className="pm-foot">
        <span className="pm-vol">{volume(yes + no)} test USDC staked</span>
        {open && <span>Closes in {left}</span>}
      </div>
    </article>
  );
}

// ------------------------------------------------------------------ create

const templates = [
  { category: "Cricket", label: "Team wins", question: "Will India beat Australia today?", criteria: "YES if India win the match as per the official scorecard. NO if Australia win. VOID if no result or abandoned.", source: "ESPNcricinfo scorecard", kind: "standard" as const, closeIn: 120 },
  { category: "Cricket", label: "Player 50+", question: "Will Virat Kohli score 50+ today?", criteria: "YES if Kohli scores 50 or more runs in his innings. NO otherwise. VOID if he does not bat or the match is abandoned.", source: "ESPNcricinfo scorecard", kind: "standard" as const, closeIn: 120 },
  { category: "Cricket", label: "10+ this over", question: "10+ runs in the next over?", criteria: "YES if the next over concedes 10 or more runs (including extras). NO otherwise. VOID if the over is not completed.", source: "Live ball-by-ball commentary", kind: "live" as const, closeIn: 3 },
  { category: "Football", label: "Team wins", question: "Will Arsenal beat Chelsea?", criteria: "YES if Arsenal win in regular time. NO for a draw or Chelsea win. VOID if postponed or abandoned.", source: "Premier League official result", kind: "standard" as const, closeIn: 120 },
  { category: "Football", label: "Goal in 10 min", question: "Goal in the next 10 minutes?", criteria: "YES if any goal is scored in the next 10 minutes of play. NO otherwise. VOID if play is suspended.", source: "Live match centre", kind: "live" as const, closeIn: 10 },
];

const tableBands = {
  top1: { op: "lte", value: 1, label: "Top of the table" },
  top4: { op: "lte", value: 4, label: "In the top 4" },
  top10: { op: "lte", value: 10, label: "In the top half" },
  bottom3: { op: "gte", value: 18, label: "In the bottom 3" },
} as const;
const readTableIn = [
  { value: 10, label: "10 min" },
  { value: 30, label: "30 min" },
  { value: 60, label: "1 hour" },
  { value: 180, label: "3 hours" },
  { value: 1440, label: "1 day" },
  { value: 4320, label: "3 days" },
  { value: 10080, label: "7 days" },
];
const kickoffLabel = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function CreatePoolSheet({
  initialQuestion,
  group,
  initialRoomId,
  rematch,
  matchdayStart,
  wallet,
  onConnect,
  onClose,
  onCreated,
}: {
  group: GroupDetail;
  initialRoomId?: string;
  initialQuestion?:string;
  rematch?: MarketPool;
  matchdayStart?: string;
  wallet: ReturnType<typeof useSolanaWallet>;
  onConnect: () => void;
  onClose: () => void;
  onCreated: (id: string) => Promise<void>;
}) {
  const [template, setTemplate] = useState<(typeof templates)[number] | null>(null);
  const priorRule = rematch?.resolution?.rule;
  const [category, setCategory] = useState<"Other" | "Cricket" | "Football">(
    rematch?.category === "Cricket" || rematch?.category === "Football" ? rematch.category : "Other",
  );
  const [question, setQuestion] = useState(priorRule ? "" : rematch?.question ?? initialQuestion ?? "");
  const [criteria, setCriteria] = useState(priorRule ? "" : rematch?.criteria ?? "");
  const [source, setSource] = useState(priorRule ? "" : rematch?.source ?? "");
  const [closeIn, setCloseIn] = useState<number | null>(rematch ? null : 120);
  const [reviewed, setReviewed] = useState(false);
  const [objection, setObjection] = useState(30);
  const [minStake, setMinStake] = useState(rematch && BigInt(rematch.minStake) >= UNIT ? amountInput(rematch.minStake) : "1");
  const [maxStake, setMaxStake] = useState(rematch && BigInt(rematch.maxStake) >= UNIT ? amountInput(rematch.maxStake) : "100");
  const [roomId, setRoomId] = useState(() => {
    if (matchdayStart) return initialRoomId ?? "";
    const room = rematch?.roomId ?? initialRoomId;
    return room && group.rooms.some((item) => item.id === room) ? room : "";
  });
  const [busy, setBusy] = useState(false);
  const recovery = useRecovery();
  const [createdId,setCreatedId] = useState<string|null>(null);
  const pendingCreate = recovery.hasPending(undefined,"pool.create");
  useEffect(()=>{
    if(!createdId)return;
    const result=recovery.entries.find(item=>item.resourceId===createdId&&item.action==="pool.create");
    if(result?.row?.status==="recorded") {setCreatedId(null);void onCreated(createdId);}
    else if(result?.row?.nextAction==="prepare_again")setCreatedId(null);
  },[createdId,recovery.entries,onCreated]);
  const [error, setError] = useState("");
  // Auto-resolve from official data (football-data.org): Sledge proposes the result with evidence.
  const [auto, setAuto] = useState(!!priorRule);
  const [fixtures, setFixtures] = useState<ResolutionFixtures | null>(null);
  const [fixtureError, setFixtureError] = useState(false);
  const [autoKind, setAutoKind] = useState<"table" | "match">(priorRule?.type === "football_match_result" ? "match" : "table");
  const [teamId, setTeamId] = useState<number | null>(null);
  const [band, setBand] = useState<keyof typeof tableBands>("top1");
  const [readIn, setReadIn] = useState<number | null>(rematch ? null : 60);
  const [matchId, setMatchId] = useState<number | null>(null);
  const [pickSide, setPickSide] = useState<"home" | "draw" | "away">("home");
  useEffect(() => {
    if (!auto || fixtures || fixtureError) return;
    let active = true;
    request<ResolutionFixtures>("/resolution/fixtures")
      .then((f) => {
        if (!active) return;
        if (!Array.isArray(f.table) || !Array.isArray(f.matches)) throw new Error("Official fixture data is unavailable.");
        setFixtures(f);
        if (!rematch) {
          setTeamId(f.table[0]?.teamId ?? null);
          const firstMatch = f.matches.find((match) => Date.parse(match.kickoff) > Date.now() + 60_000);
          setMatchId(firstMatch?.matchId ?? null);
          if (!f.table.length && firstMatch) setAutoKind("match");
        }
      })
      .catch(() => { if (active) setFixtureError(true); });
    return () => { active = false; };
  }, [auto, fixtures, fixtureError, rematch]);
  const now = useNow(1000);
  const previousMatchId = priorRule?.type === "football_match_result" ? priorRule.matchId : null;
  const latestClose = matchdayStart ? Date.parse(matchdayStart) : Infinity;
  const upcomingMatches = (fixtures?.matches ?? []).filter((match) =>
    match.matchId !== previousMatchId && Date.parse(match.kickoff) > now + 60_000);
  const buildRule = (now: number): ResolutionRule | null => {
    if (!auto || !fixtures?.available) return null;
    if (autoKind === "table") {
      const team = fixtures.table.find((x) => x.teamId === teamId);
      if (!team || readIn === null) return null;
      const b = tableBands[band];
      return { type: "table_position", competition: "PL", teamId: team.teamId, team: team.team, op: b.op, value: b.value, asOf: new Date(Math.ceil((now + readIn * 60_000) / 60_000) * 60_000).toISOString() };
    }
    const m = fixtures.matches.find((x) => x.matchId === matchId);
    if (!m || m.matchId === previousMatchId || Date.parse(m.kickoff) <= now + 60_000) return null;
    return { type: "football_match_result", competition: m.competition, matchId: m.matchId, home: m.home, away: m.away, pick: pickSide, kickoff: m.kickoff };
  };
  const previewRule = buildRule(now);
  const previewClose = auto
    ? previewRule && Date.parse(previewRule.type==="table_position"?previewRule.asOf:previewRule.kickoff)
    : closeIn !== null && now + closeIn * 60_000;
  const closesTooLate=typeof previewClose==="number" && previewClose>latestClose;
  const preview = previewRule ? describeRule(previewRule) : null;
  const selectedMatch = upcomingMatches.find((x) => x.matchId === matchId);
  const pick = (next: (typeof templates)[number] | null) => {
    setTemplate(next);
    setCategory(next?.category === "Cricket" ? "Cricket" : next ? "Football" : "Other");
    setQuestion(next?.question ?? "");
    setCriteria(next?.criteria ?? "");
    setSource(next?.source ?? "");
    setReviewed(false);
    if (!rematch) setCloseIn(next?.closeIn ?? 120);
    setObjection(next?.kind === "live" ? 2 : 30);
  };
  const manualReady = question.trim().length >= 5 && new TextEncoder().encode(question.trim()).length <= 160 && criteria.trim().length >= 3 && source.trim().length >= 3;
  const submit = async () => {
    if (pendingCreate || busy) return;
    setBusy(true);
    setError("");
    try {
      if (!wallet.address) throw new Error("Connect your Solana wallet first.");
      const rule = auto ? buildRule(Date.now()) : null;
      if (auto && !rule) throw new Error("Pick a team or a fixture first.");
      if (!rule && (!manualReady || (rematch && !reviewed))) {
        throw new Error("Review the question, rule and source.");
      }
      const closeAt = rule
        ? rule.type === "table_position" ? rule.asOf : rule.kickoff
        : closeIn === null ? null : new Date(Date.now() + closeIn * 60_000).toISOString();
      if (closeAt === null) throw new Error("Choose when entries close.");
      if (Date.parse(closeAt)>latestClose) throw new Error("Entries must close by the matchday start.");
      const minimum = parseMoney(minStake);
      const maximum = parseMoney(maxStake);
      if (minimum < UNIT) throw new Error("Minimum stake must be at least 1 test USDC.");
      if (maximum < minimum) throw new Error("Max stake must be at least the minimum stake.");
      if (!wallet.isLinked) await wallet.link();
      const text = rule ? describeRule(rule) : null;
      const prepared = await recovery.prepare<MarketPrepared & PreparedMeta & { id: string }>(`/groups/${group.id}/pools`, {
        question: text?.question ?? question,
        criteria: text?.criteria ?? criteria,
        source: rule ? "football-data.org" : source,
        category: rule ? "Football" : category,
        roomId: roomId || null,
        closeAt,
        objectionMinutes: objection,
        minStake: minimum.toString(),
        maxStake: maximum.toString(),
        kind: !rule && template?.category === category ? template.kind : "standard",
        matchRef: null,
        wallet: solanaAccountRef(wallet.address),
        ...(rule ? { resolution: { mode: "auto", rule } } : {}),
      });
      if(prepared.signature)setCreatedId(prepared.id);
      if(await recovery.execute(prepared,prepared.id))return;
      const signature = await signAndSend(prepared.transaction);
      await post(`/pools/${prepared.id}/receipts`, { signature, kind: "create", wallet: solanaAccountRef(wallet.address) });
      await onCreated(prepared.id);
    } catch (e) {
      setError(operationNotice(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SledgeSheet className="market-screen" title={rematch ? "Pool rematch" : "New pool"} onClose={onClose} error={error} busy={busy}>
      <PaymentRecovery compact action="pool.create"/>
      <div className="market-compose"><section className="market-column">
      {rematch && (
        <div className="market-reuse">
          <b>Rematch of {rematch.question}</b>
          <p className="small muted">This starts a separate pool with an empty pot. Review the rules and choose a fresh close time or official fixture.</p>
        </div>
      )}
      <div className="practice-choice-grid" role="group" aria-label="How the pool resolves">
        <button className={"practice-choice" + (!auto ? " active" : "")} aria-pressed={!auto} disabled={busy} onClick={() => { setAuto(false); setError(""); }}>
          <b>Custom question</b>
          <span className="small">Ask any Yes/No question. You propose the result after entries close.</span>
        </button>
        <button className={"practice-choice" + (auto ? " active" : "")} aria-pressed={auto} disabled={busy} onClick={() => { setAuto(true); setError(""); }}>
          <b>Official football result</b>
          <span className="small">Choose a match or table position. Sledge uses official data to propose the result.</span>
        </button>
      </div>
      {auto && (
        <div className="auto-resolve">
          <p className="small muted">Sledge reads football-data.org and publishes the proposal with evidence on Solana. Friends can still object.</p>
          {fixtureError ? (
            <div className="feed-feedback" role="status"><span>Couldn’t load official fixtures.</span><button className="button small" onClick={() => setFixtureError(false)}>Retry</button></div>
          ) : !fixtures ? (
            <p className="muted small" role="status">Loading fixtures…</p>
          ) : !fixtures.available ? (
            <p className="callout">Official results are unavailable. You can still create a custom pool.</p>
          ) : (
            <>
              <div className="chips">
                <button className={"chip" + (autoKind === "table" ? " selected" : "")} disabled={!fixtures.table.length} onClick={() => setAutoKind("table")}>
                  Premier League table
                </button>
                <button className={"chip" + (autoKind === "match" ? " selected" : "")} disabled={!upcomingMatches.length && autoKind !== "match"} onClick={() => setAutoKind("match")}>
                  Match result
                </button>
              </div>
              {autoKind === "table" ? (
                <div className="sledge-row">
                  <label className="field">
                    <span>Team</span>
                    <Select ariaLabel="Team" value={teamId} onChange={setTeamId} placeholder="Choose a team" options={fixtures.table.map((x) => ({ value: x.teamId, label: `${x.position}. ${x.team} · ${x.points} pts` }))} />
                  </label>
                  <label className="field">
                    <span>Will they be</span>
                    <Select value={band} onChange={setBand} options={(Object.keys(tableBands) as (keyof typeof tableBands)[]).map((k) => ({ value: k, label: tableBands[k].label }))} />
                  </label>
                  <label className="field">
                    <span>Read the table in</span>
                    <Select ariaLabel="Read the table in" value={readIn} onChange={setReadIn} placeholder="Choose a new time" options={readTableIn} />
                  </label>
                </div>
              ) : (
                <div className="sledge-row">
                  <label className="field">
                    <span>Fixture</span>
                    <Select
                      ariaLabel="Fixture"
                      value={selectedMatch?.matchId ?? null}
                      onChange={setMatchId}
                      placeholder="Choose an upcoming fixture"
                      options={upcomingMatches.map((m) => ({ value: m.matchId, label: `${m.competition} · ${m.home} v ${m.away} · ${kickoffLabel(m.kickoff)}` }))}
                    />
                  </label>
                  {upcomingMatches.length === 0 && <p className="small muted">No upcoming fixtures are available. Choose a table position or create a custom question.</p>}
                  <label className="field">
                    <span>Pick</span>
                    <Select
                      value={pickSide}
                      onChange={setPickSide}
                      options={[
                        { value: "home", label: `${selectedMatch?.home ?? "Home"} win` },
                        { value: "draw", label: "Draw" },
                        { value: "away", label: `${selectedMatch?.away ?? "Away"} win` },
                      ]}
                    />
                  </label>
                </div>
              )}
              {preview && previewRule && (
                <div className="auto-preview">
                  <b>{preview.question}</b>
                  <p className="small muted">{preview.criteria}</p>
                  <p className="small">
                    Entries close {previewRule.type === "table_position" ? `when the table is read (${kickoffLabel(previewRule.asOf)})` : `at kickoff (${kickoffLabel(previewRule.kickoff)})`}.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      )}
      {!auto && (
      <>
      <details className="sledge-rules">
        <summary>Use an optional sports template</summary>
        <div className="chips">
          {templates.map((item) => <button key={item.category + item.label} className={"chip" + (item === template ? " selected" : "")}
            aria-pressed={item === template} disabled={busy} onClick={() => pick(item)}>{item.category} · {item.label}</button>)}
          {template && <button className="chip" disabled={busy} onClick={() => pick(null)}>Clear template</button>}
        </div>
      </details>
      <label className="field">
        <span>Question</span>
        <input value={question} placeholder="Will the captain score before half-time?" maxLength={160} onChange={(e) => { setQuestion(e.target.value); setReviewed(false); }} />
      </label>
      <label className="field">
        <span>How it's decided</span>
        <textarea value={criteria} placeholder="State what counts as Yes, No, and when to void the pool." maxLength={500} onChange={(e) => { setCriteria(e.target.value); setReviewed(false); }} />
      </label>
      <label className="field">
        <span>Result source</span>
        <input value={source} placeholder="e.g. A recording or official scorecard" maxLength={200} onChange={(e) => { setSource(e.target.value); setReviewed(false); }} />
      </label>
      <label className="field">
        <span>Category</span>
        <Select ariaLabel="Category" value={category} onChange={setCategory} options={[{value: "Other", label: "Other"}, {value: "Cricket", label: "Cricket"}, {value: "Football", label: "Football"}]} />
      </label>
      {rematch && (
        <label className="market-review">
          <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
          <span>I’ve checked the question, rules and source for this rematch.</span>
        </label>
      )}
      </>
      )}
      </section><section className="market-order"><h3>Entry settings</h3>
        {!auto && <aside className="call-preview"><small className="race-kicker">Friends will see</small>
          <h4>{question.trim()||"Your question"}</h4><p>{criteria.trim()||"Explain Yes, No and what happens in a draw, delay or cancellation."}</p>
          <small>You propose the result using {source.trim()||"your chosen source"}. Friends can object.</small></aside>}
      <div className="sledge-row">
        {!auto && (
          <label className="field">
            <span>Entries close in</span>
            <Select ariaLabel="Entries close in" value={closeIn} onChange={setCloseIn} placeholder="Choose a new close time" options={minuteOptions([2, 3, 5, 10, 30, 60, 120, 240, 720, 1440])} />
          </label>
        )}
        <label className="field">
          <span>Objection window</span>
          <Select ariaLabel="Objection window" value={objection} onChange={setObjection} options={minuteOptions([1, 2, 5, 15, 30, 60, 180, 720])} />
        </label>
        {rematch && (
          <label className="field">
            <span>Min stake</span>
            <input value={minStake} inputMode="decimal" onChange={(e) => setMinStake(e.target.value)} />
          </label>
        )}
        <label className="field">
          <span>Max stake</span>
          <input value={maxStake} inputMode="decimal" onChange={(e) => setMaxStake(e.target.value)} />
        </label>
      </div>
      {!matchdayStart && group.rooms.length > 0 && (
        <label className="field">
          <span>Room</span>
          <Select ariaLabel="Room" value={roomId} onChange={setRoomId} options={[{ value: "", label: "Whole group" }, ...group.rooms.map((r) => ({ value: r.id, label: r.name }))]} />
        </label>
      )}
      <p className="small muted">
        Created on Solana {solanaCluster}. {rematch ? "Stakes are in test USDC." : "Stakes are test USDC (min 1)."} Fees are covered by Sledge.
      </p>
      {closesTooLate&&<p className="small sheet-error">Choose a deadline at or before the matchday start.</p>}
      {wallet.address ? (
        <button className="button primary wide" disabled={busy || pendingCreate || closesTooLate || (auto ? !previewRule : !manualReady || closeIn === null || (!!rematch && !reviewed))} onClick={() => void submit()}>
          {busy ? "Waiting for your wallet…" : wallet.isLinked ? "Create pool" : "Verify wallet & create pool"}
        </button>
      ) : (
        <button className="button primary wide" onClick={onConnect}>
          ◎ Connect wallet to create
        </button>
      )}
      </section></div>
    </SledgeSheet>
  );
}

// ------------------------------------------------------------------ pool detail

export const objectionLabels: Record<(typeof objectionReasons)[number], string> = {
  "wrong-result": "The result is wrong",
  "wrong-source": "The source is wrong",
  "not-final": "The result isn't final yet",
  "rule-mismatch": "The rule doesn't match the question",
  other: "Something else",
};
const eventText = (e: ResolutionEvent) => {
  const out = (e.outcome ?? "").toUpperCase();
  if (e.kind === "proposed") return `Proposed ${out}${e.note ? ` · ${e.note}` : ""}`;
  if (e.kind === "objected") {
    const [code, ...rest] = (e.reason ?? "").split(":");
    const label = objectionLabels[code as (typeof objectionReasons)[number]] ?? e.reason ?? "No reason given";
    return `Objection: ${label}${rest.length ? ` (${rest.join(":").trim()})` : ""}`;
  }
  if (e.kind === "decided") return `Sledge arbiter decided ${out === "UPHOLD" ? "to uphold" : out}${e.note ? `: ${e.note}` : ""}`;
  if (e.kind === "timeout") return `No arbiter decision in time; ${out} stands`;
  return e.note ?? e.kind;
};

/** Where the result comes from, the evidence committed on Solana, and every step since. */
function ResolutionPanel({ pool }: { pool: MarketPool }) {
  const r = pool.resolution;
  const events = pool.resolutionEvents ?? [];
  if (!r && !events.length) return null;
  const tx = (sig: string) => `https://explorer.solana.com/tx/${sig}${pool.cluster === "devnet" ? "?cluster=devnet" : ""}`;
  const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="resolution-panel">
      {r && (
        <>
          <div className="spread">
            <h4>Official result</h4>
            <span className="resolution-source">football-data.org</span>
          </div>
          <p className="small muted">{r.description}</p>
          {r.status === "waiting" && (
            <p className="small">
              {pool.status === "open" ? "Sledge reads the official result once entries close." : `Checking the official result${r.nextCheckAt ? ` · next check ${when(r.nextCheckAt)}` : ""}.`}
            </p>
          )}
          {r.status === "failed" && (
            <p className="small">The result couldn&apos;t be read yet{r.error ? ` (${r.error})` : ""}. Sledge retries automatically, and the arbiter steps in if it stays stuck.</p>
          )}
          {r.evidenceHash && (
            <p className="small">
              Evidence SHA-256 <code>{r.evidenceHash.slice(0, 12)}…</code> committed on Solana
              {r.proposalSignature && (
                <>
                  {" · "}
                  <a href={tx(r.proposalSignature)} target="_blank" rel="noopener noreferrer">
                    Proposal ↗
                  </a>
                </>
              )}
            </p>
          )}
          {r.oracle && (
            <p className="small">
              Attested by the Switchboard oracle network (value {r.oracle.value}) ·{" "}
              <a href={tx(r.oracle.signature)} target="_blank" rel="noopener noreferrer">
                Quote ↗
              </a>
            </p>
          )}
        </>
      )}
      {events.length > 0 && (
        <ol className="resolution-events">
          {events.map((e, i) => (
            <li key={i}>
              <time dateTime={e.createdAt}>{when(e.createdAt)}</time>
              <span>{eventText(e)}</span>
              {e.signature && (
                <a href={tx(e.signature)} target="_blank" rel="noopener noreferrer" aria-label="View on Solana Explorer">
                  ↗
                </a>
              )}
            </li>
          ))}
        </ol>
      )}
      {r && pool.status !== "final" && <p className="small muted">If no result is proposed by {when(pool.resolveBy)}, everyone is refunded.</p>}
    </div>
  );
}

export function PoolSheet({
  id,
  profile,
  wallet,
  onConnect,
  onClose,
  joinGroupId,
  initialSide,
  initialAmount,
  onDraftChange,
  onRematch,
}: {
  id: string;
  initialSide?: "yes" | "no";
  initialAmount?:string;
  onDraftChange?:(side:"yes"|"no",amount:string)=>void;
  onRematch?: (pool: MarketPool) => void;
  profile: Profile;
  wallet: ReturnType<typeof useSolanaWallet>;
  onConnect: () => void;
  onClose: () => void;
  /** A public group to join before the first action (Explore and live rooms). */
  joinGroupId?: string;
}) {
  const joined = useRef(false);
  const [pool, setPool] = useState<MarketPool | null>(null);
  const [side, setSide] = useState<"yes" | "no">(initialSide ?? "yes");
  const [amount, setAmount] = useState(initialAmount??"5");
  const [busy, setBusy] = useState(false);
  const recovery = useRecovery();
  const pendingOperation = recovery.hasPending(id);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");
  const [unrecorded, setUnrecorded] = useState<{ signature: string; kind: string; address: string; reason?: string } | null>(null);
  const [objecting, setObjecting] = useState(false);
  const [objectReason, setObjectReason] = useState<(typeof objectionReasons)[number]>("wrong-result");
  const [objectNote, setObjectNote] = useState("");
  const now = useNow(1000);
  const load = useCallback(async () => {
    try {
      setPool(await request<MarketPool>(`/pools/${id}`));
      setLoadError("");
    } catch (e) {
      setLoadError(errText(e));
    }
  }, [id]);
  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(t);
  }, [load]);
  const act = async (label: string, fn: (address: string) => Promise<void>) => {
    if (busy || unrecorded || pendingOperation) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!wallet.address) throw new Error("Connect your Solana wallet first.");
      if (!wallet.isLinked) await wallet.link();
      if (joinGroupId && !joined.current) {
        await post(`/groups/${joinGroupId}/join`);
        joined.current = true;
      }
      await fn(wallet.address);
      setNotice(label);
      await load();
    } catch (e) {
      setError(operationNotice(e));
    } finally {
      setBusy(false);
    }
  };
  const saveReceipt = ({ signature, kind, address, reason }: NonNullable<typeof unrecorded>) =>
    post(`/pools/${id}/receipts`, { signature, kind, wallet: solanaAccountRef(address), ...(reason ? { reason } : {}) });
  const send = async (path: string, body: unknown, kind: string, address: string, reason?: string) => {
    const prepared = await recovery.prepare<MarketPrepared & PreparedMeta>(path, body);
    if(await recovery.execute(prepared,id))return prepared;
    const signature = await signAndSend(prepared.transaction);
    const receipt = { signature, kind, address, reason };
    try {
      await saveReceipt(receipt);
    } catch (error) {
      setUnrecorded(receipt);
      throw error;
    }
    return prepared;
  };
  if (!pool)
    return (
      <SledgeSheet className="market-screen prediction-detail pool-detail" title="Pool" onClose={onClose} error={loadError}>
        {loadError ? <button className="button" onClick={() => void load()}>Retry pool</button> : <p className="muted" role="status">Loading from Solana…</p>}
      </SledgeSheet>
    );
  const yes = BigInt(pool.yesTotal);
  const no = BigInt(pool.noTotal);
  let stake = 0n;
  try {
    stake = parseMoney(amount);
  } catch {
    stake = 0n;
  }
  const mine = side === "yes" ? yes : no;
  const other = side === "yes" ? no : yes;
  const gross = winningPoolReturn(stake, mine + stake, other, pool.feeBps);
  const min = BigInt(pool.minStake);
  const max = BigInt(pool.maxStake);
  const inRange = stake >= min && stake <= max && stake > 0n;
  const canStake = isOpen(pool,now);
  const presets = ["1", "5", "10", "25"].filter((value) => parseMoney(value) >= min && parseMoney(value) <= max);
  const displayAmount = (value: bigint) => money(value, 6).replace(/\.?0+$/, "");
  const myYes = BigInt(pool.myStake.yes);
  const myNo = BigInt(pool.myStake.no);
  const objectionLeft = pool.objectionEndsAt ? until(pool.objectionEndsAt, now) : null;
  const myPayout =
    pool.status !== "final" || pool.settlement === "pending"
      ? null
      : pool.settlement !== "settled"
        ? myYes + myNo
        : pool.positions.filter((position) => position.mine && position.side === pool.outcome)
            .reduce((total, position) => total + winningPoolReturn(
              BigInt(position.stake), pool.outcome === "yes" ? yes : no,
              pool.outcome === "yes" ? no : yes, pool.feeBps), 0n);
  const share = encodeURIComponent(`Open this prediction on Sledge · ${pool.shareUrl}`);
  return (
    <SledgeSheet className="market-screen prediction-detail pool-detail" title={pool.kind === "live" ? "Live pool" : "Pool"} onClose={onClose} error={error} busy={busy}>
      <div className="market-layout">
        <section className="market-heading">
          <header className="prediction-cover pool-detail-cover" style={{
            backgroundImage: `linear-gradient(180deg, #090d12b8, #090d12df 70%, #090d12f5), url(/pulse/${scene(pool.question, pool.category)}.jpg)`,
          }}>
            <div className="prediction-byline">
              <span>{pool.category} · Hosted by {pool.creatorName}</span>
              <StatusChip status={pool.status} outcome={pool.outcome} closeAt={pool.closeAt} now={now} />
            </div>
            <h3 className="sledge-question">{pool.question}</h3>
          </header>
          <section className="pool-detail-split" aria-label="Pool stakes">
            <div className="pool-detail-pot">
              <span>Total staked</span>
              <strong>{money(yes + no)} <small>test USDC</small></strong>
            </div>
            <Bar yes={yes} no={no} large />
            <div className="pool-detail-side-totals">
              <span className="yes">Yes <b>{money(yes)}</b></span>
              <span className="no">No <b>{money(no)}</b></span>
            </div>
          </section>
        {onRematch && pool.status === "final" && (
          <div className="actions">
            <button className="button" disabled={busy || pendingOperation} onClick={() => onRematch(pool)}>Run it back</button>
          </div>
        )}
        {notice && <p className="sledge-notice" role="status">{notice}</p>}
        {loadError && <p className="callout" role="status">Pool data could not refresh. <button className="button small" onClick={() => void load()}>Retry</button></p>}
        <PaymentRecovery compact resourceId={id} />
        {unrecorded && (
          <div className="callout actions">
            <p>Your transaction confirmed on Solana. Save the existing receipt to finish.</p>
            <button className="button" disabled={busy} onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await saveReceipt(unrecorded);
                setUnrecorded(null);
                setNotice("Receipt saved.");
                await load();
              } catch (error) {
                setError(errText(error));
              } finally {
                setBusy(false);
              }
            }}>Save receipt</button>
            <a className="button ghost" href={`https://explorer.solana.com/tx/${unrecorded.signature}?cluster=${solanaCluster}`} target="_blank" rel="noreferrer">View transaction</a>
          </div>
        )}

        </section>
        <aside className="market-order" aria-label="Your stake">
        <header className="prediction-order-header">
          <h3>{canStake ? "Place a stake" : "Your stake"}</h3>
          {canStake && <time dateTime={pool.closeAt}>Closes {new Date(pool.closeAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time>}
        </header>
        {canStake && (
          <div className="sledge-stake">
            <div className="sledge-sides">
              <button className={"sledge-side yes" + (side === "yes" ? " active" : "")} aria-pressed={side === "yes"} disabled={busy} onClick={() => {setSide("yes");onDraftChange?.("yes",amount);}}>
                Back YES
              </button>
              <button className={"sledge-side no" + (side === "no" ? " active" : "")} aria-pressed={side === "no"} disabled={busy} onClick={() => {setSide("no");onDraftChange?.("no",amount);}}>
                Back NO
              </button>
            </div>
            <label className="field">
              <span>Stake amount (test USDC)</span>
              <input aria-label="Amount" value={amount} inputMode="decimal" disabled={busy} aria-invalid={!inRange} aria-describedby="pool-stake-limits" onChange={(e) => {setAmount(e.target.value);onDraftChange?.(side,e.target.value);}} />
            </label>
            <div className="sledge-amounts" role="group" aria-label="Quick stake amounts">
              {presets.map((a) => (
                <button key={a} className={"chip" + (amount === a ? " selected" : "")} aria-pressed={amount === a} disabled={busy} onClick={() => {setAmount(a);onDraftChange?.(side,a);}}>
                  {a}
                </button>
              ))}
            </div>
            <p className="small" id="pool-stake-limits">Allowed per entry: {displayAmount(min)}–{displayAmount(max)} test USDC.</p>
            {inRange && (
              <div className="stake-review">
                <div className="pool-detail-return"><span>Est. return if {side === "yes" ? "Yes" : "No"} wins</span><b>{money(gross)} test USDC</b></div>
                <div><span>Max loss</span><b>{displayAmount(stake)} test USDC</b></div>
                <p className="small">Includes your stake after the {Number(pool.feeBps)/100}% fee. The return changes as others enter.</p>
              </div>
            )}
            {wallet.address ? (
              <button
                className="button primary wide"
                disabled={busy || pendingOperation || !inRange || !!unrecorded || !!loadError}
                onClick={() =>
                  void act(`You backed ${side.toUpperCase()} with ${displayAmount(stake)} test USDC.`, async (address) => {
                    await send(`/pools/${id}/stake`, { side, amount: stake.toString(), wallet: solanaAccountRef(address) }, "stake", address);
                  })
                }
              >
                {busy ? "Waiting for your wallet…" : `Stake ${money(stake)} on ${side.toUpperCase()}`}
              </button>
            ) : (
              <button className="button primary wide" onClick={onConnect}>
                ◎ Connect wallet to stake
              </button>
            )}
            <p className="small muted pool-detail-fees">Sledge covers network fees. Eligible wallets receive test USDC if needed.</p>
          </div>
        )}

        <section className="pool-detail-positions">
        <h4 className="sledge-subhead">Your positions</h4>
        {pool.positions.some(p=>p.mine) ? (
          <ul className="sledge-positions">
            {pool.positions.filter(p=>p.mine).map((p, i) => (
              <li key={i} className={p.mine ? "mine" : ""}>
                <span>{p.mine ? `${profile.displayName} (you)` : p.label}</span>
                <b className={p.side}>
                  {p.side.toUpperCase()} {money(p.stake)}
                </b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">You have not staked on this pool.</p>
        )}

        </section>
        </aside>
        <section className="market-column" aria-label="Result and pool rules">
        {pool.history && <div className="pool-detail-history"><OddsChart history={pool.history} yesTotal={yes} noTotal={no} /></div>}
        {pool.status === "final" && <PersonalSettlements kind="pool" resourceId={id} />}
        {pool.status === "closed" && (
          <div className="callout sledge-resolve">
            {pool.canPropose ? (
              <>
                <p>Entries are closed. As the resolver, propose the result. Friends then get time to object.</p>
                <div className="actions">
                  {(["yes", "no", "void"] as const).map((o) => (
                    <button
                      key={o}
                      className={"button " + (o === "void" ? "ghost" : "primary")}
                      disabled={busy || pendingOperation || !!unrecorded}
                      onClick={() => void act(`Proposed ${o.toUpperCase()}.`, async (address) => void (await send(`/pools/${id}/propose`, { outcome: o, wallet: solanaAccountRef(address) }, "propose", address)))}
                    >
                      {o === "void" ? "Void (refund all)" : `Result: ${o.toUpperCase()}`}
                    </button>
                  ))}
                </div>
              </>
            ) : pool.resolution ? (
              <p>Entries are closed. Sledge is reading the official result and will propose it here.</p>
            ) : (
              <p>Entries are closed. Waiting for {pool.creatorName} to propose the result.</p>
            )}
          </div>
        )}

        {pool.status === "proposed" && (
          <div className="callout sledge-resolve">
            <p>
              Proposed result: <b>{pool.proposed.toUpperCase()}</b>. {objectionLeft ? "Objections close "+new Date(pool.objectionEndsAt!).toLocaleString()+" ("+objectionLeft+")." : "Finalizing…"}
            </p>
            {pool.canObject && !objecting && (
              <button className="button ghost" disabled={busy || pendingOperation || !!unrecorded} onClick={() => setObjecting(true)}>
                Object to this result
              </button>
            )}
            {pool.canObject && objecting && (
              <div className="objection-form">
                <label className="field">
                  <span>Why are you objecting?</span>
                  <Select value={objectReason} onChange={setObjectReason} options={objectionReasons.map((r) => ({ value: r, label: objectionLabels[r] }))} />
                </label>
                <label className="field">
                  <span>Details (optional)</span>
                  <input value={objectNote} maxLength={200} placeholder="e.g. the final score was 2–2" onChange={(e) => setObjectNote(e.target.value)} />
                </label>
                <div className="actions">
                  <button className="button ghost" disabled={busy} onClick={() => setObjecting(false)}>
                    Cancel
                  </button>
                  <button
                    className="button primary"
                    disabled={busy || pendingOperation || !!unrecorded}
                    onClick={() =>
                      void act("Objection sent. The Sledge arbiter will decide.", async (address) => {
                        const reason = objectNote.trim() ? `${objectReason}: ${objectNote.trim()}` : objectReason;
                        await send(`/pools/${id}/object`, { wallet: solanaAccountRef(address), reason }, "object", address, reason);
                        setObjecting(false);
                      })
                    }
                  >
                    Send objection
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        {pool.status === "disputed" && <p className="callout">Someone objected. The Sledge arbiter will decide the result.</p>}
        <ResolutionPanel pool={pool} />
        {pool.status === "final" && (
          <div className="sledge-result">
            <h4>
              {pool.settlement === "settled"
                ? `${pool.outcome.toUpperCase()} won`
                : pool.settlement === "refundVoid"
                  ? "Void: refunds due"
                  : pool.settlement === "pending"
                    ? "Result recorded. Waiting for settlement."
                    : "Not enough on both sides: refunds due"}
            </h4>
            {myPayout !== null && (myYes > 0n || myNo > 0n) && (
              <p>
                Calculated payout: <b>{money(myPayout)}</b> (staked {money(myYes + myNo)}). Check your wallet for the transfer.
              </p>
            )}
            <p className="small muted">Paid out so far: {money(pool.paidOut)}</p>
          </div>
        )}

        {(myYes > 0n || myNo > 0n) && (
          <p className="small">
            Your stake: {myYes > 0n && <b className="yes">YES {money(myYes)} </b>}
            {myNo > 0n && <b className="no">NO {money(myNo)}</b>}
          </p>
        )}

        <details className="sledge-rules" open>
          <summary>How this pool is decided</summary>
          <p className="small">{pool.criteria}</p>
          <p className="small muted">
            Source: {pool.source}. Winners share the losing side in proportion to their stakes. Void,
            one-sided or under-minimum pools refund everyone.
          </p>
        </details>
        <CaseComposer target={{type:"round",id:pool.id,groupId:pool.groupId,label:pool.question}} title="Report a concern about this pool"/>

        <ShareCard card={{title:pool.question,label:pool.category,note:"Pick a side with friends",href:"/app#pool="+pool.address,
          pick:myYes>0n&&myNo===0n?"yes":myNo>0n&&myYes===0n?"no":undefined,
          result:pool.status==="final"&&pool.outcome!=="pending"?pool.outcome:undefined}}/>
        <div className="sledge-share">
          <button
            className="button"
            onClick={() => {
              void navigator.clipboard?.writeText(pool.shareUrl);
              setNotice("Link copied. Drop it in the group chat.");
            }}
          >
            Copy link
          </button>
          <a className="button" href={`https://wa.me/?text=${share}`} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          <a className="button" href={`https://x.com/intent/post?text=${share}`} target="_blank" rel="noreferrer">
            X
          </a>
          <a className="button" href={`/pool/${encodeURIComponent(pool.address)}`} target="_blank" rel="noreferrer">
            Open Blink link ↗
          </a>
          <a className="button ghost" href={pool.explorerUrl} target="_blank" rel="noreferrer">
            On-chain ↗
          </a>
        </div>
        </section>
      </div>
    </SledgeSheet>
  );
}

// ------------------------------------------------------------------ receipts

export const receiptStatusText = {
  pending: "Confirming",
  open: "Open",
  closed: "Waiting for result",
  proposed: "Result proposed",
  disputed: "Disputed",
  final: "Resolved",
} satisfies Record<MarketPool["status"], string>;

export function SledgeReceipts({filter="All"}:{filter?:"All"|"In play"|"Finished"}) {
  const [rows, setRows] = useState<MarketReceipt[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!solanaConfigured) return;
    setError("");
    try {
      setRows(await request<MarketReceipt[]>("/markets/receipts"));
    } catch (error) {
      setError(errText(error));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const visible=rows?.filter(row=>filter==="All" || (filter==="Finished")===(row.status==="final"));
  if (!solanaConfigured) return null;
  return (
    <section className="subsection sledge-section prediction-receipt-section">
      <h3><InterfaceIcon name="explore" /> Pool stakes</h3>
      {error && <div className="feed-feedback" role="alert"><p>{error}</p><button className="button small" onClick={() => void load()}>Retry receipts</button></div>}
      {!rows && !error && <p className="small muted" role="status">Loading pool receipts…</p>}
      {rows && !rows.length && <p className="small muted">No stakes yet. Open a group and back a side.</p>}
      {rows && rows.length>0 && !visible?.length && <p className="small muted">No receipts in this view.</p>}
      {visible?.map((r) => (
        <details className="practice-receipt prediction-receipt" key={r.id}>
          <summary>
            <div className="prediction-receipt-copy">
              <b>{r.question}</b>
              <span className="prediction-receipt-meta">
                <strong className={r.side}>{r.side === "yes" ? "Yes" : "No"}</strong>
                <span>{money(r.amount)} test USDC</span>
              </span>
            </div>
            <span className="prediction-receipt-state" data-status={r.status}>
              {receiptStatusText[r.status]}{r.status === "final" && r.outcome !== "pending" ? " · " + r.outcome.toUpperCase() : ""}
            </span>
          </summary>
          <div className="receipt-actions">
            <time className="small muted" dateTime={r.createdAt}>Entered · {new Date(r.createdAt).toLocaleString()}</time>
            <a className="button ghost" href={r.explorerUrl} target="_blank" rel="noreferrer">
              View stake transaction
            </a>
            <ShareCard card={{title:r.question,label:"Pool prediction",note:"My prediction on Sledge",href:"/app#pool="+r.address,pick:r.side,
              result:r.status==="final"&&r.outcome!=="pending"?r.outcome:undefined}}/>
            <CaseComposer kind="support" target={{ type: "receipt", id: r.id, groupId: null, label: r.question }}
              title="Get help with this receipt" />
          </div>
        </details>
      ))}
    </section>
  );
}
