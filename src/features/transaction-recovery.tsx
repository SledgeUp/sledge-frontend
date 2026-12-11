"use client";

import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  chainTxNextAction,
  ConsumerError,
  type ChainTransaction,
  type ChainAction,
  type PreparedTransactionMeta,
} from "@vertigo/consumer-contracts";
import {
  operationsRequest,
  OperationsError,
  minorAmount,
  operationsDate,
} from "../lib/operations-api";
import { signAndBroadcast, solanaAddress, solanaCluster } from "../lib/solana-wallet";
import "../app/operations.css";

export type PreparedMeta = {
  transaction: string;
} & Partial<PreparedTransactionMeta>;
type Locator = {
  operationId: string;
  signature: string | null;
  resourceId: string;
  action: ChainAction;
  expiresAt: string;
};
type Tracked = Locator & { row?: ChainTransaction };
const actionLabels: Record<ChainAction, string> = {
  "pool.create": "Create pool",
  "pool.stake": "Pool stake",
  "pool.propose": "Propose pool result",
  "pool.object": "Object to result",
  "parlay.create": "Create parlay",
  "parlay.ticket": "Enter ticket",
  "parlay.fund": "Co-owner share",
  "parlay.propose": "Propose parlay results",
  "parlay.object": "Object to parlay results",
};
const statusLabels: Record<ChainTransaction["status"], string> = {
  prepared: "Waiting for wallet",
  submitted: "Submitted",
  confirmed: "Confirmed · recording",
  recorded: "Recorded",
  failed: "Failed",
  expired: "Expired",
  mismatch: "Under review",
};
const actionOf = (entry: Tracked) =>
  entry.row ? chainTxNextAction(entry.row.status) : "wait";
const blocked = (entry: Tracked) =>
  actionOf(entry) === "wait" || actionOf(entry) === "contact_support";
const isTransaction = (row: unknown): row is ChainTransaction =>
  !!row &&
  typeof row === "object" &&
  "operationId" in row &&
  typeof row.operationId === "string" &&
  "signature" in row &&
  (row.signature === null || typeof row.signature === "string") &&
  "status" in row &&
  typeof row.status === "string" &&
  Object.hasOwn(statusLabels, row.status) &&
  "resourceId" in row &&
  typeof row.resourceId === "string" &&
  "action" in row &&
  typeof row.action === "string" &&
  Object.hasOwn(actionLabels, row.action) &&
  "reference" in row &&
  !!row.reference &&
  typeof row.reference === "object" &&
  "collateral" in row.reference &&
  !!row.reference.collateral;
const locatorOf = (row: ChainTransaction): Locator => ({
  operationId: row.operationId,
  signature: row.signature,
  resourceId: row.resourceId,
  action: row.action,
  expiresAt: row.expiresAt,
});

export class PendingOperation extends Error {
  constructor() {
    super("Your transaction is being checked. Follow its status below.");
  }
}
export function operationNotice(error: unknown) {
  if (error instanceof PendingOperation) return "";
  if (error instanceof OperationsError || error instanceof ConsumerError) {
    switch (error.reason) {
      case "REVIEW_CHANGED": return "The slip has changed. Review the latest picks and shares before approving again.";
      case "APPROVAL_MISSING": return "Everyone must approve the current slip before funding can start.";
      case "WALLET_MISMATCH": return "Connect the verified wallet you used to approve this slip.";
      case "ALREADY_FUNDED": return "Your share is already funded. Check your ticket and payment status.";
      case "MARKET_CLOSED": return "Entries are closed. You can still follow results and settlement.";
      case "TX_NOT_CONFIRMED": return "This transaction is not confirmed yet. Check its existing receipt; do not submit a new payment.";
      case "TX_EFFECT_MISMATCH": return "This transaction does not match the receipt. Contact support with its transaction link before making another payment.";
      case "ENTRIES_PAUSED": return "New entries and co-owner payments are paused. Pending payments and settlement continue. Funded shares are refunded if a ticket cannot fill before close.";
    }
  }
  return error instanceof Error ? error.message : "Unable to complete the action.";
}

