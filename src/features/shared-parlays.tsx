"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  request,
  type Draft,
  type GroupDetail,
  type MarketParlay,
  type MarketParlayPrepared,
  type MarketParlaySummary,
  type Profile,
  type SharedParlayAction,
  type SharedParlayWorkspace,
  type WalletLink,
} from "@vertigo/consumer-contracts";
import {
  signAndSend,
  solanaAccountRef,
  solanaCluster,
} from "../lib/solana-wallet";
import {
  errText,
  money,
  parseMoney,
  post,
  short,
  startConnect,
  useNow,
  useSolanaWallet,
  WalletPicker,
} from "./sledge";
import { Select } from "./select";
import { PaymentRecovery, useRecovery, operationNotice, type PreparedMeta } from "./transaction-recovery";
import { PersonalSettlements } from "./operations-dashboard";
import { operationsRequest } from "../lib/operations-api";
import "../app/shared-parlays.css";

type DraftSummary = Pick<Draft, "id" | "name" | "revision">;
type Receipt = {
  signature: string;
  wallet: string;
  kind: "ticket" | "fund";
  entry: string;
  parlayId: string;
};

const amount = (value: string | bigint) => {
  const six = money(value, 6);
  const dot = six.lastIndexOf(".");
  return (
    six.slice(0, dot + 1) +
    six
      .slice(dot + 1)
      .replace(/0+$/, "")
      .padEnd(2, "0")
  );
};
const nameOf = (group: GroupDetail, userId: string) =>
  group.members.find((m) => m.userId === userId)?.displayName ??
  "Former member";
const stateLabel: Record<MarketParlay["status"], string> = {
  pending: "Confirming",
  open: "Open for funding",
  closed: "Waiting for results",
  proposed: "Result proposed",
  disputed: "Result disputed",
  final: "Final result",
};
const timestamp = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

