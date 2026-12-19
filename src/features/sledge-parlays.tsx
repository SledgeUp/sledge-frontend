"use client";
import { PaymentRecovery, useRecovery, operationNotice, type PreparedMeta } from "./transaction-recovery";
import { PersonalSettlements } from "./operations-dashboard";
import { Select, minuteOptions } from "./select";
import { CaseComposer } from "./care";
// Engineer A: on-chain parlays inside groups. The Sledge program holds every ticket's money and
// pays out; the leg text lives with the backend and is committed on-chain by hash, which this
// screen recomputes. Wallets sign; the Sledge relayer pays network fees, so nobody needs SOL.
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  PARLAY_MAX_LEGS,
  objectionReasons,
  parlayLegsHash,
  request,
  type GroupDetail,
  type MarketParlay,
  type MarketParlayPrepared,
  type MarketParlayReceipt,
  type MarketParlaySummary,
  type MarketPool,
  type MarketPoolSummary,
  type MarketTicket,
  type Profile,
  type WalletLink,
} from "@vertigo/consumer-contracts";
import { signAndSend, solanaAccountRef, solanaCluster, solanaConfigured } from "../lib/solana-wallet";
import { scene } from "./event-photo";
import { InterfaceIcon } from "./interface-icon";
import { ShareCard } from "./share-card";
import { SledgeSheet, WalletChip, WalletPicker, startConnect, errText, money, amountInput, parseMoney, post, until, useNow, useSolanaWallet, objectionLabels, receiptStatusText } from "./sledge";

type Wallet = ReturnType<typeof useSolanaWallet>;
type Leg = { question: string; criteria: string; copiedFrom?: { id: string; closeAt: string } };
const blankLeg = (): Leg => ({ question: "", criteria: "" });

const legTemplates: { label: string; leg: Leg }[] = [
  { label: "Cricket · team wins", leg: { question: "India beat Australia?", criteria: "Official match result. VOID if no result." } },
  { label: "Cricket · player 50+", leg: { question: "Kohli scores 50+?", criteria: "Scorecard. VOID if he doesn't bat." } },
  { label: "Cricket · total runs", leg: { question: "First innings over 300?", criteria: "Official scorecard, first innings total." } },
  { label: "Cricket · top wicket-taker", leg: { question: "Bumrah takes 3+ wickets?", criteria: "Scorecard. VOID if he doesn't bowl." } },
  { label: "Football · team wins", leg: { question: "Arsenal beat Chelsea?", criteria: "Regular time. A draw is NO. VOID if postponed." } },
  { label: "Football · both score", leg: { question: "Both teams score?", criteria: "Regular time. VOID if abandoned." } },
  { label: "Football · goals", leg: { question: "3+ goals in the match?", criteria: "Regular time, both teams combined." } },
];

const statusText = (p: Pick<MarketParlaySummary, "status" | "settlement" | "closeAt">, now: number) => {
  const left = until(p.closeAt, now);
  switch (p.status) {
    case "pending":
      return "Confirming…";
    case "open":
      return left ? `Open · closes in ${left}` : "Closing";
    case "closed":
      return "Waiting for results";
    case "proposed":
      return "Results proposed";
    case "disputed":
      return "Disputed";
    default:
      return p.settlement === "noWinner"
        ? "No perfect ticket · refunds due"
        : p.settlement === "cancelled"
          ? "Cancelled · refunds due"
          : p.settlement === "settled"
            ? "Settled"
            : "Scoring…";
  }
};

function ParlayChip({ parlay, now }: { parlay: Pick<MarketParlaySummary, "status" | "settlement" | "closeAt">; now: number }) {
  return <span className={"chip sledge-chip sledge-" + parlay.status}>{statusText(parlay, now)}</span>;
}

const modeText = (mode: "perfect" | "closest") => (mode === "perfect" ? "Every leg must hit" : "Closest ticket wins");

// ------------------------------------------------------------------ parlays in a group

