"use client";
import { useEffect, useState } from "react";
import {
  request,
  type ExploreFeed,
  type ExplorePool,
  type ExploreParlay,
} from "@vertigo/consumer-contracts";
import { money, useNow } from "./sledge";
import {isOpen} from "../lib/open-pool";
import { SledgeMark } from "./rally-logo";
import type { SocialEntry } from "../lib/social-entry";
import "../app/matchday.css";

export function SocialEntryScreen({
  entry,
  signedIn,
  checking,
  busy,
  error,
  onContinue,
  onDismiss,
  onChange,
}: {
  entry: SocialEntry;
  signedIn: boolean;
  checking: boolean;
  busy: boolean;
  error: string;
  onContinue: () => void;
  onDismiss: () => void;
  onChange: (entry: SocialEntry) => void;
}) {
  const [preview, setPreview] = useState<{
    name?: string;
    pool?: ExplorePool;
    parlay?: ExploreParlay;
  } | null>(null);
  const [failure, setFailure] = useState("");
  const [reload, setReload] = useState(0);
  const lookup =
    entry.kind === "invite"
      ? entry.token
      : entry.kind === "draft"
        ? entry.id
        : entry.address;
  const joined = entry.kind === "invite" && !!entry.joinedGroupId;
  useEffect(() => {
    let active = true;
    setPreview(null);
    setFailure("");
    if (joined || entry.kind === "draft") {
      setPreview({});
      return;
    }
    const load =
      entry.kind === "invite"
        ? request<{ name: string }>(
            "/invites/" + encodeURIComponent(entry.token) + "/preview",
          )
        : request<ExploreFeed>("/explore").then((feed) =>
            entry.kind === "pool"
              ? { pool: feed.pools.find((p) => p.address === entry.address) }
              : {
                  parlay: feed.parlays.find((p) => p.address === entry.address),
                },
          );
    void load
      .then((p) => {
        if (active) setPreview(p);
      })
      .catch((e) => {
        if (active) {
          if (entry.kind === "invite")
            setFailure(
              e instanceof Error
                ? e.message
                : "Couldn't check this invitation.",
            );
          else setPreview({});
        }
      });
    return () => {
      active = false;
    };
  }, [entry.kind, lookup, joined, reload]);
  const now=useNow();
  const pool = preview?.pool,
    parlay = preview?.parlay;
  const target = entry.kind === "invite" ? entry.destination?.kind : entry.kind;
  const title = preview?.name
    ? "Join " + preview.name
    : (pool?.question ??
      parlay?.title ??
      (entry.kind === "invite"
        ? "You're invited"
        : entry.kind === "draft"
          ? "A friend shared a slip"
          : entry.kind === "pool"
            ? "A prediction was shared with you"
            : "A friend shared a parlay"));
  const caption =
    entry.kind === "invite"
      ? target === "room"
        ? "Join your friends for matchday."
        : target === "pool"
          ? "Join the group and open the shared prediction."
          : target === "parlay"
            ? "Join the group and open the shared parlay."
            : target === "draft"
              ? "Join the group, then check your access to the shared slip."
              : "Join the group and make your first prediction."
      : entry.kind === "draft"
        ? "Sign in with the account that was added to this slip."
        : pool || parlay
          ? "Make the call with your friends."
          : "Open the shared market after signing in. Private markets require group access.";
  return (
    <section className="entry-journey" aria-label="Invitation and prediction">
      <div className="entry-journey-inner">
        <div className="entry-identity">
          <SledgeMark />
          <span>Sledge</span>
          <span className="entry-identity-sep" />{" "}
          <span>
            {entry.kind === "invite" ? "Group invitation" : "Shared prediction"}
          </span>
        </div>
        <div className="entry-main">
          <h2>{title}</h2>
          <p>{caption}</p>
          {pool && (
            <div className="entry-preview">
              <div className="entry-preview-info">
                <span>{pool.groupName}</span>
                <span>{pool.yesPeople + pool.noPeople} entries</span>
              </div>
              {isOpen(pool, now) && <div className="entry-sides">
                {(["yes", "no"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={"entry-side " + s}
                    aria-pressed={entry.kind === "pool" && entry.side === s}
                    onClick={() =>
                      entry.kind === "pool" && onChange({ ...entry, side: s })
                    }
                  >
                    <b>{s === "yes" ? "Yes" : "No"}</b>
                    <span>
                      {money(s === "yes" ? pool.yesTotal : pool.noTotal)} staked
                    </span>
                  </button>
                ))}
              </div>}
              <small>
                {isOpen(pool,now)?"Entries close "+new Date(pool.closeAt).toLocaleString()+". Stake share changes as friends enter.":"Entries closed. Open the prediction to check its result."}
              </small>
            </div>
          )}
          {parlay && (
            <div className="entry-preview">
              <b>
                {parlay.legCount} picks · {money(parlay.entryFee)} test USDC per
                ticket
              </b>
              <small>{isOpen(parlay,now)?"Enter solo or share a ticket by "+new Date(parlay.closeAt).toLocaleString()+".":"Entries closed. Open the parlay to review the result."}</small>
            </div>
          )}
          {(failure || error) && (
            <p className="entry-error" role="alert">
              {failure || error}
              {entry.kind==="invite" && <span> If this invitation has expired, ask the person who sent it for a new link.</span>}
            </p>
          )}
          {!preview && !failure && (
            <p role="status" className="muted">
              Checking the link…
            </p>
          )}
          <div className="entry-journey-actions">
            <button
              className="button primary"
              disabled={checking || busy || (!preview && !failure) || !!failure}
              onClick={onContinue}
            >
              {busy
                ? "Opening…"
                : checking
                  ? "Checking your account…"
                  : signedIn
                    ? entry.kind === "invite" && !joined
                      ? "Join group"
                      : entry.kind === "invite" && joined && !entry.destination
                        ? "Open group"
                        : "Open prediction"
                    : "Sign in to continue"}
            </button>
            {failure && (
              <button
                className="button"
                onClick={() => setReload((x) => x + 1)}
              >
                Check invitation again
              </button>
            )}
            <button
              className="button ghost"
              disabled={busy}
              onClick={onDismiss}
            >
              Browse Sledge instead
            </button>
          </div>
        </div>
        <ol className="entry-steps" aria-label="What happens next">
          <li>
            <span>{signedIn ? "✓" : "1"}</span>
            <div>
              <b>{signedIn ? "Signed in" : "Sign in"}</b>
              <small>Google or Solana wallet</small>
            </div>
          </li>
          <li>
            <span>{joined ? "✓" : "2"}</span>
            <div>
              <b>Join the conversation</b>
              <small>Access is checked before any private details open</small>
            </div>
          </li>
          <li>
            <span>3</span>
            <div>
              <b>Make a prediction</b>
              <small>Review the rules and amount before signing</small>
            </div>
          </li>
        </ol>
        <p className="entry-foot">
          Test USDC only. No funds move when you sign in or join.
        </p>
      </div>
    </section>
  );
}
