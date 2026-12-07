"use client";
// Engineer A: Solana-settled pools inside groups. Money only moves in transactions the user's
// wallet signs; the Sledge relayer pays the network fees, so nobody needs SOL.
import { Select, minuteOptions } from "./select";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CaseComposer } from "./care";
import {
  request,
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
import { blinkUrl } from "../lib/backend";
import { winningPoolReturn } from "../lib/pool-return";
import { InterfaceIcon } from "./interface-icon";

export const post = <T,>(path: string, data: unknown = {}) => request<T>(path, { method: "POST", body: JSON.stringify(data) });
export const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
const UNIT = 1_000_000n;
export const money = (minor: string | bigint, dp = 2) => {
  const v = BigInt(minor);
  const whole = v / UNIT;
  const frac = (v % UNIT).toString().padStart(6, "0").slice(0, dp);
  return `${whole.toLocaleString("en-US")}${dp ? "." + frac : ""}`;
};
export const parseMoney = (text: string) => {
  const m = text.trim().match(/^(\d{1,9})(?:\.(\d{0,6}))?$/);
  if (!m) throw new Error("Enter an amount like 5 or 2.50");
  return BigInt(m[1]!) * UNIT + BigInt((m[2] ?? "").padEnd(6, "0") || "0");
};
export const short = (a: string) => a.slice(0, 4) + "…" + a.slice(-4);
export function until(iso: string, now: number) {
  const s = Math.round((Date.parse(iso) - now) / 1000);
  if (s <= 0) return null;
  if (s < 90) return `${s}s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  if (s < 172800) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} d`;
}
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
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
  return { signers, address, isLinked, connect, link };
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
        ◎ Connect wallet
      </button>
    );
  return (
    <span className="sledge-wallet">
      <span className="wallet-address">◎ {short(wallet.address)}</span>
      {!wallet.isLinked && (
        <button className="button primary" disabled={busy} onClick={() => void wallet.link()}>
          Verify wallet
        </button>
      )}
    </span>
  );
}

// ------------------------------------------------------------------ pools in a group