export function SledgeParlays({ group, profile, onSharedSlips, onProposals }: { group: GroupDetail; profile: Profile; onSharedSlips?:()=>void; onProposals?:()=>void }) {
  const [parlays, setParlays] = useState<MarketParlaySummary[]>([]);
  const [linked, setLinked] = useState<WalletLink[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState<{ source?: MarketParlay } | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const now = useNow(5000);
  const canCreate = group.role === "owner" || group.role === "host";
  const refreshLinked = useCallback(async () => setLinked(await request<WalletLink[]>("/wallets")), []);
  const wallet = useSolanaWallet(linked, refreshLinked);
  const refresh = useCallback(async () => {
    try {
      setParlays(await request<MarketParlaySummary[]>(`/groups/${group.id}/parlays`));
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
  useEffect(()=>{
    const raw=sessionStorage.getItem("sledge-host-market");
    if(!raw)return;
    try{
      const target=JSON.parse(raw) as {groupId:string;kind:string;id:string};
      if(target.groupId===group.id&&target.kind==="parlay"&&target.id){
        sessionStorage.removeItem("sledge-host-market");
        setOpen(target.id);
      }
    }catch{sessionStorage.removeItem("sledge-host-market");}
  },[group.id]);
  useEffect(() => {
    const target = sessionStorage.getItem("sledge-open-slip");
    if (target && parlays.some((p) => p.id === target)) {
      sessionStorage.removeItem("sledge-open-slip");
      setOpen(target);
    }
  }, [parlays]);
  if (!solanaConfigured) return null;
  return (
    <section className="subsection sledge-section group-market-list">
      <div className="spread group-page-heading">
        <div>
          <h3>Parlays · on Solana</h3>
          <p className="small muted">Play solo or split a ticket with friends. The host sets the winning rule.</p>
        </div>
        <div className="actions">
          {onProposals && group.role && <button className="button" onClick={onProposals}>Parlay proposals</button>}
          {onSharedSlips && group.role && <button className="button" onClick={onSharedSlips}>Shared slips</button>}
          <WalletChip wallet={wallet} busy={busy} onConnect={() => startConnect(wallet, () => setPicking(true))} />
          {canCreate && (
            <button className="button primary" disabled={busy} onClick={() => setCreating({})}>
              ＋ New parlay
            </button>
          )}
        </div>
      </div>
      {error && <p className="sheet-error">{error}</p>}
      {parlays.length ? (
        <div className="sledge-grid">
          {parlays.map((p) => (
            <button key={p.id} className="sledge-card" onClick={() => setOpen(p.id)}>
              <div className="spread">
                <span className="small muted">
                  {p.legCount} legs · {modeText(p.mode)}
                </span>
                <ParlayChip parlay={p} now={now} />
              </div>
              <h4>{p.title}</h4>
              <div className="spread small">
                <span>{money(p.entryFee)} test USDC per ticket</span>
                <span>
                  {p.ticketCount} {p.ticketCount === 1 ? "ticket" : "tickets"} · pot <b>{money(p.pot)}</b>
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="empty">
          <span className="empty-symbol">◎</span>
          <h3>No parlays yet</h3>
          <p>{canCreate ? "Stack a few legs from this weekend's matches." : "Hosts can start a parlay for the next matches."}</p>
        </div>
      )}
      {picking && (
        <WalletPicker
          signers={wallet.signers}
          busy={busy}
          onClose={() => setPicking(false)}
          onPick={(s) => {
            setBusy(true);
            void wallet
              .connect(s)
              .then(() => setPicking(false))
              .catch((e) => setError(errText(e)))
              .finally(() => setBusy(false));
          }}
        />
      )}
      {creating && canCreate && (
        <CreateParlaySheet
          group={group}
          format={creating.source}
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
      {open && !creating && (
        <ParlaySheet
          key={open}
          id={open}
          group={group}
          onReuse={canCreate ? (source) => setCreating({ source }) : undefined}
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

// ------------------------------------------------------------------ create

export function CreateParlaySheet({
  group,
  format,
  selectedLegs,
  draftTitle,
  matchdayStart,
  wallet,
  onConnect,
  onClose,
  onCreated,
}: {
  group: GroupDetail;
  format?: MarketParlay;
  selectedLegs?: Leg[];
  draftTitle?: string;
  matchdayStart?: string;
  wallet: Wallet;
  onConnect: () => void;
  onClose: () => void;
  onCreated: (id: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(draftTitle ?? "");
  const [legs, setLegs] = useState<Leg[]>(() => selectedLegs ?? (matchdayStart && format
    ? format.legs.map(({question,criteria})=>({question,criteria}))
    : Array.from({ length: format?.legCount ?? 2 }, blankLeg)));
  const [reviewed,setReviewed]=useState(!matchdayStart);
  const [groupPools, setGroupPools] = useState<MarketPoolSummary[] | null>(null);
  const [poolError, setPoolError] = useState("");
  const [selectedPool, setSelectedPool] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [price, setPrice] = useState(format ? amountInput(format.entryFee) : "10");
  const [mode, setMode] = useState<"perfect" | "closest">(format?.mode ?? "perfect");
  const [closeIn, setCloseIn] = useState<number | null>(format || selectedLegs ? null : 120);
  const [objection, setObjection] = useState(30);
  const [maxTeam, setMaxTeam] = useState(format?.maxTeam ?? 3);
  const [busy, setBusy] = useState(false);
  const recovery=useRecovery();
  const [createdId,setCreatedId]=useState<string|null>(null);
  const pendingCreate=recovery.hasPending(undefined,"parlay.create");
  useEffect(()=>{
    if(!createdId)return;
    const result=recovery.entries.find(item=>item.resourceId===createdId&&item.action==="parlay.create");
    if(result?.row?.status==="recorded"){setCreatedId(null);void onCreated(createdId);}
    else if(result?.row?.nextAction==="prepare_again")setCreatedId(null);
  },[createdId,recovery.entries,onCreated]);
  const [error, setError] = useState("");
  const setLeg = (i: number, patch: Partial<Leg>) => setLegs((old) => old.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const now = useNow(1000);
  const latestClose = Math.min(matchdayStart ? Date.parse(matchdayStart) : Infinity,...legs.map((leg) => leg.copiedFrom ? Date.parse(leg.copiedFrom.closeAt) : Infinity));
  const closeTooLate = closeIn !== null && now + closeIn * 60_000 > latestClose;
  const openPools = (groupPools ?? []).filter((pool) => pool.status === "open" && Date.parse(pool.closeAt) > now &&
    !legs.some((leg) => leg.copiedFrom?.id === pool.id));
  const refreshGroupPools = useCallback(async () => {
    setPoolError("");
    try {
      setGroupPools(await request<MarketPoolSummary[]>(`/groups/${group.id}/pools`));
    } catch {
      setPoolError("Couldn’t load group pools.");
    }
  }, [group.id]);
  useEffect(() => { if(!selectedLegs) void refreshGroupPools(); }, [refreshGroupPools,selectedLegs]);
  const copyPool = async () => {
    if (copying || !openPools.some((pool) => pool.id === selectedPool)) return;
    setCopying(true);
    setPoolError("");
    try {
      const pool = await request<MarketPool>(`/pools/${selectedPool}`);
      if (pool.groupId !== group.id || pool.status !== "open" || Date.parse(pool.closeAt) <= Date.now()) {
        await refreshGroupPools();
        throw new Error("This pool has closed. Choose an open pool or write a new leg.");
      }
      const leg: Leg = { question: pool.question, criteria: pool.criteria, copiedFrom: { id: pool.id, closeAt: pool.closeAt } };
      setLegs((current) => {
        const blank = current.findIndex((item) => !item.question.trim() && !item.criteria.trim());
        if (blank >= 0) return current.map((item, index) => index === blank ? leg : item);
        return current.length < PARLAY_MAX_LEGS ? [...current, leg] : current;
      });
      setSelectedPool(null);
    } catch (error) {
      setPoolError(errText(error));
    } finally {
      setCopying(false);
    }
  };
  const formReady = title.trim().length >= 3 && new TextEncoder().encode(title.trim()).length <= 64 && legs.every((leg) =>
    leg.question.trim().length >= 3 && new TextEncoder().encode(leg.question.trim()).length <= 160 && leg.criteria.trim().length >= 3);
  const submit = async () => {
    if(busy||pendingCreate)return;
    setBusy(true);
    setError("");
    try {
      if (!wallet.address) throw new Error("Connect your Solana wallet first.");
      if (!formReady || !reviewed) throw new Error("Review the questions and rules for every leg.");
      if (closeIn === null) throw new Error("Choose when tickets close.");
      const closeAt = Date.now() + closeIn * 60_000;
      if (closeAt > latestClose) throw new Error("Choose a deadline before the matchday or copied pools close.");
      if (!wallet.isLinked) await wallet.link();
      const prepared = await recovery.prepare<MarketParlayPrepared & PreparedMeta & { id: string }>(`/groups/${group.id}/parlays`, {
        title,
        legs: legs.map((l) => ({ question: l.question.trim(), criteria: l.criteria.trim() })),
        entryFee: parseMoney(price).toString(),
        mode,
        closeAt: new Date(closeAt).toISOString(),
        objectionMinutes: objection,
        maxTeam,
        wallet: solanaAccountRef(wallet.address),
      });
      if(prepared.signature)setCreatedId(prepared.id);
      if(await recovery.execute(prepared,prepared.id))return;
      const signature = await signAndSend(prepared.transaction);
      await post(`/parlays/${prepared.id}/receipts`, { signature, kind: "create", wallet: solanaAccountRef(wallet.address) });
      await onCreated(prepared.id);
    } catch (e) {
      setError(operationNotice(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SledgeSheet className="market-screen" title={format ? "Parlay from format" : "New parlay"} onClose={onClose} error={error} busy={busy}>
      <PaymentRecovery compact action="parlay.create"/>
      <div className="market-compose"><section className="market-column">
      {format && (
        <div className="market-reuse">
          <b>Format from {format.title}</b>
          <p className="small muted">The winning rule, ticket price and owner limit are filled in. Add fresh legs and choose when tickets close.</p>
        </div>
      )}
      <p className="muted small">Add 2–{PARLAY_MAX_LEGS} Yes/No questions and say how each is decided. Close entries before play begins.</p>
      <label className="field">
        <span>Name</span>
        <input value={title} placeholder="e.g. Weekend parlay" maxLength={64} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <h4 className="sledge-subhead">Legs</h4>
      {!selectedLegs&&<div className="callout">
        <p className="small">Copy a question and its rule from an open group pool, or write your own. The parlay has its own pot and each result is recorded separately.</p>
        {openPools.length > 0 && (
          <div className="actions">
            <Select ariaLabel="Choose group pool" placeholder="Choose an open group pool" value={selectedPool} onChange={setSelectedPool}
              options={openPools.map((pool) => ({ value: pool.id, label: pool.question }))} disabled={busy || copying} />
            <button className="button small" disabled={busy || copying || !openPools.some((pool) => pool.id === selectedPool) ||
              (legs.length >= PARLAY_MAX_LEGS && !legs.some((leg) => !leg.question.trim() && !leg.criteria.trim()))} onClick={() => void copyPool()}>
              {copying ? "Adding…" : "Add pool as leg"}
            </button>
          </div>
        )}
        {!poolError && !groupPools && <p className="small muted" role="status">Loading group pools…</p>}
        {!poolError && groupPools && !openPools.length && <p className="small muted">No other open group pools to add. You can enter your own questions below.</p>}
        {poolError && <div className="feed-feedback" role="status"><span>{poolError}</span><button className="button small" onClick={() => void refreshGroupPools()}>Refresh pools</button></div>}
      </div>}
      {selectedLegs&&<p className="small muted">These questions and rules come from the selected group pools. The new parlay has its own pot and results.</p>}
      <ol className="parlay-legs-edit">
        {legs.map((l, i) => (
          <li key={i}>
            <div className="parlay-leg-fields">
              <input aria-label={`Leg ${i + 1} question`} value={l.question} readOnly={!!selectedLegs} maxLength={160} placeholder="Will…?" onChange={(e) => setLeg(i, { question: e.target.value })} />
              <input aria-label={`Leg ${i + 1} rule`} value={l.criteria} readOnly={!!selectedLegs} maxLength={500} placeholder="How it's decided" onChange={(e) => setLeg(i, { criteria: e.target.value })} />
              {l.copiedFrom && <span className="muted small">Copied from a group pool</span>}
            </div>
            {!selectedLegs && legs.length > 2 && (
              <button className="icon" aria-label={`Remove leg ${i + 1}`} onClick={() => setLegs((old) => old.filter((_, k) => k !== i))}>
                ×
              </button>
            )}
          </li>
        ))}
      </ol>
      {!selectedLegs&&<details className="sledge-rules">
        <summary>Optional sports templates</summary>
        <div className="chips">
          {legTemplates.map((t) => (
            <button key={t.label} className="chip" disabled={busy || copying || (legs.length >= PARLAY_MAX_LEGS && !legs.some((leg) => !leg.question.trim() && !leg.criteria.trim()))} onClick={() => setLegs((old) => {
              const blank = old.findIndex((leg) => !leg.question.trim() && !leg.criteria.trim());
              return blank >= 0 ? old.map((leg, i) => i === blank ? { ...t.leg } : leg) : [...old, { ...t.leg }];
            })}>
              ＋ {t.label}
            </button>
          ))}
        </div>
      </details>}
      {!selectedLegs && legs.length < PARLAY_MAX_LEGS && <button className="button small" disabled={busy || copying} onClick={() => setLegs((old) => [...old, blankLeg()])}>＋ Add blank leg</button>}
      {matchdayStart&&<label className="market-review"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I’ve reviewed every question and rule for the new matchday.</label>}
      </section><section className="market-order"><h3>Ticket settings</h3>
      <h4 className="sledge-subhead">Winning rule</h4>
      <div className="practice-choice-grid" role="group" aria-label="Winning rule">
        <button className={"practice-choice" + (mode === "perfect" ? " active" : "")} aria-pressed={mode === "perfect"} onClick={() => setMode("perfect")}>
          <b>Every leg must hit</b>
          <span className="small">Perfect tickets split the pot. If nobody hits them all, entries are refunded.</span>
        </button>
        <button className={"practice-choice" + (mode === "closest" ? " active" : "")} aria-pressed={mode === "closest"} onClick={() => setMode("closest")}>
          <b>Closest ticket wins</b>
          <span className="small">The highest score wins. Tied tickets split the pot.</span>
        </button>
      </div>
      {closeTooLate && <p className="small sheet-error">Choose an earlier deadline so tickets close before the matchday or the copied pools.</p>}
      <div className="sledge-row">
        <label className="field">
          <span>Ticket price (test USDC)</span>
          <input aria-label="Ticket price" value={price} inputMode="decimal" onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label className="field">
          <span>Tickets close in</span>
          <Select ariaLabel="Tickets close in" value={closeIn} onChange={setCloseIn} placeholder="Choose a new close time" options={minuteOptions([2, 5, 10, 30, 60, 120, 240, 720, 1440, 2880])} />
        </label>
        <label className="field">
          <span>Objection window</span>
          <Select ariaLabel="Objection window" value={objection} onChange={setObjection} options={minuteOptions([1, 2, 5, 15, 30, 60, 180, 720])} />
        </label>
        <label className="field">
          <span>Owners per ticket</span>
          <Select ariaLabel="Owners per ticket" value={maxTeam} onChange={setMaxTeam} options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: n === 1 ? "Solo only" : `Up to ${n}` }))} />
        </label>
      </div>
      <p className="small muted">Created on Solana {solanaCluster} with test USDC. Fees are covered by Sledge.</p>
      {wallet.address ? (
        <button className="button primary wide" disabled={busy || pendingCreate || copying || !formReady || !reviewed || closeIn === null || closeTooLate} onClick={() => void submit()}>
          {busy ? "Waiting for your wallet…" : wallet.isLinked ? "Create parlay" : "Verify wallet & create parlay"}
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

// ------------------------------------------------------------------ detail

function ParlaySheet({
  id,
  group,
  profile,
  wallet,
  onConnect,
  onClose,
  onReuse,
}: {
  id: string;
  group: GroupDetail;
  profile: Profile;
  wallet: Wallet;
  onConnect: () => void;
  onClose: () => void;
  onReuse?: (parlay: MarketParlay) => void;
}) {
  const [parlay, setParlay] = useState<MarketParlay | null>(null);
  const [verification, setVerification] = useState<{ key: string; valid: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const recovery=useRecovery();
  const pendingOperation=recovery.hasPending(id);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [objecting, setObjecting] = useState(false);
  const [objectReason, setObjectReason] = useState<(typeof objectionReasons)[number]>("wrong-result");
  const [objectNote, setObjectNote] = useState("");
  const now = useNow(1000);
  const load = useCallback(async () => {
    try {
      setParlay(await request<MarketParlay>(`/parlays/${id}`));
    } catch (e) {
      setError(errText(e));
    }
  }, [id]);
  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(t);
  }, [load]);
  const legKey = parlay ? parlay.legsHash + JSON.stringify(parlay.legs.map((l) => [l.question, l.criteria])) : "";
  const verified = parlay?.legsVerified === false ? false : verification?.key === legKey ? verification.valid : null;
  useEffect(() => {
    if (!parlay) return;
    let current = true;
    void parlayLegsHash(parlay.legs)
      .then((hash) => { if (current) setVerification({ key: legKey, valid: hash === parlay.legsHash }); })
      .catch(() => { if (current) setVerification({ key: legKey, valid: false }); });
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legKey]);
  const act = async (label: string, fn: (address: string) => Promise<void>) => {
    if(busy||pendingOperation)return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!wallet.address) throw new Error("Connect your Solana wallet first.");
      if (!wallet.isLinked) await wallet.link();
      await fn(wallet.address);
      setNotice(label);
      await load();
    } catch (e) {
      setError(operationNotice(e));
    } finally {
      setBusy(false);
    }
  };
  const send = async (path: string, body: object, kind: string, address: string, reason?: string) => {
    const prepared = await recovery.prepare<MarketParlayPrepared & PreparedMeta>(path, { ...body, wallet: solanaAccountRef(address) });
    if(await recovery.execute(prepared,id))return prepared;
    const signature = await signAndSend(prepared.transaction);
    setParlay(
      await post<MarketParlay>(`/parlays/${id}/receipts`, {
        signature,
        kind,
        wallet: solanaAccountRef(address),
        ...(prepared.entry ? { entry: prepared.entry } : {}),
        ...(reason ? {reason} : {}),
      }),
    );
    return prepared;
  };
  if (!parlay)
    return (
      <SledgeSheet className="market-screen prediction-detail parlay-detail" title="Parlay" onClose={onClose} error={error}>
        <p className="muted">Loading from Solana…</p>
      </SledgeSheet>
    );
  const objectionLeft = parlay.objectionEndsAt ? until(parlay.objectionEndsAt, now) : null;
  const myTickets = parlay.tickets.filter((t) => t.mine);
  const myPayout = myTickets.reduce<bigint | null>((sum, t) => {
    const mine = t.owners.filter((o) => o.mine);
    if (mine.some((o) => o.payout === null)) return sum;
    return (sum ?? 0n) + mine.reduce((a, o) => a + BigInt(o.payout ?? "0"), 0n);
  }, null);
  const myStake = myTickets.reduce((a, t) => a + t.owners.filter((o) => o.mine && o.funded).reduce((b, o) => b + BigInt(o.share), 0n), 0n);
  const share = encodeURIComponent(`Open this shared ticket on Sledge · ${parlay.shareUrl}`);
  const artwork = scene([parlay.title, ...parlay.legs.map(leg => leg.question)].join(" "));
  return (
    <SledgeSheet className="market-screen prediction-detail parlay-detail" title="Parlay" onClose={onClose} error={error} busy={busy}>
      <div className={`market-layout parlay-layout${parlay.canBuy ? " parlay-detail-open" : ""}`}>
        <section className="market-heading">
          <header className="prediction-cover" style={{
            backgroundImage: `linear-gradient(180deg, #090d12b8, #090d12df 70%, #090d12f5), url(/pulse/${artwork}.jpg)`,
          }}>
            <div className="prediction-byline">
              <span>Hosted by {parlay.creatorName}</span>
              <ParlayChip parlay={parlay} now={now} />
            </div>
            <div>
              <h3 className="sledge-question">{parlay.title}</h3>
              <p className="parlay-mode">{parlay.legs.length} {parlay.legs.length === 1 ? "leg" : "legs"} · {modeText(parlay.mode)}</p>
            </div>
          </header>
          <dl className="parlay-detail-stats">
            <div><dt>Prize pool</dt><dd>{money(parlay.pot)} <small>test USDC</small></dd></div>
            <div><dt>Per ticket</dt><dd>{money(parlay.entryFee)} <small>test USDC</small></dd></div>
            <div><dt>Tickets</dt><dd>{parlay.ticketCount}</dd></div>
          </dl>
        {onReuse && parlay.status !== "pending" && (
          <div className="actions">
            <button className="button" disabled={busy || pendingOperation} onClick={() => onReuse(parlay)}>Reuse parlay format</button>
          </div>
        )}
        {notice && <p className="sledge-notice" role="status">{notice}</p>}

        </section>
        <section className="market-column" aria-label="Questions and results">
        <section className="parlay-detail-legs" aria-label="Parlay legs">
        <h4>Legs</h4>
        <ol className="parlay-legs">
          {parlay.legs.map((l) => (
            <li key={l.index}>
              <div>
                <b>{l.question}</b>
                {l.criteria && <p className="small muted">{l.criteria}</p>}
              </div>
              <div className="parlay-leg-result">
                <span className={"chip leg-" + l.result}>
                  {l.result === "pending" ? "Pending" : l.result.toUpperCase()}
                  {l.stage === "live" && " · live"}
                  {l.stage === "proposed" && " · proposed"}
                </span>
                {parlay.canSetResults && (
                  <span className="actions">
                    {(["yes", "no", "void"] as const).map((o) => (
                      <button
                        key={o}
                        className={"chip" + (l.result === o ? " selected" : "")}
                        disabled={busy}
                        aria-label={`Leg ${l.index + 1} ${o}`}
                        onClick={() =>
                          void act(`Leg ${l.index + 1}: ${o.toUpperCase()}.`, async (address) => {
                            setParlay(await post<MarketParlay>(`/parlays/${id}/legs/${l.index}/result`, { outcome: l.result === o ? null : o, wallet: solanaAccountRef(address) }));
                          })
                        }
                      >
                        {o === "void" ? "Void" : o.toUpperCase()}
                      </button>
                    ))}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
        <p className={`small parlay-terms-state${verified === false ? " unverified" : ""}`} role="status">
          {verified === null ? "Checking the questions against Solana…" : verified ? "These questions match the rules recorded on Solana." : "The questions could not be verified on Solana. Ticket payments are unavailable."}
        </p>
        </section>

        {parlay.status === "closed" && (
          <div className="callout sledge-resolve">
            {parlay.canSetResults ? (
              <>
                <p>Tickets are closed. Record each leg as it finishes; everyone sees it live. When every leg is in, propose them on-chain.</p>
                <button
                  className="button primary"
                  disabled={busy || pendingOperation || !parlay.canPropose}
                  onClick={() => void act("Results proposed. Friends can object until the window closes.", async (address) => void (await send(`/parlays/${id}/propose`, {}, "propose", address)))}
                >
                  Propose results on-chain
                </button>
              </>
            ) : (
              <p>Tickets are closed. Waiting for {parlay.creatorName} to record results.</p>
            )}
          </div>
        )}
        {parlay.status === "proposed" && (
          <div className="callout sledge-resolve">
            <p>Results proposed. {objectionLeft ? `Objections close in ${objectionLeft}.` : "Finalizing…"}</p>
            {parlay.canObject && !objecting && (
              <button className="button ghost" disabled={busy || pendingOperation} onClick={() => setObjecting(true)}>Object to these results</button>
            )}
            {parlay.canObject && objecting && (
              <div className="objection-form">
                <label className="field"><span>Why are you objecting?</span><Select value={objectReason} onChange={setObjectReason} options={objectionReasons.map(r => ({value:r,label:objectionLabels[r]}))}/></label>
                <label className="field"><span>Details (optional)</span><input value={objectNote} maxLength={200} onChange={e=>setObjectNote(e.target.value)} placeholder="Which leg or result is incorrect?"/></label>
                <div className="actions">
                  <button className="button ghost" disabled={busy} onClick={()=>setObjecting(false)}>Cancel</button>
                  <button className="button primary" disabled={busy || pendingOperation} onClick={()=>void act("Objection sent. The Sledge arbiter will decide.",async address=>{
                    const reason = objectNote.trim() ? `${objectReason}: ${objectNote.trim()}` : objectReason;
                    await send(`/parlays/${id}/object`, {reason}, "object", address, reason);
                    setObjecting(false);
                  })}>Send objection</button>
                </div>
              </div>
            )}
          </div>
        )}
        {parlay.status === "disputed" && <p className="callout">Someone objected. The Sledge arbiter will decide the results.</p>}
        {parlay.status === "final" && (
          <div className="sledge-result">
            <h4>
              {parlay.settlement === "settled"
                ? `${parlay.winners} winning ${parlay.winners === 1 ? "ticket" : "tickets"}${parlay.maxScore !== null ? ` · ${parlay.maxScore} correct` : ""}`
                : parlay.settlement === "noWinner"
                  ? "Nobody hit every leg: refund due to every owner"
                  : parlay.settlement === "cancelled"
                    ? "Cancelled: refund due to every owner"
                    : "Scoring tickets…"}
            </h4>
            {myPayout !== null && myStake > 0n && (
              <p>
                Calculated payout: <b>{money(myPayout)}</b> (staked {money(myStake)}). Check your wallet for the transfer.
              </p>
            )}
            <p className="small muted">Paid out so far: {money(parlay.paidOut)}</p>
          </div>
        )}

        </section>
        <aside className="market-order" aria-label="Ticket desk">
        <header className="prediction-order-header">
          <h3>{parlay.canBuy ? "Build your ticket" : "Your tickets"}</h3>
          {parlay.canBuy && <time dateTime={parlay.closeAt}>Closes {new Date(parlay.closeAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time>}
        </header>
        <PaymentRecovery compact resourceId={id}/>
        {parlay.status==="final" && <PersonalSettlements kind="parlay" resourceId={id}/>}
        {parlay.canBuy && myTickets.length > 0 && <h4 className="sledge-subhead">Your tickets</h4>}
        {myTickets.length ? (
          <div className="parlay-tickets">
            {myTickets.map((t) => (
              <TicketCard key={t.address} ticket={t} parlay={parlay} profile={profile} busy={busy || pendingOperation || !verified} onFund={() => void act("Share paid. The ticket locks once every owner pays.", async (address) => void (await send(`/parlays/${id}/tickets/${t.address}/fund`, {}, "fund", address)))} />
            ))}
          </div>
        ) : (
          parlay.canBuy ? null : <p className="small muted">You have no tickets in this parlay.</p>
        )}

        {parlay.canBuy && !wallet.address && (
          <p className="small muted parlay-connect-copy">
            Pick a side for every leg.{parlay.maxTeam > 1 ? ` Pay on your own or split the ticket among up to ${parlay.maxTeam} owners.` : ""}
          </p>
        )}
        {parlay.canBuy && verified &&
          (wallet.address ? (
            <TicketBuilder parlay={parlay} group={group} profile={profile} busy={busy || pendingOperation} onBuy={(body, address) => act("Ticket bought. Good luck.", async () => {
              const prepared = await send(`/parlays/${id}/tickets`, body, "ticket", address);
              if (prepared.faucet) setNotice("Ticket bought. 50 free test USDC came with it.");
            })} address={wallet.address} />
          ) : (
            <button className="button primary wide" onClick={onConnect}>
              ◎ Connect wallet to buy a ticket
            </button>
          ))}

        </aside>
        <section className="market-extras" aria-label="Rules and sharing">
        <details className="sledge-rules" open>
          <summary>How this ticket wins</summary>
          <p className="small">
            {parlay.mode === "perfect"
              ? "Only tickets that get every leg right win, and they split the pot equally. If no ticket does, every stake is refunded."
              : "The ticket(s) with the most correct legs split the pot equally."}{" "}
            A void leg doesn't count. Co-owners split their ticket's winnings by what each paid. A ticket only counts once every owner has paid before close.
          </p>
          <p className="small muted">
            Leg fingerprint {parlay.legsHash.slice(0, 16)}… on Solana {parlay.cluster}.
          </p>
        </details>

        <CaseComposer target={{type:"round",id:parlay.id,groupId:parlay.groupId,label:parlay.title}} title="Report a concern about this parlay"/>
        <ShareCard card={{title:parlay.title,label:parlay.legs.length+"-leg parlay",note:parlay.status==="final"?(parlay.settlement==="noWinner"?"No perfect ticket · refunds due":parlay.settlement==="cancelled"?"Cancelled · refunds due":"Results finalized"):"Build a ticket with friends",finalized:parlay.status==="final",href:"/app#slip="+parlay.address}}/>
        <div className="sledge-share">
          <button
            className="button"
            onClick={() => {
              void navigator.clipboard?.writeText(parlay.shareUrl);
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
          <a className="button ghost" href={parlay.explorerUrl} target="_blank" rel="noreferrer">
            On-chain ↗
          </a>
        </div>
        </section>
      </div>
    </SledgeSheet>
  );
}

function TicketBuilder({
  parlay,
  group,
  profile,
  busy,
  address,
  onBuy,
}: {
  parlay: MarketParlay;
  group: GroupDetail;
  profile: Profile;
  busy: boolean;
  address: string;
  onBuy: (body: object, address: string) => Promise<void>;
}) {
  const [picks, setPicks] = useState<("yes" | "no" | null)[]>(() => parlay.legs.map(() => null));
  const [label, setLabel] = useState(`${profile.displayName}'s ticket`.slice(0, 32));
  const [coOwners, setCoOwners] = useState<{ userId: string; share: string }[]>([]);
  const price = BigInt(parlay.entryFee);
  const others = group.members.filter((m) => m.userId !== profile.id && !coOwners.some((c) => c.userId === m.userId));
  let coTotal = 0n;
  let shareError = "";
  try {
    coTotal = coOwners.reduce((a, c) => a + parseMoney(c.share), 0n);
  } catch (e) {
    shareError = errText(e);
  }
  const myShare = price - coTotal;
  if (!shareError && coOwners.length && (myShare < 1n || coOwners.some((c) => parseMoney(c.share) < 1n))) shareError = "Every owner pays part of the ticket.";
  const ready = picks.every((p) => p !== null) && !shareError && label.trim().length > 0;
  const split = (n: number) => {
    // Equal split across n owners; any remainder stays with you.
    const each = price / BigInt(n);
    return money(each, 6).replace(/\.?0+$/, "");
  };
  const addOwner = (userId: string) => {
    const next = [...coOwners, { userId, share: "0" }];
    const each = split(next.length + 1);
    setCoOwners(next.map((c) => ({ ...c, share: each })));
  };
  return (
    <div className="sledge-stake parlay-builder">
      <div className="spread">
        <h4 className="sledge-subhead">Your picks</h4>
        <span className="small muted">{picks.filter(Boolean).length} of {picks.length} picked</span>
      </div>
      <div className="ticket-progress" aria-hidden="true">
        {parlay.legs.map((leg, index) => <span key={leg.index} data-pick={picks[index] || undefined} />)}
      </div>
      <ol className="parlay-picks">
        {parlay.legs.map((l, i) => (
          <li key={l.index}>
            <span className="parlay-pick-question"><small>Leg {i + 1}</small>{l.question}</span>
            <span className="sledge-sides">
              {(["yes", "no"] as const).map((side) => (
                <button
                  key={side}
                  aria-label={`Leg ${i + 1} ${side}`}
                  aria-pressed={picks[i] === side}
                  disabled={busy}
                  className={"sledge-side " + side + (picks[i] === side ? " active" : "")}
                  onClick={() => setPicks((old) => old.map((p, k) => (k === i ? side : p)))}
                >
                  {side.toUpperCase()}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ol>
      <label className="field">
        <span>Ticket name</span>
        <input value={label} maxLength={32} onChange={(e) => setLabel(e.target.value)} />
      </label>
      {parlay.maxTeam > 1 && (
        <div className="parlay-people">
          <h4 className="sledge-subhead">Co-owners</h4>
          <span className="small muted">Each friend pays their share before close. The ticket locks once everyone pays, and winnings follow the same split.</span>
          {coOwners.map((c) => (
            <div className="parlay-person" key={c.userId}>
              <span>{group.members.find((m) => m.userId === c.userId)?.displayName ?? "Member"}</span>
              <input
                aria-label={`Co-owner share for ${group.members.find((m) => m.userId === c.userId)?.displayName ?? "member"} (test USDC)`}
                value={c.share}
                inputMode="decimal"
                onChange={(e) => setCoOwners((old) => old.map((x) => (x.userId === c.userId ? { ...x, share: e.target.value } : x)))}
              />
              <button className="icon" aria-label="Remove co-owner" onClick={() => setCoOwners((old) => old.filter((x) => x.userId !== c.userId))}>
                ×
              </button>
            </div>
          ))}
          {coOwners.length < parlay.maxTeam - 1 && others.length > 0 && (
            <Select ariaLabel="Add a co-owner" value={null} placeholder="＋ Add a friend to this ticket" onChange={(id: string) => addOwner(id)} options={others.map((m) => ({ value: m.userId, label: m.displayName }))} />
          )}
        </div>
      )}
      <div className="stake-review">
        <div><span>Ticket total</span><b>{money(price)} test USDC</b></div>
        <div className="parlay-payment-due"><span>You pay now</span><b>{shareError ? "—" : `${money(myShare)} test USDC`}</b></div>
        <p className="small">Your payment is your maximum loss. The winning split depends on the final pot and tickets.</p>
      </div>
      {shareError && <p className="sheet-error" role="alert">{shareError}</p>}
      <button
        className="button primary wide"
        disabled={busy || !ready}
        onClick={() =>
          void onBuy(
            {
              label: label.trim(),
              picks,
              share: myShare.toString(),
              coOwners: coOwners.map((c) => ({ userId: c.userId, share: parseMoney(c.share).toString() })),
            },
            address,
          )
        }
      >
        {busy ? "Waiting for your wallet…" : ready ? `Buy ticket · pay ${money(myShare)}` : "Complete your ticket"}
      </button>
      <p className="small muted">Sledge covers network fees. Each co-owner needs a linked Solana wallet.</p>
    </div>
  );
}

function TicketCard({ ticket, parlay, profile, busy, onFund }: { ticket: MarketTicket; parlay: MarketParlay; profile: Profile; busy: boolean; onFund: () => void }) {
  const myShare = useMemo(() => ticket.owners.find((o) => o.mine && !o.funded)?.share ?? null, [ticket]);
  const state = !ticket.locked
    ? parlay.status === "open"
      ? "Waiting for owners to pay"
      : "Didn't lock in time · refund due"
    : parlay.status === "final" && parlay.settlement === "settled"
      ? ticket.score !== null && ticket.score === parlay.maxScore
        ? "Winner"
        : "Didn't win"
      : ticket.alive
        ? parlay.mode === "perfect"
          ? "Still alive"
          : "Leading"
        : parlay.mode === "perfect"
          ? "Busted"
          : "Behind";
  return (
    <div className={"parlay-ticket" + (ticket.mine ? " mine" : "") + (ticket.locked && !ticket.alive && parlay.status !== "final" ? " busted" : "")}>
      <div className="spread">
        <b>{ticket.label}</b>
        <span className="small">{state}</span>
      </div>
      <div className="parlay-ticket-picks">
        {ticket.picks.map((p, i) => {
          const r = parlay.legs[i]?.result ?? "pending";
          const cls = r === "pending" || r === "void" ? "" : r === p ? " hit" : " miss";
          return (
            <span key={i} className={"chip " + p + cls} title={parlay.legs[i]?.question}>
              {i + 1}·{p === "yes" ? "Y" : "N"}
            </span>
          );
        })}
      </div>
      <div className="duet-owners" data-pair={ticket.owners.length === 2}>
        {ticket.owners.map((owner) => (
          <div key={owner.wallet}>
            <b>{owner.mine ? `${profile.displayName} (you)` : owner.label}</b>
            <strong>{money(owner.share)}</strong>
            <small>{owner.funded ? "Share funded" : "Awaiting payment"}</small>
            {owner.payout !== null && BigInt(owner.payout) > 0n && <small>Payout · {money(owner.payout)}</small>}
          </div>
        ))}
      </div>
      {ticket.mine && ticket.locked && (
        <ShareCard card={{
          title: parlay.title, label: parlay.legs.length+"-leg ticket",
          note: parlay.status==="final" && ticket.score!==null
            ? ticket.score+"/"+parlay.legs.filter(leg=>leg.result!=="void").length+" correct"
            : "My ticket on Sledge",
          href:"/app#slip="+parlay.address, picks:ticket.picks, finalized:parlay.status==="final",
        }}/>
      )}
      {ticket.estimate && parlay.status !== "final" && <p className="small">If it wins from here: about {money(ticket.estimate)}</p>}
      {ticket.canFund && myShare && (
        <button className="button primary" disabled={busy} onClick={onFund}>
          Pay my share · {money(myShare)}
        </button>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ receipts

export function SledgeParlayReceipts({filter="All"}:{filter?:"All"|"In play"|"Finished"}) {
  const [rows, setRows] = useState<MarketParlayReceipt[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!solanaConfigured) return;
    setError("");
    try {
      setRows(await request<MarketParlayReceipt[]>("/markets/parlay-receipts"));
    } catch (error) {
      setError(errText(error));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const visible=rows?.filter(row=>filter==="All" || (filter==="Finished")===(row.status==="final"));
  if (!solanaConfigured) return null;
  return (
    <section className="subsection sledge-section prediction-receipt-section">
      <h3><InterfaceIcon name="picks" /> Parlay tickets</h3>
      {error && <div className="feed-feedback" role="alert"><p>{error}</p><button className="button small" onClick={() => void load()}>Retry receipts</button></div>}
      {!rows && !error && <p className="small muted" role="status">Loading ticket receipts…</p>}
      {rows && !rows.length && <p className="small muted">No tickets yet. Open a group and pick a parlay.</p>}
      {rows && rows.length>0 && !visible?.length && <p className="small muted">No receipts in this view.</p>}
      {visible?.map((r) => (
        <details className="practice-receipt prediction-receipt" key={r.id}>
          <summary>
            <div className="prediction-receipt-copy">
              <b>{r.title}</b>
              <span className="prediction-receipt-meta">
                <strong>{r.kind === "ticket" ? "Ticket" : "Share"}</strong>
                <span>{money(r.amount)} test USDC</span>
              </span>
            </div>
            <span className="prediction-receipt-state" data-status={r.status}>{receiptStatusText[r.status]}</span>
          </summary>
          <div className="receipt-actions">
            <time className="small muted" dateTime={r.createdAt}>Entered · {new Date(r.createdAt).toLocaleString()}</time>
            <a className="button ghost" href={r.explorerUrl} target="_blank" rel="noreferrer">
              View ticket transaction
            </a>
            <ShareCard card={{title:r.title,label:"Parlay ticket",note:r.status==="final"?"Results finalized":"My ticket on Sledge",finalized:r.status==="final",href:"/app#slip="+r.address}}/>
            <CaseComposer kind="support" target={{ type: "receipt", id: r.id, groupId: null, label: r.title }}
              title="Get help with this receipt" />
          </div>
        </details>
      ))}
    </section>
  );
}
