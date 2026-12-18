"use client";

import {isOpen} from "../lib/open-pool";
import { useCallback, useEffect, useState } from "react";
import {
  request,
  type GroupDetail,
  type MarketPoolSummary,
  type WalletLink,
} from "@vertigo/consumer-contracts";
import type { ParlayWorkshop } from "../lib/matchday-competitions";
import { CreateParlaySheet } from "./sledge-parlays";
import { Select } from "./select";
import {
  SledgeSheet,
  WalletPicker,
  errText,
  post,
  startConnect,
  useNow,
  useSolanaWallet,
} from "./sledge";
import { usePublishedMarketLink } from "./published-market-link";
import "../app/matchday.css";

type Published = { workshopId: string; parlayId: string; poolIds: string[] };
type Selection = {
  workshopId: string;
  title: string;
  legs: ParlayWorkshop["suggestions"];
};

export function ParlayWorkshops({
  group,
  viewer,
  onParlay,
  onSlips,
}: {
  group: GroupDetail;
  viewer: string;
  onParlay: (id: string) => void;
  onSlips: (id: string, title: string) => void;
}) {
  const [rows, setRows] = useState<ParlayWorkshop[] | null>(null);
  const [pools, setPools] = useState<MarketPoolSummary[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [poolId, setPoolId] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [newProposal, setNewProposal] = useState(false);
  const [title, setTitle] = useState("");
  const [builder, setBuilder] = useState<Selection | null>(null);
  const [walletPicker, setWalletPicker] = useState(false);
  const [wallets, setWallets] = useState<WalletLink[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const now = useNow(5000),
    host = group.role === "owner" || group.role === "host";
  const root = "/groups/" + group.id;
  const path = root + "/parlay-workshops";
  const refreshWallets = async () =>
    setWallets(await request<WalletLink[]>("/wallets"));
  const wallet = useSolanaWallet(wallets, refreshWallets);
  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const [proposals, markets] = await Promise.all([
          request<ParlayWorkshop[]>(path, { signal }),
          request<MarketPoolSummary[]>(root + "/pools", { signal }),
        ]);
        if (signal?.aborted) return;
        setRows(proposals);
        setPools(markets);
        setActive((id) =>
          proposals.some((p) => p.id === id) ? id : (proposals[0]?.id ?? null),
        );
        setError("");
      } catch (e) {
        if (!signal?.aborted) setError(errText(e));
      }
    },
    [path, root],
  );
  useEffect(() => {
    const ctrl = new AbortController();
    void load(ctrl.signal);
    const timer = window.setInterval(() => {
      if (!document.hidden) void load(ctrl.signal);
    }, 30000);
    return () => {
      ctrl.abort();
      window.clearInterval(timer);
    };
  }, [load]);
  const activeRow = rows?.find((row) => row.id === active);
  const openPools = pools.filter(
    (p) => isOpen(p,now),
  );
  const available = openPools.filter(
    (p) => !activeRow?.suggestions.some((s) => s.poolId === p.id),
  );
  const selected =
    activeRow?.suggestions.filter(
      (s) =>
        chosen.includes(s.poolId) && openPools.some((p) => p.id === s.poolId),
    ) ?? [];
  const link = usePublishedMarketLink<Published>(
    "sledge-workshop:" + viewer + ":" + group.id,
    async ({ workshopId, ...body }) => {
      await request(path + "/" + workshopId + "/publish", {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setChosen([]);
      await load();
    },
  );
  const mutate = async (fn: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const suggest = (id: string, remove = false) =>
    void mutate(async () => {
      await request(path + "/" + active + "/pools", {
        method: "PATCH",
        body: JSON.stringify({ poolId: id, remove }),
      });
      setPoolId(null);
      await load();
    });
  return (
    <section className="md-hub" aria-label="Parlay proposals">
      <header className="md-directory-hero">
        <div>
          <h2>Parlay proposals</h2>
          <p>
            Suggest pools from your group. A host can select the legs and
            publish a parlay for everyone to use.
          </p>
        </div>
        <button
          className="button primary"
          onClick={() => {
            setTitle("");
            setError("");
            setNewProposal(true);
          }}
        >
          New proposal
        </button>
      </header>
      {error && !newProposal && (
        <div className="feed-feedback" role="alert">
          {error}
          <button className="button small" onClick={() => void load()}>
            Refresh
          </button>
        </div>
      )}
      {link.pending && host && (
        <div className="feed-feedback" role="status">
          <span>{link.error || "Linking the published parlay…"}</span>
          <button
            className="button small"
            disabled={link.busy}
            onClick={() => link.pending && void link.finish(link.pending)}
          >
            Retry linking parlay
          </button>
        </div>
      )}
      {!rows && !error && (
        <p className="small muted" role="status">
          Loading proposals…
        </p>
      )}
      {rows?.length === 0 && (
        <div className="md-empty">
          <b>No proposals yet</b>
          <p>
            Start a proposal so friends can add the pools they want to combine.
          </p>
        </div>
      )}
      {!!rows?.length && (
        <nav className="md-tabs" aria-label="Choose a proposal">
          {rows.map((row) => (
            <button
              className="button ghost"
              aria-pressed={active === row.id}
              key={row.id}
              onClick={() => {
                setActive(row.id);
                setPoolId(null);
                setChosen([]);
              }}
            >
              {row.title}
            </button>
          ))}
        </nav>
      )}
      {activeRow && (
        <div className="md-section">
          <div className="md-section-head">
            <h3>{activeRow.title}</h3>
            {activeRow.publishedId && (
              <div className="actions">
                <button
                  className="button"
                  onClick={() => onParlay(activeRow.publishedId!)}
                >
                  Open published parlay
                </button>
                <button
                  className="button primary"
                  onClick={() => onSlips(activeRow.publishedId!, activeRow.title)}
                >
                  Start a shared slip
                </button>
              </div>
            )}
          </div>
          {!activeRow.publishedId && (
            <div className="md-reminder-control">
              <Select
                ariaLabel="Pool to suggest"
                placeholder="Choose an open group pool"
                value={poolId}
                onChange={setPoolId}
                options={available.map((p) => ({
                  value: p.id,
                  label: p.question,
                }))}
                disabled={busy || !available.length}
              />
              <button
                className="button"
                disabled={
                  busy || !poolId || !available.some((p) => p.id === poolId)
                }
                onClick={() => poolId && suggest(poolId)}
              >
                Suggest pool
              </button>
            </div>
          )}
          {!activeRow.suggestions.length && (
            <p className="small muted">
              {available.length
                ? "No pools suggested yet."
                : "No open pools are available to suggest."}
            </p>
          )}
          {activeRow.suggestions
            .filter((s) => !activeRow.publishedId || s.legIndex !== null)
            .map((s) => {
              const eligible = openPools.some((pool) => pool.id === s.poolId);
              return (
                <div className="md-flow-row" key={s.poolId}>
                  <label className="md-option-row">
                    {host && !activeRow.publishedId && (
                      <input
                        type="checkbox"
                        disabled={
                          !eligible ||
                          (!chosen.includes(s.poolId) && selected.length >= 10)
                        }
                        checked={eligible && chosen.includes(s.poolId)}
                        onChange={(e) =>
                          setChosen((ids) =>
                            e.target.checked
                              ? [...ids, s.poolId]
                              : ids.filter((id) => id !== s.poolId),
                          )
                        }
                      />
                    )}
                    <span>
                      <b>
                        {activeRow.publishedId && s.legIndex !== null
                          ? "Leg " + (s.legIndex + 1) + " · "
                          : ""}
                        {s.question}
                      </b>
                      <small>{s.criteria}</small>
                      <small>
                        Suggested by{" "}
                        {s.proposedBy === viewer ? "you" : s.proposer}
                        {!eligible && !activeRow.publishedId ? " · Closed" : ""}
                      </small>
                    </span>
                  </label>
                  {s.proposedBy === viewer && !activeRow.publishedId && (
                    <button
                      className="button small ghost"
                      disabled={busy}
                      onClick={() => suggest(s.poolId, true)}
                    >
                      Withdraw
                    </button>
                  )}
                </div>
              );
            })}
          {host && !activeRow.publishedId && (
            <div className="actions">
              <p className="small muted">
                {selected.length} selected. Pick 2–10 open pools.
              </p>
              <button
                className="button primary"
                disabled={busy || !!link.pending || selected.length < 2}
                onClick={() =>
                  void mutate(async () => {
                    await refreshWallets();
                    setBuilder({
                      workshopId: activeRow.id,
                      title: activeRow.title,
                      legs: selected,
                    });
                  })
                }
              >
                Create parlay from selected pools
              </button>
            </div>
          )}
        </div>
      )}
      {newProposal && (
        <SledgeSheet
          title="New parlay proposal"
          error={error}
          busy={busy}
          onClose={() => setNewProposal(false)}
        >
          <form
            className="md-editor"
            onSubmit={(e) => {
              e.preventDefault();
              void mutate(async () => {
                const result = await post<{ id: string }>(path, { title });
                await load();
                setActive(result.id);
                setChosen([]);
                setNewProposal(false);
              });
            }}
          >
            <label className="field">
              <span>Proposal name</span>
              <input
                required
                minLength={3}
                maxLength={64}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <button
              className="button primary"
              disabled={busy || title.trim().length < 3}
            >
              Start proposal
            </button>
          </form>
        </SledgeSheet>
      )}
      {host && builder && (
        <CreateParlaySheet
          group={group}
          draftTitle={builder.title}
          selectedLegs={builder.legs.map((s) => ({
            question: s.question,
            criteria: s.criteria,
            copiedFrom: { id: s.poolId, closeAt: s.closeAt },
          }))}
          wallet={wallet}
          onConnect={() => startConnect(wallet, () => setWalletPicker(true))}
          onClose={() => setBuilder(null)}
          onCreated={async (parlayId) => {
            const { workshopId, legs } = builder;
            setBuilder(null);
            await link.finish({
              workshopId,
              parlayId,
              poolIds: legs.map((leg) => leg.poolId),
            });
          }}
        />
      )}
      {walletPicker && (
        <WalletPicker
          signers={wallet.signers}
          onClose={() => setWalletPicker(false)}
          onPick={(signer) =>
            void wallet
              .connect(signer)
              .then(() => setWalletPicker(false))
              .catch((e) => {
                setWalletPicker(false);
                setError(errText(e));
              })
          }
        />
      )}
    </section>
  );
}