export function SharedParlays({
  group,
  profile,
  initialId,
  focusReviewId,
  onParlays,
}: {
  group: GroupDetail;
  profile: Profile;
  initialId?: string;
  focusReviewId?: string;
  onParlays: (parlayId?: string) => void;
}) {
  const [list, setList] = useState<DraftSummary[] | null>(null);
  const [selected, setSelected] = useState<string | null>(initialId ?? null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [slipName, setSlipName] = useState("");
  const [proposal, setProposal] = useState<{parlayId: string; name: string} | null>(null);
  const [contestHint, setContestHint] = useState<{draftId: string; parlayId: string} | null>(null);
  useEffect(() => {
    try {
      const key = "sledge-shared-parlay-choice:" + profile.id + ":" + group.id;
      const stored = sessionStorage.getItem(key);
      if (!stored) return;
      sessionStorage.removeItem(key);
      const choice = JSON.parse(stored) as {parlayId: string; name: string};
      setProposal(choice);
      setSlipName(choice.name);
      setSelected(null);
    } catch { /* The ordinary slip form still works without storage. */ }
  }, [profile.id, group.id]);
  const refresh = useCallback(async () => {
    try {
      setList(await request<DraftSummary[]>(`/groups/${group.id}/drafts`));
      setError("");
    } catch (e) {
      setError(errText(e));
    }
  }, [group.id]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (initialId) setSelected(initialId);
  }, [initialId]);
  return (
    <section
      className="shared-parlays"
      aria-label="Collaborative parlay workspace"
    >
      {selected ? (
        <Slip
          key={selected}
          id={selected}
          focusReview={selected===focusReviewId}
          initialContest={contestHint?.draftId === selected ? contestHint.parlayId : undefined}
          group={group}
          profile={profile}
          onParlays={onParlays}
          onBack={() => {
            setSelected(null);
            void refresh();
          }}
        />
      ) : (
        <>
          <header className="shared-heading">
            <div>
              <h2>Shared slips</h2>
              <p>
                Choose a parlay and make your picks together. Each owner approves the split and funds their own share of one ticket.
              </p>
            </div>
          </header>
          <form
            className="shared-new"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const name = String(new FormData(form).get("name") ?? "").trim();
              if (!name) return;
              setCreating(true);
              setError("");
              try {
                const { id } = await post<{ id: string }>("/drafts", {
                  groupId: group.id,
                  name,
                });
                if (proposal) setContestHint({draftId: id, parlayId: proposal.parlayId});
                setProposal(null);
                setSlipName("");
                setSelected(id);
                void refresh();
              } catch (e) {
                setError(errText(e));
              } finally {
                setCreating(false);
              }
            }}
          >
            <label className="field">
              <span>Slip name</span>
              <input
                name="name"
                value={slipName}
                onChange={e => setSlipName(e.target.value)}
                placeholder="Saturday with friends"
                minLength={2}
                maxLength={80}
                required
              />
            </label>
            <button
              type="submit"
              className="button primary"
              disabled={creating}
            >
              {creating ? "Creating…" : "Create shared slip"}
            </button>
          </form>
          {error && (
            <p className="shared-error" role="alert">
              {error}{" "}
              <button
                type="button"
                className="button small"
                onClick={() => void refresh()}
              >
                Retry
              </button>
            </p>
          )}
          {!list && !error && (
            <p className="muted" role="status">
              Loading shared slips…
            </p>
          )}
          {list?.length === 0 && (
            <div className="shared-empty">
              <h3>No slips yet</h3>
              <p>
                Create a slip or ask a friend in this group to add you to
                theirs.
              </p>
            </div>
          )}
          {!!list?.length && (
            <div className="shared-slip-list">
              {list.map((d) => (
                <button
                  className="shared-slip-row"
                  key={d.id}
                  onClick={() => setSelected(d.id)}
                >
                  <strong>{d.name}</strong>
                  <span>
                    Open slip <span aria-hidden>›</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Slip({
  id,
  focusReview,
  initialContest,
  group,
  profile,
  onParlays,
  onBack,
}: {
  id: string;
  focusReview: boolean;
  initialContest?: string;
  group: GroupDetail;
  profile: Profile;
  onParlays: (id?: string) => void;
  onBack: () => void;
}) {
  const path = `/drafts/${id}/shared-parlay`;
  const [workspace, setWorkspace] = useState<SharedParlayWorkspace | null>(
    null,
  );
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const didFocusReview = useRef(false);
  useEffect(()=>{
    if(!focusReview||didFocusReview.current||!workspace?.parlay||!reviewHeading.current)return;
    didFocusReview.current=true;
    reviewHeading.current.focus({preventScroll:true});
    reviewHeading.current.scrollIntoView({block:"start"});
  },[focusReview,workspace?.parlay]);
  const [contests, setContests] = useState<MarketParlaySummary[] | null>(null);
  const [contestError, setContestError] = useState("");
  const [links, setLinks] = useState<WalletLink[]>([]);
  const [walletError, setWalletError] = useState("");
  const [approvedWallet, setApprovedWallet] = useState<string | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const [contest, setContest] = useState<string | null>(initialContest ?? null);
  const [picker, setPicker] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Receipt | null>(null);
  const readSequence = useRef(0);
  const updates=useRef<BroadcastChannel|null>(null);
  const previous=useRef<SharedParlayWorkspace|null>(null);
  const [edits,setEdits]=useState<string[]>([]);
  useEffect(()=>{
    const before=previous.current;
    previous.current=workspace;
    if(!workspace || !before || before.draft.id!==workspace.draft.id){setEdits([]);return;}
    if(before.reviewNumber===workspace.reviewNumber && before.draft.revision===workspace.draft.revision)return;
    const changed:string[]=[];
    for(const owner of workspace.review?.owners??[]){
      const from=before.review?.owners.find(o=>o.userId===owner.userId)?.share;
      if(from && from!==owner.share)changed.push(nameOf(group,owner.userId)+" · "+amount(from)+" → "+amount(owner.share)+" test USDC");
    }
    for(const leg of workspace.parlay?.legs??[]){
      const pick=(w:SharedParlayWorkspace)=>w.draft.picks.find(p=>p.marketId===String(leg.index))?.outcomeId??"empty";
      if(pick(before)!==pick(workspace)) changed.push(leg.question+" · "+pick(before)+" → "+pick(workspace));
    }
    setEdits(changed);
  },[workspace,group]);
  const inAction = useRef(false);
  const now = useNow(1000);
  const receiptKey = `sledge-shared-receipt:${profile.id}:${id}`;
  const refreshWallets = useCallback(async () => {
    try {
      setLinks(await request<WalletLink[]>("/wallets"));
      setWalletError("");
    } catch (e) {
      setWalletError(errText(e));
    }
  }, []);
  const wallet = useSolanaWallet(links, refreshWallets);
  const recovery=useRecovery();
  const refresh = useCallback(async () => {
    const sequence = ++readSequence.current;
    try {
      const result = await request<SharedParlayWorkspace>(path,{signal:AbortSignal.timeout(12000)});
      if (sequence === readSequence.current) {
        setWorkspace(current=>{
          if(current?.draft.id===result.draft.id && (current.draft.revision>result.draft.revision || current.reviewNumber>result.reviewNumber && current.draft.revision===result.draft.revision))return current;
          return result;
        });
        setLoadError("");
      }
    } catch (e) {
      if (sequence !== readSequence.current) return;
      setLoadError(errText(e));
      if (
        e instanceof Error &&
        "code" in e &&
        ["NOT_FOUND", "FORBIDDEN", "AUTH_REQUIRED"].includes(String(e.code))
      )
        setWorkspace(null);
    }
  }, [path]);
  const refreshContests = useCallback(async () => {
    try {
      setContests(
        await request<MarketParlaySummary[]>(`/groups/${group.id}/parlays`),
      );
      setContestError("");
    } catch (e) {
      setContestError(errText(e));
    }
  }, [group.id]);
  useEffect(() => {
    void refresh();
    let reading=false;
    const check=async()=>{
      if(inAction.current||document.hidden||reading)return;
      reading=true;
      try{await refresh()}finally{reading=false}
    };
    const interval = window.setInterval(check, 12000);
    window.addEventListener("focus",check);
    document.addEventListener("visibilitychange",check);
    const channel=typeof BroadcastChannel==="undefined"?null:new BroadcastChannel("sledge-ticket");
    updates.current=channel;
    if(channel)channel.onmessage=check;
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus",check);
      document.removeEventListener("visibilitychange",check);
      channel?.close();updates.current=null;
      readSequence.current++;
    };
  }, [refresh]);
  useEffect(() => {
    if (workspace && !workspace.parlay) void refreshContests();
  }, [!!workspace, workspace?.parlay?.id, refreshContests]);
  useEffect(() => {
    void refreshWallets();
  }, [refreshWallets]);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(receiptKey);
      if (saved) setPending(JSON.parse(saved) as Receipt);
    } catch {
      /* The chain still tracks payment if storage is unavailable. */
    }
  }, [receiptKey]);
  const rememberReceipt = (receipt: Receipt | null) => {
    setPending(receipt);
    try {
      if (receipt) sessionStorage.setItem(receiptKey, JSON.stringify(receipt));
      else sessionStorage.removeItem(receiptKey);
    } catch {
      /* The chain still tracks payment if storage is unavailable. */
    }
  };
  const run = async (fn: () => Promise<unknown>, success?: string) => {
    if (inAction.current) return;
    inAction.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    readSequence.current++;
    try {
      await fn();
      updates.current?.postMessage("refresh");
      if (success) setNotice(success);
    } catch (e) {
      setError(operationNotice(e));
    } finally {
      inAction.current = false;
      setBusy(false);
      void refresh();
    }
  };
  const change = (action: SharedParlayAction, success?: string) =>
    void run(
      async () => setWorkspace(await operationsRequest<SharedParlayWorkspace>(path, action)),
      success,
    );
  const submitReceipt = async (receipt: Receipt) => {
    await post(`/parlays/${receipt.parlayId}/receipts`, {
      signature: receipt.signature,
      wallet: solanaAccountRef(receipt.wallet),
      kind: receipt.kind,
      entry: receipt.entry,
    });
    rememberReceipt(null);
  };
  const fund = (kind: Receipt["kind"], address: string) =>
    void run(async () => {
      if (!workspace?.parlay || !workspace.review) return;
      if (wallet.address !== address || !wallet.isLinked)
        throw new Error(
          "Connect the verified wallet you used to approve this slip.",
        );
      const parlayId = workspace.parlay.id;
      const prepared =
        kind === "ticket"
          ? await recovery.prepare<MarketParlayPrepared & PreparedMeta>(path + "/ticket", {
              reviewNumber: workspace.reviewNumber,
              wallet: solanaAccountRef(address),
            })
          : await recovery.prepare<MarketParlayPrepared & PreparedMeta>(
              `/parlays/${parlayId}/tickets/${workspace.ticket?.address}/fund`,
              { wallet: solanaAccountRef(address) },
            );
      if(await recovery.execute(prepared,parlayId))return;
      const entry = prepared.entry;
      if (!entry) throw new Error("The ticket address could not be verified.");
      const makeReceipt = (signature: string): Receipt => ({
        signature,
        entry,
        parlayId,
        kind,
        wallet: address,
      });
      const signature = await signAndSend(prepared.transaction, (signature) =>
        rememberReceipt(makeReceipt(signature)),
      );
      try {
        await submitReceipt(makeReceipt(signature));
      } catch {
        throw new Error(
          "Your payment was confirmed. Retry saving the receipt below.",
        );
      }
    }, "Share confirmed on Solana.");

  if (!workspace)
    return (
      <>
        <button className="button small ghost" onClick={onBack}>
          ‹ Shared slips
        </button>
        {loadError ? (
          <p className="shared-error" role="alert">
            {loadError}{" "}
            <button className="button small" onClick={() => void refresh()}>
              Retry
            </button>
          </p>
        ) : (
          <p className="muted" role="status">
            Opening shared slip…
          </p>
        )}
      </>
    );
  const {
    draft,
    parlay,
    review,
    reviewNumber,
    approvals,
    ticket,
    entryAddress,
    ticketConflict,
  } = workspace;
  const isOwner = profile.id === draft.ownerId;
  const members = [draft.ownerId, ...draft.collaboratorIds];
  const approvalCount =
    review?.owners.filter((o) => approvals[o.userId]).length ?? 0;
  const myApproval = approvals[profile.id];
  const myTerms = review?.owners.find((o) => o.userId === profile.id);
  const activeWallets = links.filter(
    (l) => l.namespace === "solana" && l.network === solanaCluster,
  );
  const myWallet =
    activeWallets.find((l) => l.address === approvedWallet)?.address ??
    activeWallets.find((l) => l.address === wallet.address)?.address ??
    activeWallets[0]?.address;
  const open = !!parlay?.canBuy && Date.parse(parlay.closeAt) > now;
  const progress=workspace.progress;
  const pendingOperation=progress?.next==="check" || (!!parlay && recovery.hasPending(parlay.id));
  const editable = open && !entryAddress && !pendingOperation && !!parlay?.legsVerified;
  const availableFriends = group.members.filter(
    (m) => !members.includes(m.userId),
  );
  const selections = draft.picks.filter(
    (p) =>
      p.sourceId === "sledge-parlay:" + parlay?.id &&
      p.criteriaVersion === parlay?.legsHash,
  );
  const currentChoices = (contests ?? []).filter(
    (p) => p.status === "open" && Date.parse(p.closeAt) > now,
  );
  const selectedTicketOwner = ticket?.owners.find(
    (o) => o.wallet === myApproval,
  );
  const shareHref = () => location.origin + `/app#parlay=${group.id}.${id}`;
  const status = ticket?.locked
    ? parlay?.status === "final"
      ? "Ticket settled"
      : "Ticket funded"
    : parlay && !open
      ? "Entries closed"
      : ticket
        ? "Collecting shares"
        : entryAddress
          ? "Waiting for first payment"
          : review
            ? "In review"
            : "Draft";
  return (
    <>
      <button className="button small ghost" onClick={onBack}>
        ‹ Shared slips
      </button>
      <div className="race-kicker">Build together · Ticket {id.slice(0,6)} · Version {draft.revision}</div>
      {edits.length>0 && <div className="shared-notice" role="status"><strong>Ticket changed</strong>{edits.map((change,i)=><p key={i}>{change}</p>)}Review this version before paying.</div>}
      <header className="shared-heading">
        <div>
          <h2>{draft.name}</h2>
          <p>
            {parlay
              ? `${parlay.title} · ${parlay.mode === "perfect" ? "Every leg must hit" : "Closest ticket wins"}`
              : "Choose a group parlay to start adding picks."}
          </p>
        </div>
        <div className="shared-heading-actions">
          <span className="shared-state" data-live={!!ticket?.locked}>
            {status}
          </span>
          <button
            className="button small"
            onClick={() =>
              void run(
                () => navigator.clipboard.writeText(shareHref()),
                "Slip link copied. Only co-owners can open it.",
              )
            }
          >
            Copy slip link
          </button>
        </div>
      </header>
      {loadError && (
        <p className="shared-error" role="alert">
          {loadError}{" "}
          <button className="button small" onClick={() => void refresh()}>
            Refresh
          </button>
        </p>
      )}
      {error && (
        <p className="shared-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="shared-notice" role="status">
          {notice}
        </p>
      )}
      {pending && (
        <div className="shared-notice">
          <span>
            A payment was sent. Wait for it to confirm, then save its receipt.
          </span>{" "}
          <button
            disabled={busy}
            className="button small"
            onClick={() =>
              void run(() => submitReceipt(pending), "Receipt saved.")
            }
          >
            Retry receipt
          </button>{" "}
          <a
            href={`https://explorer.solana.com/tx/${pending.signature}?cluster=${solanaCluster}`}
            target="_blank"
            rel="noreferrer"
          >
            View transaction
          </a>{" "}
          <button
            type="button"
            className="button small ghost"
            disabled={busy}
            onClick={() => rememberReceipt(null)}
          >
            Dismiss receipt reminder
          </button>
        </div>
      )}
      {!parlay ? (
        <div className="shared-panel">
          <h3>Choose a parlay</h3>
          {isOwner && draft.picks.length ? (
            <p className="muted">
              This slip already contains picks from the practice workspace.
              Start a new shared slip to enter an on-chain parlay.
            </p>
          ) : isOwner ? (
            <>
              <p className="muted">
                Choose an open parlay that supports co-owners. A group host can
                publish a custom set of questions in Parlays.
              </p>
              {contestError && (
                <p className="shared-error" role="alert">
                  {contestError}{" "}
                  <button
                    className="button small"
                    onClick={() => void refreshContests()}
                  >
                    Retry
                  </button>
                </p>
              )}
              {contests && currentChoices.length === 0 && (
                <p className="muted">
                  There are no open group parlays. Ask a host to publish one.
                </p>
              )}
              {!!currentChoices.length && (
                <div className="shared-inline">
                  <Select
                    ariaLabel="Open group parlay"
                    value={contest}
                    onChange={setContest}
                    options={currentChoices.map((p) => ({
                      value: p.id,
                      label: `${p.title} · ${p.legCount} legs`,
                    }))}
                  />
                  <button
                    disabled={!currentChoices.some(p=>p.id===contest) || busy}
                    className="button primary"
                    onClick={() =>
                      contest && change({ action: "choose", parlayId: contest })
                    }
                  >
                    Use parlay
                  </button>
                </div>
              )}
              <button
                type="button"
                className="button small"
                onClick={() => onParlays()}
              >
                Open group parlays
              </button>
            </>
          ) : (
            <p className="muted">The slip creator will choose the parlay.</p>
          )}
        </div>
      ) : (
        <>
          <ol className="shared-steps" aria-label="Slip progress">
            {[
              "Make picks",
              "Approve slip",
              "Fund shares",
              "Follow results",
            ].map((label, index) => (
              <li
                key={label}
                aria-current={
                  index ===
                  (ticket?.locked || !open
                    ? 3
                    : entryAddress
                      ? 2
                      : review
                        ? 1
                        : 0)
                    ? "step"
                    : undefined
                }
              >
                <span>{index + 1}</span>
                {label}
              </li>
            ))}
          </ol>
          <div className="shared-columns">
            <section className="shared-panel">
              <h3>
                Legs{" "}
                <small>
                  {selections.length}/{parlay.legs.length} picked
                </small>
              </h3>
              <div className="shared-meta">
                <span>{stateLabel[parlay.status]}</span>
                <span>Entries close {timestamp(parlay.closeAt)}</span>
              </div>
              {!parlay.legsVerified && (
                <p className="shared-error" role="alert">
                  The questions could not be verified on Solana. Funding is
                  disabled.
                </p>
              )}
              <progress className="club-progress" aria-label="Picks complete" max={parlay.legs.length || 1} value={selections.length}/>
              <ol className="shared-legs">
                {parlay.legs.map((leg) => {
                  const picked = selections.find(
                    (p) => p.marketId === String(leg.index),
                  );
                  const outcome =
                    ticket?.picks[leg.index] ??
                    review?.picks[leg.index] ??
                    picked?.outcomeId;
                  const mine = picked?.contributorId === profile.id;
                  const canClear =
                    !!picked &&
                    (mine ||
                      (isOwner && !members.includes(picked.contributorId)));
                  return (
                    <li key={leg.index}>
                      <div className="shared-leg-head">
                        <span>{leg.index + 1}</span>
                        <div>
                          <h4>{leg.question}</h4>
                          <details>
                            <summary>Resolution rule</summary>
                            <p>{leg.criteria}</p>
                          </details>
                        </div>
                      </div>
                      <div className="shared-leg-bottom">
                        {editable && (!picked || mine) ? (
                          <div
                            className="shared-buttons"
                            role="group"
                            aria-label={leg.question}
                          >
                            {(["yes", "no"] as const).map((side) => (
                              <button
                                key={side}
                                className="button small"
                                data-side={side}
                                aria-pressed={outcome === side}
                                disabled={busy}
                                onClick={() =>
                                  change({
                                    action: "pick",
                                    revision: draft.revision,
                                    index: leg.index,
                                    outcome: side,
                                  })
                                }
                              >
                                {side === "yes" ? "Yes" : "No"}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="shared-pick" data-side={outcome}>
                            {outcome ? outcome.toUpperCase() : "No pick"}
                          </span>
                        )}
                        {picked && (
                          <small>
                            {mine
                              ? "Your pick"
                              : nameOf(group, picked.contributorId)}
                          </small>
                        )}
                        {editable && canClear && (
                          <button
                            className="button small ghost"
                            aria-label={`Clear pick on ${leg.question}`}
                            disabled={busy}
                            onClick={() =>
                              change({
                                action: "pick",
                                revision: draft.revision,
                                index: leg.index,
                                outcome: null,
                              })
                            }
                          >
                            Clear
                          </button>
                        )}
                        {leg.stage !== "pending" &&
                          leg.result !== "pending" && (
                            <strong
                              className="shared-result"
                              data-result={
                                leg.stage === "final" &&
                                leg.result !== "void" &&
                                outcome
                                  ? outcome === leg.result
                                    ? "correct"
                                    : "missed"
                                  : undefined
                              }
                            >
                              {leg.stage === "final"
                                ? "Result"
                                : leg.stage === "proposed"
                                  ? "Proposed"
                                  : "Live"}{" "}
                              {leg.result.toUpperCase()}
                              {leg.stage === "final" &&
                              leg.result !== "void" &&
                              outcome
                                ? outcome === leg.result
                                  ? " · Correct"
                                  : " · Missed"
                                : ""}
                            </strong>
                          )}
                      </div>
                    </li>
                  );
                })}
              </ol>
              <button
                className="button small"
                onClick={() => onParlays(parlay.id)}
              >
                Open parlay and resolution details
              </button>
            </section>
            <div className="shared-side">
              <section className="shared-panel ownership">
                <div className="race-kicker">{ticket?.locked?(parlay.status==="final"?"Final result":"In play"):review?"Review & fund":"Pick together"}</div>
                {review && <>
                  <div className="lane-track" aria-hidden="true">{review.owners.map(o=><i key={o.userId} style={{flex:Number(o.share)}}/>)}</div>
                  {progress && <p className="small">{amount(progress.funded)} of {amount(parlay.entryFee)} test USDC funded</p>}
                  {myTerms && <p>Your share <b>{amount(myTerms.share)}</b> of {amount(parlay.entryFee)} · {parlay.mode==="perfect"?"All picks must hit":"Closest ticket wins"}</p>}
                  {!ticket?.locked && <p className="small muted">Approval reserves no funds. If someone misses the cutoff, only confirmed contributions are refunded.</p>}
                  <p className="small">Cutoff · {new Date(parlay.closeAt).toLocaleString()}</p>
                  {!pendingOperation && progress?.next==="wait" && open && !ticket?.locked &&
                    <p role="status">Waiting for {review.owners.filter(o=>!approvals[o.userId] || (ticket ? !ticket.owners.find(t=>t.wallet===approvals[o.userId])?.funded : o.userId===draft.ownerId)).map(o=>nameOf(group,o.userId)).join(", ")||"confirmation"}</p>}
                  {pendingOperation && <p role="status">Checking your payment. No further signature needed.</p>}
                </>}
                <h3>
                  Co-owners{" "}
                  <small>
                    {review?.owners.length ?? members.length}/{parlay.maxTeam}
                  </small>
                </h3>
                <div className="duet-owners" data-pair={(review?.owners.length ?? members.length) === 2}>
                  {(review?.owners.map((o) => o.userId) ?? members).map(
                    (userId) => {
                      const row = ticket?.owners.find(
                        (o) => o.wallet === approvals[userId],
                      );
                      const share = review?.owners.find(
                        (o) => o.userId === userId,
                      )?.share;
                      return (
                        <div className="shared-owner" key={userId} data-lane={review?.owners.findIndex(o=>o.userId===userId)}>
                          <div>
                            <strong>
                              {nameOf(group, userId)}
                              {userId === profile.id && " (you)"}
                            </strong>
                            {share && <b className="duet-amount">{amount(share)} <small>test USDC</small></b>}
                            <small>
                              {progress?.owners.find(o=>o.userId===userId)?.state==="checking"?"Checking payment":row?.funded
                                ? "Share funded"
                                : approvals[userId]
                                  ? "Approved"
                                  : review
                                    ? "Awaiting approval"
                                    : "Contributor"}
                            </small>
                            {row?.funded && row.payout!=null && (row.paid || row.payout==="0") && <div className="finish-receipt">Paid in {amount(row.share)} · Received {amount(row.payout)} · Net {BigInt(row.payout)>BigInt(row.share)?"+":BigInt(row.payout)<BigInt(row.share)?"−":""}{amount(BigInt(row.payout)>=BigInt(row.share)?BigInt(row.payout)-BigInt(row.share):BigInt(row.share)-BigInt(row.payout))}</div>}
                            {row?.payout != null && row.funded && (
                              <small>
                                {BigInt(row.payout) === 0n
                                  ? "No payout"
                                  : `${row.paid ? "Paid" : "Pending payment"} ${amount(row.payout)} test USDC`}
                              </small>
                            )}
                          </div>
                          {isOwner && editable && userId !== profile.id && (
                            <button
                              className="button small ghost"
                              disabled={busy}
                              aria-label={`Remove ${nameOf(group, userId)}`}
                              onClick={() =>
                                void run(
                                  () =>
                                    post(`/drafts/${id}/collaborators/remove`, {
                                      userId,
                                    }),
                                  "Co-owner removed.",
                                )
                              }
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      );
                    },
                  )}
                </div>
                {isOwner &&
                  editable &&
                  members.length < parlay.maxTeam &&
                  availableFriends.length > 0 && (
                    <div className="shared-inline">
                      <Select
                        ariaLabel="Choose a co-owner"
                        value={invite}
                        placeholder="Choose a group member"
                        onChange={setInvite}
                        options={availableFriends.map((m) => ({
                          value: m.userId,
                          label: m.displayName,
                        }))}
                      />
                      <button
                        className="button small"
                        disabled={!invite || busy}
                        onClick={() =>
                          void run(async () => {
                            await post(`/drafts/${id}/collaborators`, {
                              userId: invite,
                            });
                            setInvite(null);
                          }, "Friend added. Share the slip link with them.")
                        }
                      >
                        Add friend
                      </button>
                    </div>
                  )}
              </section>
              <section className="shared-panel">
                <h3 ref={reviewHeading} tabIndex={-1} className="shared-review-heading">
                  {entryAddress ? "Funding and settlement" : "Review and split"}
                </h3>
                <p className="muted">
                  {amount(parlay.entryFee)} test USDC per ticket. Each wallet
                  pays separately. Payouts follow the funded split.
                </p>
                {parlay && <PaymentRecovery compact resourceId={parlay.id}/>}
                {entryAddress && !ticket?.locked && <p className="shared-notice">{ticket ? "Funding started; picks and shares are locked. Each remaining co-owner must pay before close." : pendingOperation ? "The ticket is reserved. Picks and shares are locked while the first payment is being checked." : "The ticket is reserved. Picks and shares are locked to the approved review."}</p>}
                {ticketConflict && (
                  <p className="shared-error" role="alert">
                    The on-chain ticket differs from this slip. Funding through
                    this workspace is disabled.
                  </p>
                )}
                {review && !entryAddress && (
                  <div className="shared-approval">
                    <strong>
                      {approvalCount} of {review.owners.length} approved
                    </strong>
                    <small>Edits require everyone to approve again.</small>
                  </div>
                )}
                {isOwner && editable && (
                  <ShareEditor
                    storageKey={["sledge:split",profile.id,id,draft.revision,reviewNumber].join(":")}
                    key={[draft.revision,reviewNumber,...members].join(":")}
                    ids={members}
                    group={group}
                    fee={parlay.entryFee}
                    existing={review?.owners}
                    disabled={
                      busy ||
                      members.length < 2 ||
                      members.length > parlay.maxTeam ||
                      selections.length !== parlay.legs.length
                    }
                    onReview={(shares) =>
                      change(
                        {
                          action: "review",
                          revision: draft.revision,
                          reviewNumber,
                          shares,
                        },
                        "Sent to your co-owners for approval.",
                      )
                    }
                  />
                )}
                {!review && open && (
                  <p className="small muted">
                    Pick a side on every leg and add at least one friend to send
                    the slip for approval.
                  </p>
                )}
                {review && editable && myTerms && (
                  <>
                    {walletError && (
                      <p className="shared-error" role="alert">
                        {walletError}{" "}
                        <button
                          className="button small"
                          onClick={() => void refreshWallets()}
                        >
                          Retry
                        </button>
                      </p>
                    )}
                    {myApproval ? (
                      <div className="shared-inline">
                        <span title={myApproval}>
                          Approved with {short(myApproval)}
                        </span>
                        <button
                          className="button small"
                          disabled={busy}
                          onClick={() =>
                            change(
                              { action: "revoke", reviewNumber },
                              "Approval withdrawn.",
                            )
                          }
                        >
                          Withdraw approval
                        </button>
                      </div>
                    ) : (
                      <>
                        {activeWallets.length > 0 ? (
                          <label className="field">
                            <span>Wallet for your share</span>
                            <Select
                              ariaLabel="Wallet for approval"
                              value={myWallet}
                              onChange={setApprovedWallet}
                              options={activeWallets.map((w) => ({
                                value: w.address,
                                label: w.address,
                              }))}
                            />
                          </label>
                        ) : (
                          <p className="small muted">
                            Link a Solana wallet before approving.
                          </p>
                        )}
                        <button
                          className="button primary"
                          disabled={busy || !myWallet}
                          onClick={() =>
                            myWallet &&
                            change(
                              {
                                action: "approve",
                                reviewNumber,
                                wallet: solanaAccountRef(myWallet),
                              },
                              "Slip approved. No payment made.",
                            )
                          }
                        >
                          Approve {amount(myTerms.share)} test USDC share
                        </button>
                      </>
                    )}
                  </>
                )}
                {review &&
                  !ticketConflict &&
                  open &&
                  myApproval &&
                  myTerms &&
                  (workspace.canLaunch ||
                    (!!ticket?.canFund &&
                      !!selectedTicketOwner &&
                      !selectedTicketOwner.funded)) && (
                    <>
                      <p className="small muted">
                        <b>Pay with {short(myApproval)}. </b>
                        {workspace.canLaunch
                          ? "The creator pays first. Friends can then pay from this slip."
                          : "Pay before entries close. The ticket enters once every share is funded."}
                      </p>
                      <button
                        className="button primary"
                        disabled={
                          busy ||
                          wallet.address !== myApproval ||
                          !wallet.isLinked ||
                          !!pending || pendingOperation
                        }
                        onClick={() =>
                          fund(
                            workspace.canLaunch ? "ticket" : "fund",
                            myApproval,
                          )
                        }
                      >
                        {busy
                          ? "Waiting for wallet…"
                          : `Pay my share · ${amount(myTerms.share)} test USDC`}
                      </button>
                      {wallet.address && wallet.address !== myApproval && (
                        <p className="small muted">
                          Switch to {short(myApproval)} in your wallet, then
                          reconnect.
                        </p>
                      )}
                    </>
                  )}
                {review &&
                  myTerms &&
                  open &&
                  (!myApproval || workspace.canLaunch || ticket?.canFund) &&
                  (!wallet.address ||
                    !wallet.isLinked ||
                    (!!myApproval && wallet.address !== myApproval)) && (
                    <div className="shared-inline">
                      <button
                        className="button small"
                        disabled={busy}
                        onClick={() =>
                          startConnect(wallet, () => setPicker(true))
                        }
                      >
                        {wallet.address ? "Reconnect wallet" : "Connect wallet"}
                      </button>
                      {wallet.address && !wallet.isLinked && (
                        <button
                          className="button small"
                          disabled={busy}
                          onClick={() =>
                            void run(() => wallet.link(), "Wallet linked.")
                          }
                        >
                          Verify wallet
                        </button>
                      )}
                    </div>
                  )}
                {review &&
                  !entryAddress &&
                  isOwner &&
                  review.owners.length > 0 &&
                  approvalCount === review.owners.length &&
                  !workspace.canLaunch &&
                  open && (
                    <p className="small muted">
                      Refresh the slip to check whether it is ready to fund.
                    </p>
                  )}
                {review &&
                  !ticket &&
                  !workspace.canLaunch &&
                  open &&
                  !isOwner &&
                  approvalCount === review.owners.length && (
                    <p className="small muted">
                      Waiting for {nameOf(group, draft.ownerId)} to pay first.
                    </p>
                  )}
                {ticket && !ticket.locked && !open && (
                  <p className="small muted">
                    The ticket did not fill before close. Funded shares follow
                    the parlay’s refund process.
                  </p>
                )}
                {ticket?.locked && (
                  <p className="shared-locked">
                    {parlay.status === "final"
                      ? "Results are final. See each co-owner’s payment above."
                      : "Every share is funded. Follow the latest results here."}
                  </p>
                )}
                {ticket && parlay.status==="final" && <PersonalSettlements kind="parlay" resourceId={parlay.id} ticket={ticket.address} recipients={ticket.owners.filter(owner=>owner.mine).map(owner=>owner.wallet)}/>}
                {ticket && (
                  <a
                    className="button small"
                    href={parlay.explorerUrl.replace(
                      parlay.address,
                      ticket.address,
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View ticket on Solana
                  </a>
                )}
              </section>
            </div>
          </div>
        </>
      )}
      {picker && (
        <WalletPicker
          signers={wallet.signers}
          busy={busy}
          error={error}
          onClose={() => setPicker(false)}
          onPick={(signer) =>
            void run(async () => {
              await wallet.connect(signer);
              setPicker(false);
            })
          }
        />
      )}
    </>
  );
}

function ShareEditor({
  storageKey,
  ids,
  group,
  fee,
  existing,
  disabled,
  onReview,
}: {
  ids: string[];
  storageKey:string;
  group: GroupDetail;
  fee: string;
  existing?: { userId: string; share: string }[];
  disabled: boolean;
  onReview: (shares: { userId: string; share: string }[]) => void;
}) {
  const [amounts, setAmounts] = useState<Record<string,string>>(() =>{
    try {
      const saved=JSON.parse(sessionStorage.getItem(storageKey)||"null");
      if(saved && Object.keys(saved).length===ids.length && ids.every(id=>typeof saved[id]==="string"))return saved;
    }catch{/* Storage is optional. */}
    return Object.fromEntries(
      ids.map((id, i) => {
        const price = BigInt(fee),
          count = BigInt(ids.length);
        const fallback = price / count + (BigInt(i) < price % count ? 1n : 0n);
        return [
          id,
          amount(
            existing?.find((o) => o.userId === id)?.share ?? fallback,
          ).replaceAll(",", ""),
        ];
      }),
    );
  });
  const shares = ids.map((userId) => {
    try {
      return { userId, share: parseMoney(amounts[userId] ?? "").toString() };
    } catch {
      return { userId, share: "0" };
    }
  });
  const total = shares.reduce((sum, o) => sum + BigInt(o.share), 0n);
  const valid =
    total === BigInt(fee) && shares.every((o) => BigInt(o.share) > 0n);
  if (ids.length < 2) return null;
  return (
    <form
      className="shared-shares"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !disabled) onReview(shares);
      }}
    >
      {ids.length===2 && <label className="split-input">
        <span>Adjust the split</span>
        <input type="range" min="1" max="99" disabled={disabled} value={Math.round(Number(shares[0]?.share||0)*100/Number(fee))}
          onChange={e=>{
            const first=BigInt(fee)*BigInt(e.target.value)/100n;
            const next={[ids[0]!]:amount(first).replaceAll(",",""),[ids[1]!]:amount(BigInt(fee)-first).replaceAll(",","")};
            setAmounts(next);
            try{sessionStorage.setItem(storageKey,JSON.stringify(next))}catch{/* optional */}
          }}/>
      </label>}
      {ids.map((id) => (
        <label key={id}>
          <span>{nameOf(group, id)}’s share</span>
          <input
            inputMode="decimal"
            value={amounts[id] ?? ""}
            disabled={disabled}
            onChange={(e) =>
              {
                const next={...amounts,[id]:e.target.value};
                const other=ids.find(other=>other!==id);
                if(ids.length===2 && other){
                  try{
                    const rest=BigInt(fee)-parseMoney(e.target.value);
                    next[other]=rest>0n?amount(rest).replaceAll(",",""):"0";
                  }catch{next[other]=""}
                }
                setAmounts(next);
                try{sessionStorage.setItem(storageKey,JSON.stringify(next))}catch{/* optional */}
              }
            }
            required
          />
        </label>
      ))}
      <small className="muted">
        {amount(total)} of {amount(fee)} test USDC assigned
      </small>
      <button type="submit" className="button" disabled={!valid || disabled}>
        {existing ? "Send updated split for approval" : "Send for approval"}
      </button>
    </form>
  );
}