export function SledgePools({ group, profile, roomId, compact }: { group: GroupDetail; profile: Profile; roomId?: string; compact?: boolean }) {
  const [all, setPools] = useState<MarketPoolSummary[]>([]);
  const pools = roomId ? all.filter((p) => p.roomId === roomId) : all;
  const [linked, setLinked] = useState<WalletLink[]>([]);
  const [openPool, setOpenPool] = useState<{ id: string; side?: "yes" | "no" } | null>(null);
  const setOpen = (id: string | null, side?: "yes" | "no") => setOpenPool(id ? { id, side } : null);
  const [creating, setCreating] = useState(false);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const now = useNow(5000);
  const canCreate = group.role === "owner" || group.role === "host";
  const refreshLinked = useCallback(async () => setLinked(await request<WalletLink[]>("/wallets")), []);
  const wallet = useSolanaWallet(linked, refreshLinked);
  const refresh = useCallback(async () => {
    try {
      setPools(await request<MarketPoolSummary[]>(`/groups/${group.id}/pools`));
    } catch (e) {
      setError(errText(e));
    }
  }, [group.id]);
  useEffect(() => {
    void refresh();
    void refreshLinked().catch(() => {});
    const t = window.setInterval(() => void refresh(), 8000);
    return () => window.clearInterval(t);
  }, [refresh, refreshLinked]);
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
  if (compact && !pools.length && !canCreate) return null;
  return (
    <section className={"subsection sledge-section" + (compact ? " compact" : "")}>
      <div className="spread">
        <div>
          <h3>{compact ? "Pools in this room" : "Pools · on Solana"}</h3>
          {!compact && <p className="small muted">Back Yes or No. Winners split the losing side. No house.</p>}
        </div>
        <div className="actions">
          <WalletChip wallet={wallet} busy={busy} onConnect={() => startConnect(wallet, () => setPicking(true))} />
          {canCreate && (
            <button className="button primary" disabled={busy} onClick={() => setCreating(true)}>
              ＋ New pool
            </button>
          )}
        </div>
      </div>
      {error && <p className="sheet-error">{error}</p>}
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
      {creating && (
        <CreatePoolSheet
          group={group}
          initialRoomId={roomId}
          wallet={wallet}
          onConnect={() => startConnect(wallet, () => setPicking(true))}
          onClose={() => setCreating(false)}
          onCreated={async (id) => {
            setCreating(false);
            await refresh();
            setOpen(id);
          }}
        />
      )}
      {openPool && (
        <PoolSheet
          key={openPool.id}
          id={openPool.id}
          initialSide={openPool.side}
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
  const open = pool.status === "open" && !!left;
  return (
    <article className={"pm-card" + (compact ? " compact" : "")} data-pool-id={pool.id}>
      <div className="pm-top">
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
      <div className="market-stake-split">
        <div className="spread small">
          <span>{empty ? "No stakes yet" : "Yes stake share"}</span>
          {!empty && <b>{pct}%</b>}
        </div>
        <Bar yes={yes} no={no} />
      </div>
      {open && onBack ? (
        <div className="pm-buttons">
          <button className="pm-yes" onClick={() => onBack("yes")} aria-label={`Back YES on ${pool.question}`}>
            Back Yes
          </button>
          <button className="pm-no" onClick={() => onBack("no")} aria-label={`Back NO on ${pool.question}`}>
            Back No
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

export function CreatePoolSheet({
  group,
  initialRoomId,
  wallet,
  onConnect,
  onClose,
  onCreated,
}: {
  group: GroupDetail;
  initialRoomId?: string;
  wallet: ReturnType<typeof useSolanaWallet>;
  onConnect: () => void;
  onClose: () => void;
  onCreated: (id: string) => Promise<void>;
}) {
  const [t, setT] = useState(templates[0]!);
  const [question, setQuestion] = useState(t.question);
  const [criteria, setCriteria] = useState(t.criteria);
  const [source, setSource] = useState(t.source);
  const [closeIn, setCloseIn] = useState(t.closeIn);
  const [objection, setObjection] = useState(t.kind === "live" ? 2 : 30);
  const [maxStake, setMaxStake] = useState("100");
  const [roomId, setRoomId] = useState(initialRoomId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pick = (next: (typeof templates)[number]) => {
    setT(next);
    setQuestion(next.question);
    setCriteria(next.criteria);
    setSource(next.source);
    setCloseIn(next.closeIn);
    setObjection(next.kind === "live" ? 2 : 30);
  };
  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      if (!wallet.address) throw new Error("Connect your Solana wallet first.");
      if (!wallet.isLinked) await wallet.link();
      const prepared = await post<MarketPrepared & { id: string }>(`/groups/${group.id}/pools`, {
        question,
        criteria,
        source,
        category: t.category,
        roomId: roomId || null,
        closeAt: new Date(Date.now() + closeIn * 60_000).toISOString(),
        objectionMinutes: objection,
        minStake: "1000000",
        maxStake: parseMoney(maxStake).toString(),
        kind: t.kind,
        matchRef: null,
        wallet: solanaAccountRef(wallet.address),
      });
      const signature = await signAndSend(prepared.transaction);
      await post(`/pools/${prepared.id}/receipts`, { signature, kind: "create", wallet: solanaAccountRef(wallet.address) });
      await onCreated(prepared.id);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SledgeSheet title="New pool" onClose={onClose} error={error}>
      <p className="muted small">Pick a template or write your own. You resolve it after the match; friends can object.</p>
      <div className="chips">
        {templates.map((x) => (
          <button key={x.category + x.label} className={"chip" + (x === t ? " selected" : "")} onClick={() => pick(x)}>
            {x.category} · {x.label}
          </button>
        ))}
      </div>
      <label className="field">
        <span>Question</span>
        <input value={question} maxLength={160} onChange={(e) => setQuestion(e.target.value)} />
      </label>
      <label className="field">
        <span>How it's decided</span>
        <textarea value={criteria} maxLength={500} onChange={(e) => setCriteria(e.target.value)} />
      </label>
      <label className="field">
        <span>Result source</span>
        <input value={source} maxLength={200} onChange={(e) => setSource(e.target.value)} />
      </label>
      <div className="sledge-row">
        <label className="field">
          <span>Entries close in</span>
          <Select value={closeIn} onChange={setCloseIn} options={minuteOptions([2, 3, 5, 10, 30, 60, 120, 240, 720, 1440])} />
        </label>
        <label className="field">
          <span>Objection window</span>
          <Select value={objection} onChange={setObjection} options={minuteOptions([1, 2, 5, 15, 30, 60, 180, 720])} />
        </label>
        <label className="field">
          <span>Max stake</span>
          <input value={maxStake} inputMode="decimal" onChange={(e) => setMaxStake(e.target.value)} />
        </label>
      </div>
      {group.rooms.length > 0 && (
        <label className="field">
          <span>Room</span>
          <Select value={roomId} onChange={setRoomId} options={[{ value: "", label: "Whole group" }, ...group.rooms.map((r) => ({ value: r.id, label: r.name }))]} />
        </label>
      )}
      <p className="small muted">
        Created on Solana {solanaCluster}. Stakes are test USDC (min 1). Fees are covered by Sledge.
      </p>
      {wallet.address ? (
        <button className="button primary wide" disabled={busy} onClick={() => void submit()}>
          {busy ? "Waiting for your wallet…" : wallet.isLinked ? "Create pool" : "Verify wallet & create pool"}
        </button>
      ) : (
        <button className="button primary wide" onClick={onConnect}>
          ◎ Connect wallet to create
        </button>
      )}
    </SledgeSheet>
  );
}

// ------------------------------------------------------------------ pool detail

export function PoolSheet({
  id,
  profile,
  wallet,
  onConnect,
  onClose,
  joinGroupId,
  initialSide,
}: {
  id: string;
  initialSide?: "yes" | "no";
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
  const [amount, setAmount] = useState("5");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadError, setLoadError] = useState("");
  const [unrecorded, setUnrecorded] = useState<{ signature: string; kind: string; address: string } | null>(null);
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
    if (busy || unrecorded) return;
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
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const saveReceipt = ({ signature, kind, address }: NonNullable<typeof unrecorded>) =>
    post(`/pools/${id}/receipts`, { signature, kind, wallet: solanaAccountRef(address) });
  const send = async (path: string, body: unknown, kind: string, address: string) => {
    const prepared = await post<MarketPrepared>(path, body);
    const signature = await signAndSend(prepared.transaction);
    const receipt = { signature, kind, address };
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
      <SledgeSheet title="Pool" onClose={onClose} error={loadError}>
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
  const canStake = pool.status === "open" && !!until(pool.closeAt, now);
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
  const share = encodeURIComponent(`${pool.question} Back YES or NO on Sledge: ${pool.shareUrl}`);
  const blink = `https://dial.to/?action=solana-action:${encodeURIComponent(blinkUrl(pool.address))}&cluster=devnet`;
  return (
    <SledgeSheet title={pool.kind === "live" ? "Live pool" : "Pool"} onClose={onClose} error={error} busy={busy}>
      <div className="sledge-detail">
        <div className="spread">
          <span className="small muted">
            {pool.category} · by {pool.creatorName}
          </span>
          <StatusChip status={pool.status} outcome={pool.outcome} closeAt={pool.closeAt} now={now} />
        </div>
        <h3 className="sledge-question">{pool.question}</h3>
        <Bar yes={yes} no={no} large />
        <div className="spread">
          <b className="yes">YES {money(yes)}</b>
          <span className="small muted">{pool.yesPeople + pool.noPeople} in</span>
          <b className="no">NO {money(no)}</b>
        </div>
        {notice && <p className="sledge-notice" role="status">{notice}</p>}
        {loadError && <p className="callout" role="status">Pool data could not refresh. <button className="button small" onClick={() => void load()}>Retry</button></p>}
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

        {canStake && (
          <div className="sledge-stake">
            <div className="sledge-sides">
              <button className={"sledge-side yes" + (side === "yes" ? " active" : "")} aria-pressed={side === "yes"} disabled={busy} onClick={() => setSide("yes")}>
                Back YES
              </button>
              <button className={"sledge-side no" + (side === "no" ? " active" : "")} aria-pressed={side === "no"} disabled={busy} onClick={() => setSide("no")}>
                Back NO
              </button>
            </div>
            <label className="field">
              <span>Stake amount (test USDC)</span>
              <input aria-label="Amount" value={amount} inputMode="decimal" disabled={busy} aria-invalid={!inRange} aria-describedby="pool-stake-limits" onChange={(e) => setAmount(e.target.value)} />
            </label>
            <div className="sledge-amounts" role="group" aria-label="Quick stake amounts">
              {presets.map((a) => (
                <button key={a} className={"chip" + (amount === a ? " selected" : "")} aria-pressed={amount === a} disabled={busy} onClick={() => setAmount(a)}>
                  {a}
                </button>
              ))}
            </div>
            <p className="small" id="pool-stake-limits">Allowed per entry: {displayAmount(min)}–{displayAmount(max)} test USDC.</p>
            {inRange && (
              <div className="stake-review">
                <div><span>Est. return if {side === "yes" ? "Yes" : "No"} wins</span><b>{money(gross)} test USDC</b></div>
                <div><span>Max loss</span><b>{displayAmount(stake)} test USDC</b></div>
                <p className="small">Includes your stake and the current fee. The return changes as others enter.</p>
              </div>
            )}
            {wallet.address ? (
              <button
                className="button primary wide"
                disabled={busy || !inRange || !!unrecorded || !!loadError}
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
            <p className="small muted">The relayer covers network fees. Eligible wallets receive test USDC if needed.</p>
          </div>
        )}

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
                      disabled={busy || !!unrecorded}
                      onClick={() => void act(`Proposed ${o.toUpperCase()}.`, async (address) => void (await send(`/pools/${id}/propose`, { outcome: o, wallet: solanaAccountRef(address) }, "propose", address)))}
                    >
                      {o === "void" ? "Void (refund all)" : `Result: ${o.toUpperCase()}`}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p>Entries are closed. Waiting for {pool.creatorName} to propose the result.</p>
            )}
          </div>
        )}

        {pool.status === "proposed" && (
          <div className="callout sledge-resolve">
            <p>
              Proposed result: <b>{pool.proposed.toUpperCase()}</b>. {objectionLeft ? `Objections close in ${objectionLeft}.` : "Finalizing…"}
            </p>
            {pool.canObject && (
              <button
                className="button ghost"
                disabled={busy || !!unrecorded}
                onClick={() => void act("Objection sent. The Sledge arbiter will decide.", async (address) => void (await send(`/pools/${id}/object`, { wallet: solanaAccountRef(address) }, "object", address)))}
              >
                Object to this result
              </button>
            )}
          </div>
        )}
        {pool.status === "disputed" && <p className="callout">Someone objected. The Sledge arbiter will decide the result.</p>}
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

        <details className="sledge-rules">
          <summary>Rules</summary>
          <p className="small">{pool.criteria}</p>
          <p className="small muted">
            Source: {pool.source}. Winners split the losing side pro rata; a correct pick never returns less than its stake. Void,
            one-sided or under-minimum pools refund everyone.
          </p>
        </details>
        <CaseComposer target={{type:"round",id:pool.id,groupId:pool.groupId,label:pool.question}} title="Report a concern about this pool"/>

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
          <a className="button" href={blink} target="_blank" rel="noreferrer">
            Blink ↗
          </a>
          <a className="button ghost" href={pool.explorerUrl} target="_blank" rel="noreferrer">
            On-chain ↗
          </a>
        </div>
      </div>
    </SledgeSheet>
  );
}

// ------------------------------------------------------------------ receipts

export function SledgeReceipts() {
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
  if (!solanaConfigured) return null;
  return (
    <section className="subsection sledge-section">
      <h3>Pool stakes</h3>
      {error && <div className="feed-feedback" role="alert"><p>{error}</p><button className="button small" onClick={() => void load()}>Retry receipts</button></div>}
      {!rows && !error && <p className="small muted" role="status">Loading pool receipts…</p>}
      {rows && !rows.length && <p className="small muted">No stakes yet. Open a group and back a side.</p>}
      {rows?.map((r) => (
        <details className="practice-receipt" key={r.id}>
          <summary>
          <div>
            <b>{r.question}</b>
            <p className="small muted">
              <span className={r.side}>{r.side.toUpperCase()}</span> {money(r.amount)} test USDC ·{" "}
              {r.status === "final" ? "Resolved · "+r.outcome.toUpperCase()+" · check settlement on-chain" : r.status}
            </p>
          </div>
          <span className="badge">Solana receipt</span></summary>
          <a className="button ghost" href={r.explorerUrl} target="_blank" rel="noreferrer">
            View stake transaction
          </a>
          <CaseComposer kind="support" target={{type:"receipt",id:r.id,groupId:null,label:"Your Solana receipt "+r.id.slice(0,8)}} title="Get help with this receipt"/>
        </details>
      ))}
    </section>
  );
}
