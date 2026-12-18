"use client";

import { useEffect, useState } from "react";
import {
  ConsumerError,
  request,
  type GroupDetail,
  type MarketParlay,
  type MarketPool,
  type WalletLink,
} from "@vertigo/consumer-contracts";
import type { Matchday } from "../lib/matchday";
import type { MatchdayRematch } from "../lib/matchday-competitions";
import {
  CreatePoolSheet,
  startConnect,
  useSolanaWallet,
  WalletPicker,
  errText,
} from "./sledge";
import { CreateParlaySheet } from "./sledge-parlays";
import { usePublishedMarketLink } from "./published-market-link";

type Item = MatchdayRematch["items"][number];
type Draft =
  | { item: Item; pool: MarketPool }
  | { item: Item; parlay: MarketParlay };
type Published = Pick<Item, "kind" | "sourceId"> & { publishedId: string };

export function MatchdayRematchSetup({
  group,
  day,
  viewer,
  onRefresh,
  onPool,
  onParlay,
}: {
  group: GroupDetail;
  day: Matchday;
  viewer: string;
  onRefresh: () => Promise<void>;
  onPool: (id: string) => void;
  onParlay: (id: string) => void;
}) {
  const [data, setData] = useState<MatchdayRematch | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [pickWallet, setPickWallet] = useState(false);
  const [wallets, setWallets] = useState<WalletLink[]>([]);
  const refreshWallet = async () =>
    setWallets(await request<WalletLink[]>("/wallets"));
  const wallet = useSolanaWallet(wallets, refreshWallet);
  const host = group.role === "host" || group.role === "owner";
  const path = "/groups/" + group.id + "/matchdays/" + day.roomId + "/rematch";
  useEffect(() => {
    const ctrl = new AbortController();
    void request<MatchdayRematch | null>(path, { signal: ctrl.signal })
      .then((result) => {
        if (!ctrl.signal.aborted) {
          if(result && !Array.isArray(result.items))throw new Error("Rematch setup unavailable.");
          setData(result);
          setError("");
        }
      })
      .catch((e) => {
        if (
          !ctrl.signal.aborted &&
          !(
            e instanceof ConsumerError &&
            ["UNAVAILABLE", "NOT_FOUND"].includes(e.code)
          )
        )
          setError(errText(e));
      });
    return () => ctrl.abort();
  }, [path, retry]);
  const link = usePublishedMarketLink<Published>(
    "sledge-rematch:" + viewer + ":" + day.roomId,
    async (market) => {
      await request(path, { method: "PATCH", body: JSON.stringify(market) });
      setRetry((n) => n + 1);
      await onRefresh();
    },
  );
  const prepare = async (item: Item) => {
    setBusy(true);
    setError("");
    try {
      await refreshWallet();
      if (item.kind === "pool")
        setDraft({
          item,
          pool: await request<MarketPool>("/pools/" + item.sourceId),
        });
      else
        setDraft({
          item,
          parlay: await request<MarketParlay>("/parlays/" + item.sourceId),
        });
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const finish = async (id: string) => {
    if (!draft) return;
    const { kind, sourceId } = draft.item;
    setDraft(null);
    await link.finish({ kind, sourceId, publishedId: id });
  };
  const connect = () => startConnect(wallet, () => setPickWallet(true));
  if (!data && !error && !link.pending) return null;
  return (
    <section className="md-section md-rematch" aria-label="Rematch setup">
      <div className="md-section-head">
        <div>
          <h3>Rematch setup</h3>
          {data && (
            <p>
              From {data.sourceName} ·{" "}
              {data.items.filter((i) => i.publishedId).length}/
              {data.items.length} published
            </p>
          )}
        </div>
      </div>
      {error && (
        <div className="feed-feedback" role="status">
          {error}
          <button
            className="button small"
            onClick={() => setRetry((n) => n + 1)}
          >
            Refresh
          </button>
        </div>
      )}
      {link.pending && host && (
        <div className="feed-feedback" role="status">
          <span>{link.error || "Linking the published market…"}</span>
          <button
            className="button small"
            disabled={link.busy}
            onClick={() => link.pending && void link.finish(link.pending)}
          >
            Retry linking market
          </button>
        </div>
      )}
      {data && host && (
        <p className="small muted">
          Review each question, rule and deadline for this fixture before you
          publish it.
        </p>
      )}
      {data?.items.map((item) => (
        <div className="md-flow-row" key={item.kind + item.sourceId}>
          <div>
            <b>{item.title}</b>
            <small>{item.kind === "pool" ? "Pool" : "Parlay"}</small>
          </div>
          {item.publishedId ? (
            <button
              className="button small"
              onClick={() =>
                item.kind === "pool"
                  ? onPool(item.publishedId!)
                  : onParlay(item.publishedId!)
              }
            >
              Open
            </button>
          ) : host ? (
            <button
              className="button small"
              disabled={
                busy || !!link.pending || Date.parse(day.startsAt) <= Date.now()
              }
              onClick={() => void prepare(item)}
            >
              Review {item.kind}
            </button>
          ) : (
            <span className="muted">Awaiting host review</span>
          )}
        </div>
      ))}
      {host &&
        draft &&
        ("pool" in draft ? (
          <CreatePoolSheet
            group={group}
            initialRoomId={day.roomId}
            matchdayStart={day.startsAt}
            rematch={draft.pool}
            wallet={wallet}
            onConnect={connect}
            onClose={() => setDraft(null)}
            onCreated={finish}
          />
        ) : (
          <CreateParlaySheet
            group={group}
            format={draft.parlay}
            matchdayStart={day.startsAt}
            wallet={wallet}
            onConnect={connect}
            onClose={() => setDraft(null)}
            onCreated={finish}
          />
        ))}
      {pickWallet && (
        <WalletPicker
          signers={wallet.signers}
          onClose={() => setPickWallet(false)}
          onPick={(signer) =>
            void wallet
              .connect(signer)
              .then(() => setPickWallet(false))
              .catch((e) => {
                setPickWallet(false);
                setError(errText(e));
              })
          }
        />
      )}
    </section>
  );
}