type Recovery = {
  entries: Tracked[];
  available: boolean | null;
  error: string;
  check: (operationId: string) => Promise<void>;
  reopen: (entry: Tracked) => Promise<void>;
  refresh: () => Promise<void>;
  hasPending: (resourceId?: string, action?: ChainAction) => boolean;
  prepare: <T>(path: string, body: unknown) => Promise<T>;
  execute: (prepared: PreparedMeta, resourceId: string) => Promise<boolean>;
};
const RecoveryContext = createContext<Recovery | null>(null);

export function TransactionRecoveryProvider({
  accountId,
  children,
}: {
  accountId: string | null;
  children: ReactNode;
}) {
  const [entries, setEntries] = useState<Tracked[]>([]);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const data = useRef(new Map<string, Tracked>());
  const checking = useRef(new Set<string>());
  const busy = useRef(false);
  const routeUnavailable = useRef(false);
  const alive = useRef(true);
  const storageKey = accountId ? "sledge-operations:" + accountId : null;

  const publish = useCallback(() => {
    if (!alive.current) return;
    const items = Array.from(data.current.values()).reverse();
    setEntries(items);
    if (storageKey) {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify(
            items.filter(blocked).map(({ row: _, ...locator }) => locator),
          ),
        );
      } catch {
        /* Server recovery still works when storage is unavailable. */
      }
    }
  }, [storageKey]);

  const remember = useCallback(
    (locator: Locator, row?: ChainTransaction) => {
      if (!alive.current) return;
      const prior = data.current.get(locator.operationId);
      if (
        prior?.row &&
        row &&
        !blocked(prior) &&
        actionOf({ ...locator, row }) === "wait"
      )
        return;
      data.current.set(locator.operationId, {
        ...locator,
        row: row ?? prior?.row,
      });
      publish();
    },
    [publish],
  );

  const sync = useCallback(
    async (operationId: string, immediate = true) => {
      if (checking.current.has(operationId))
        return data.current.get(operationId)?.row;
      checking.current.add(operationId);
      try {
        const row = await operationsRequest<ChainTransaction>(
          `/transactions/${encodeURIComponent(operationId)}${immediate ? "/sync" : ""}`,
          immediate ? {} : undefined,
        );
        if (!isTransaction(row) || row.operationId !== operationId)
          throw new Error("Transaction status is unavailable.");
        remember(locatorOf(row), row);
        setError("");
        return row;
      } catch (e) {
        if (alive.current)
          setError(
            "Confirmation is temporarily unavailable. We'll keep checking your transaction.",
          );
        return undefined;
      } finally {
        checking.current.delete(operationId);
      }
    },
    [remember],
  );

  const refresh = useCallback(async () => {
    if (!accountId || busy.current) return;
    busy.current = true;
    try {
      const open = await operationsRequest<ChainTransaction[]>(
        "/transactions?open=1",
      );
      if (!Array.isArray(open) || !open.every(isTransaction))
        throw new Error("Transaction status is unavailable.");
      if (!alive.current) return;
      routeUnavailable.current = false;
      setAvailable(true);
      for (const row of open) remember(locatorOf(row), row);
      setError("");
    } catch (e) {
      if (!alive.current) return;
      if (e instanceof OperationsError && e.status === 404) {
        routeUnavailable.current = true;
        setAvailable(false);
        setError("");
      } else
        setError(
          "Payment status is temporarily unavailable. We'll check again.",
        );
    } finally {
      busy.current = false;
    }
    if (!alive.current) return;
    // Keep known transactions until the server reports a final status, even if they drop out of the open list.
    const due = Array.from(data.current.values()).filter(
      (item) =>
        actionOf(item) === "wait" &&
        (!item.row?.checkAfter ||
          Date.parse(item.row.checkAfter) <= Date.now()),
    );
    for (const item of due) {
      if (!alive.current) break;
      await sync(item.operationId, false);
    }
  }, [accountId, remember, sync]);

  useEffect(() => {
    alive.current = true;
    if (storageKey) {
      try {
        const saved = JSON.parse(
          localStorage.getItem(storageKey) ?? "[]",
        ) as Locator[];
        if (Array.isArray(saved))
          for (const locator of saved) {
            if (
              typeof locator.operationId === "string" &&
              typeof locator.resourceId === "string" &&
              Object.hasOwn(actionLabels, locator.action)
            )
              data.current.set(locator.operationId, locator);
          }
      } catch {
        /* Malformed local cache can be recovered by the server. */
      }
      publish();
      void refresh();
    }
    const timer = window.setInterval(() => {
      if (
        !document.hidden &&
        (!routeUnavailable.current ||
          Array.from(data.current.values()).some(blocked))
      )
        void refresh();
    }, 8000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      alive.current = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [storageKey, publish, refresh]);

  const hasPending = (resourceId?: string, action?: ChainAction) =>
    Array.from(data.current.values()).some(
      (item) =>
        blocked(item) &&
        (!resourceId || item.resourceId === resourceId) &&
        (!action || item.action === action),
    );

  const prepare = async <T,>(path: string, body: unknown): Promise<T> => {
    try {
      return await operationsRequest<T>(path, body);
    } catch (e) {
      if (e instanceof OperationsError && e.reason === "PREVIOUS_PENDING") {
        const row = e.body.details?.pending;
        if (isTransaction(row)) remember(locatorOf(row), row);
        await refresh();
        if (!isTransaction(row))
          throw new Error("A previous transaction is being checked. Wait for confirmation before submitting another.");
        throw new PendingOperation();
      }
      throw e;
    }
  };

  const execute = async (prepared: PreparedMeta, resourceId: string) => {
    // Old backend responses have none of the metadata, so retain the existing verified-receipt flow.
    if (!prepared.operationId && !prepared.signature && !prepared.action && !prepared.expiresAt)
      return false;
    if (!prepared.operationId || !prepared.signature || !prepared.action || !prepared.expiresAt)
      throw new Error(
        "The prepared transaction is incomplete. Contact support.",
      );
    const locator = {
      operationId: prepared.operationId,
      signature: prepared.signature,
      action: prepared.action,
      expiresAt: prepared.expiresAt,
      resourceId,
    };
    remember(locator);
    routeUnavailable.current = false;
    setAvailable(true);
    try {
      const sent = await signAndBroadcast(prepared.transaction);
      if (sent !== locator.signature)
        throw new Error(
          "The wallet returned an unexpected transaction signature.",
        );
    } catch {
      // A wallet or RPC error doesn't prove the transaction failed to land.
    }
    const row = await sync(locator.operationId);
    if (!row || chainTxNextAction(row.status) === "wait")
      throw new PendingOperation();
    if (row.status !== "recorded") throw new Error(row.message);
    return true;
  };

  const reopening = useRef(new Set<string>());
  const reopen = async (entry: Tracked) => {
    if (reopening.current.has(entry.operationId)) return;
    reopening.current.add(entry.operationId);
    try {
      const row = await sync(entry.operationId);
      if (!row || row.status !== "prepared" || !row.transaction || !row.signature) return;
      if (row.reference.chain !== "solana" || row.reference.network !== solanaCluster || solanaAddress() !== row.wallet)
        throw new Error("Connect the original Solana wallet on the correct network, then reopen the payment.");
      try { await signAndBroadcast(row.transaction); } catch { /* The chain decides if it landed. */ }
      await sync(row.operationId);
    } finally { reopening.current.delete(entry.operationId); }
  };

  return (
    <RecoveryContext.Provider
      value={{
        entries,
        available,
        error,
        check: async (operationId) => {
          await sync(operationId);
        },
        reopen,
        refresh,
        hasPending,
        prepare,
        execute,
      }}
    >
      {children}
    </RecoveryContext.Provider>
  );
}

export function useRecovery() {
  const context = useContext(RecoveryContext);
  if (!context)
    throw new Error("Transaction recovery requires an app session.");
  return context;
}

export function TransactionCard({ entry }: { entry: Tracked }) {
  const { check, reopen } = useRecovery();
  const [resumeError, setResumeError] = useState("");
  const [checking, setChecking] = useState(false);
  const row = entry.row;
  const next = actionOf(entry);
  return (
    <article
      className="ops-transaction"
      data-status={row?.status ?? "prepared"}
    >
      <div className="ops-row">
        <div>
          <strong>{actionLabels[entry.action] ?? "Transaction"}</strong>
          {row?.amount != null && (
            <span className="ops-muted">
              {minorAmount(row.amount, row.reference.collateral)}
            </span>
          )}
        </div>
        <span
          className="ops-status"
          data-tone={
            next === "wait"
              ? "waiting"
              : row?.status === "recorded"
                ? "good"
                : "attention"
          }
        >
          {row ? statusLabels[row.status] : "Checking payment"}
        </span>
      </div>
      <p role="status">
        {row?.message ??
          "We're checking your prepared transaction. Wait before starting another payment."}
      </p>
      <div className="ops-row">
        <small className="ops-muted">
          {row ? operationsDate(row.preparedAt) : ""}
        </small>
        <div className="ops-actions">
          {row?.explorerUrl && (
            <a
              className="button small ghost"
              href={row.explorerUrl}
              target="_blank"
              rel="noreferrer"
            >
              View transaction ↗
            </a>
          )}
          {row?.status === "prepared" && row.transaction && row.reference.chain === "solana" && (
            <button className="button small primary" disabled={checking} onClick={async () => {
              setChecking(true); setResumeError("");
              try { await reopen(entry); } catch (e) { setResumeError(operationNotice(e)); } finally { setChecking(false); }
            }}>Reopen wallet</button>
          )}
          {(next === "wait" || next === "contact_support") && (
            <button
              className="button small"
              disabled={checking}
              onClick={async () => {
                setChecking(true);
                try {
                  await check(entry.operationId);
                } finally {
                  setChecking(false);
                }
              }}
            >
              {checking ? "Checking…" : "Check status"}
            </button>
          )}
        </div>
      </div>
      {resumeError && <p role="alert" className="ops-error">{resumeError}</p>}
      {next === "prepare_again" && (
        <small>Start a new action when you're ready.</small>
      )}
      {next === "contact_support" && (
        <small>
          Contact support in Account. Keep this transaction reference.
        </small>
      )}
    </article>
  );
}

export function PaymentRecovery({
  resourceId,
  action,
  compact = false,
  pendingOnly = false,
}: {
  resourceId?: string;
  action?: ChainAction;
  compact?: boolean;
  pendingOnly?: boolean;
}) {
  const { entries, error, available, refresh } = useRecovery();
  const items = entries.filter(
    (item) =>
      (!resourceId || item.resourceId === resourceId) &&
      (!action || item.action === action) &&
      (!pendingOnly || blocked(item)),
  );
  if (compact && !items.length) return null;
  if (!items.length && available !== true && !error) return null;
  return (
    <section
      className={
        compact ? "ops-payment ops-payment-compact" : "ops-panel ops-payment"
      }
      aria-label="Transaction status"
    >
      <div className="ops-row">
        <h3>{compact ? "Payment status" : "Transactions"}</h3>
        {!compact && (
          <button className="button small" onClick={() => void refresh()}>
            Refresh
          </button>
        )}
      </div>
      {error && (
        <p className="ops-muted" role="status">
          {error}
        </p>
      )}
      {items.length ? (
        items.map((entry) => (
          <TransactionCard key={entry.operationId} entry={entry} />
        ))
      ) : (
        <p className="ops-muted">No payments awaiting confirmation.</p>
      )}
    </section>
  );
}
