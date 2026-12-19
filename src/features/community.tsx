"use client";

import { useEffect, useState } from "react";
import {
  request,
  type Group,
  type GroupDetail,
} from "@vertigo/consumer-contracts";
import type {
  CommunityDirectory,
  CommunityGroup,
  CommunityPreview,
} from "../lib/community";
import { Select } from "./select";
import { initials } from "./shell";
import { InterfaceIcon } from "./interface-icon";
import { eventPhoto, photoClass } from "./event-photo";
import "../app/community.css";

const stamp = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const groupLink = (id: string) =>
  location.origin + "/app#/g/" + id + "/general";
const tags = ["all", "Cricket", "Football", "Other"] as const;

function CopyGroupLink({ id }: { id: string }) {
  const [notice, setNotice] = useState("");
  return (
    <div className="community-link">
      <button
        className="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(groupLink(id));
            setNotice("Group link copied.");
          } catch {
            setNotice(groupLink(id));
          }
        }}
      >
        Copy group link
      </button>
      {notice && <small role="status">{notice}</small>}
    </div>
  );
}
function GroupTile({
  group,
  onOpen,
}: {
  group: CommunityGroup;
  onOpen: () => void;
}) {
  return (
    <article className="community-card">
      <div
        className={
          "community-art" +
          photoClass(
            eventPhoto(
              group.name + " " + group.description,
              group.categories[0],
            ),
          )
        }
      >
        <span className="community-emblem">{initials(group.name)}</span>
        <span className="community-visibility">
          {group.visibility === "private" ? "Invite-only" : "Public group"}
        </span>
      </div>
      <div className="community-info">
        <button className="community-name" onClick={onOpen}>
          {group.name}
        </button>
        {group.categories.length > 0 && (
          <p className="community-categories">{group.categories.join(" · ")}</p>
        )}
        {group.description && <p className="community-description">{group.description}</p>}
        <div className="community-meta">
          <span>
            {group.members} {group.members === 1 ? "member" : "members"}
          </span>
          <span>
            {group.openPools + group.openParlays} open{" "}
            {group.openPools + group.openParlays === 1
              ? "prediction"
              : "predictions"}
          </span>
        </div>
        {group.nextMatchday && (
          <div className="community-next">
            <InterfaceIcon name="clock" />
            <span>
              <b>{group.nextMatchday.name}</b>
              <time dateTime={group.nextMatchday.startsAt}>
                {stamp(group.nextMatchday.startsAt)}
              </time>
            </span>
          </div>
        )}
        <button
          className="button community-open"
          onClick={onOpen}
          aria-label={(group.role ? "Open " : "View ") + group.name}
        >
          {group.role ? "Open group" : "View group"}
          <InterfaceIcon name="chevron" />
        </button>
      </div>
    </article>
  );
}
export function CommunityDirectoryView({
  signedIn,
  groups,
  onOpen,
  onCreate,
  onLogin,
}: {
  signedIn: boolean;
  groups: Group[];
  onOpen: (id: string) => void;
  onCreate: () => void;
  onLogin: () => void;
}) {
  const [scope, setScope] = useState<"public" | "mine">("public");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<(typeof tags)[number]>("all");
  const [sort, setSort] = useState<"active" | "upcoming" | "new">("active");
  const [rows, setRows] = useState<CommunityGroup[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    const timer = window.setTimeout(
      () => {
        const query = new URLSearchParams({
          scope,
          q,
          category,
          sort,
          offset: String(offset),
        });
        void request<CommunityDirectory>("/community/groups?" + query, {
          signal: controller.signal,
        })
          .then((data) => {
            if (controller.signal.aborted) return;
            if (!Array.isArray(data.groups))
              throw new Error("Groups aren't available.");
            setRows((old) =>
              offset
                ? [
                    ...old.filter(
                      (g) => !data.groups.some((n) => n.id === g.id),
                    ),
                    ...data.groups,
                  ]
                : data.groups,
            );
            setNext(data.nextOffset);
          })
          .catch(() => {
            if (!controller.signal.aborted) setError("Couldn’t load groups.");
          })
          .finally(() => {
            if (!controller.signal.aborted) setBusy(false);
          });
      },
      offset ? 0 : 180,
    );
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [scope, q, category, sort, offset, retry, signedIn]);
  const reset = () => {
    setOffset(0);
    setNext(null);
    setRows([]);
  };
  const chooseScope = (value: "public" | "mine") => {
    if (value === "mine" && !signedIn) {
      onLogin();
      return;
    }
    if (value !== scope) {
      reset();
      setScope(value);
    }
  };
  const mine = groups.filter((g) => g.role);
  return (
    <section className="community-directory" aria-label="Group discovery">
      <header className="community-hero">
        <div>
          <h2>Find your people.</h2>
          <p>
            Join a group to make predictions together, or create one for your
            friends.
          </p>
        </div>
        <button className="button primary" onClick={onCreate}>
          <InterfaceIcon name="plus" /> Create a group
        </button>
      </header>
      <div className="community-controls">
        <nav className="community-tabs" aria-label="Group filters">
          <button
            className="button ghost"
            aria-pressed={scope === "public"}
            onClick={() => chooseScope("public")}
          >
            Discover
          </button>
          <button
            className="button ghost"
            aria-pressed={scope === "mine"}
            onClick={() => chooseScope("mine")}
          >
            My groups
          </button>
        </nav>
        <div className="community-toolbar">
          <label className="community-search">
            <InterfaceIcon name="search" />
            <input
              aria-label="Search groups"
              placeholder="Search groups"
              type="search"
              value={q}
              maxLength={100}
              onChange={(e) => {
                reset();
                setQ(e.target.value);
              }}
            />
          </label>
          <Select
            ariaLabel="Sort groups"
            value={sort}
            onChange={(v) => {
              if (v !== sort) {
                reset();
                setSort(v);
              }
            }}
            options={[
              { value: "active", label: "Most active" },
              { value: "upcoming", label: "Upcoming matchdays" },
              { value: "new", label: "Newest" },
            ]}
          />
        </div>
        <div
          className="chips community-filters"
          role="group"
          aria-label="Group category"
        >
          {tags.map((tag) => (
            <button
              key={tag}
              className={"chip" + (tag === category ? " selected" : "")}
              aria-pressed={tag === category}
              onClick={() => {
                if (tag !== category) {
                  reset();
                  setCategory(tag);
                }
              }}
            >
              {tag === "all" ? "All" : tag}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <div className="feed-feedback" role="status">
          <span>{error}</span>
          <button
            className="button small"
            onClick={() => setRetry((n) => n + 1)}
          >
            Retry
          </button>
        </div>
      )}
      {busy && !rows.length && (
        <p className="small muted" role="status">
          Finding groups…
        </p>
      )}
      {!busy && !error && !rows.length && (
        <div className="md-empty">
          <b>
            {scope === "mine"
              ? "No matching groups"
              : "No matching communities"}
          </b>
          <p>Try a different search or category.</p>
        </div>
      )}
      {!error && rows.length > 0 && (
        <section className="community-results">
          <h3>
            {scope === "mine"
              ? "Your groups"
              : sort === "upcoming"
                ? "Upcoming and active communities"
                : sort === "new"
                  ? "New communities"
                  : "Active communities"}
          </h3>
          <div className="community-grid">
            {rows.map((group) => (
              <GroupTile
                key={group.id}
                group={group}
                onOpen={() => onOpen(group.id)}
              />
            ))}
          </div>
        </section>
      )}
      {!error && next !== null && (
        <button
          className="button"
          disabled={busy}
          onClick={() => setOffset(next)}
        >
          Load more groups
        </button>
      )}
      {error && mine.length > 0 && (
        <section className="community-results">
          <h3>Your groups</h3>
          <div className="group-list">
            {mine.map((g) => (
              <button
                className="group-item"
                key={g.id}
                onClick={() => onOpen(g.id)}
              >
                {g.name}
              </button>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}

export function GroupPreview({
  group,
  signedIn,
  busy,
  onJoin,
  onOpen,
}: {
  group: GroupDetail;
  signedIn: boolean;
  busy: boolean;
  onJoin: () => void;
  onOpen: () => void;
}) {
  const [data, setData] = useState<CommunityPreview | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void request<CommunityPreview>("/community/groups/" + group.id, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setData(data);
          setError("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(null);
          setError("Couldn’t load the group preview.");
        }
      });
    return () => controller.abort();
  }, [group.id, signedIn, retry]);
  const detail = data?.group;
  return (
    <section className="community-preview" aria-label="Group preview">
      <header
        className={
          "community-banner" +
          photoClass(
            eventPhoto(
              group.name + " " + group.description,
              detail?.categories[0],
            ),
          )
        }
      >
        <span className="community-emblem">{initials(group.name)}</span>
        <div>
          <p>
            {group.visibility === "public"
              ? "Public group"
              : "Invite-only group"}
          </p>
          <h2>{group.name}</h2>
          <p>{group.description}</p>
        </div>
      </header>
      <div className="community-preview-actions">
        <div className="community-meta">
          {detail && (
            <>
              <span>{detail.members} members</span>
              <span>
                {detail.openPools} {detail.openPools === 1 ? "pool" : "pools"}
              </span>
              <span>
                {detail.openParlays}{" "}
                {detail.openParlays === 1 ? "parlay" : "parlays"}
              </span>
            </>
          )}
        </div>
        <div className="actions">
          <button
            className="button primary"
            disabled={busy}
            onClick={group.role ? onOpen : onJoin}
          >
            {group.role
              ? "Open matchdays"
              : signedIn
                ? "Join group"
                : "Sign in to join"}
          </button>
          <CopyGroupLink id={group.id} />
        </div>
      </div>
      {error && (
        <div className="feed-feedback" role="status">
          {error}
          <button
            className="button small"
            onClick={() => setRetry((n) => n + 1)}
          >
            Retry
          </button>
        </div>
      )}
      {!data && !error && (
        <p role="status" className="muted">
          Loading group activity…
        </p>
      )}
      {data && (
        <>
          <section className="community-results">
            <h3>Upcoming matchdays</h3>
            {data.matchdays.length ? (
              data.matchdays.map((d) => (
                <div className="community-list-row" key={d.name + d.startsAt}>
                  <span>
                    <b>{d.name}</b>
                    <small>{d.sport}</small>
                  </span>
                  <span>{stamp(d.startsAt)}</span>
                </div>
              ))
            ) : (
              <p className="muted small">No upcoming matchdays.</p>
            )}
          </section>
          <section className="community-results">
            <h3>Open pools</h3>
            {data.pools.length ? (
              data.pools.map((p) => (
                <a
                  className="community-list-row"
                  key={p.address}
                  href={"/app#pool=" + encodeURIComponent(p.address)}
                >
                  <span>
                    <b>{p.question}</b>
                    <small>{p.category}</small>
                  </span>
                  <InterfaceIcon name="chevron" />
                </a>
              ))
            ) : (
              <p className="muted small">No entries open right now.</p>
            )}
          </section>
          <section className="community-results">
            <h3>Open parlays</h3>
            {data.parlays.length ? (
              data.parlays.map((p) => (
                <a
                  className="community-list-row"
                  key={p.address}
                  href={"/app#slip=" + encodeURIComponent(p.address)}
                >
                  <span>
                    <b>{p.title}</b>
                    <small>{p.legCount} legs</small>
                  </span>
                  <InterfaceIcon name="chevron" />
                </a>
              ))
            ) : (
              <p className="muted small">No parlays open right now.</p>
            )}
          </section>
        </>
      )}
    </section>
  );
}
export { CopyGroupLink };
