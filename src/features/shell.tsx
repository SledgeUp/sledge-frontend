"use client";
// The Discord-style shell: a rail of groups on the far left, a channel list for the open group
// (or the home list), the main column, and a members panel. Navigation lives in the URL hash
// (#/g/<id>/<channel>) so a reload or a shared link lands in the same place.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { request, type ChatHead, type Group, type GroupDetail, type Profile, type StreamSummary } from "@vertigo/consumer-contracts";
import { onSolanaAccount, solanaCluster, solanaConfigured } from "../lib/solana-wallet";
import { short } from "./sledge";
import { InterfaceIcon } from "./interface-icon";
import { SledgeLogo } from "./rally-logo";
import { ThemeToggle } from "./theme-toggle";
import { DOCS_URL } from "../lib/docs-url";

export type Channel =
  | { kind: "general" }
  | { kind: "room"; roomId: string }
  | { kind: "pools" }
  | { kind: "parlays" }
  | { kind: "live" }
  | { kind: "settings" }
  | { kind: "practice" }
  | { kind: "slips" }
  | { kind: "host" }
  | { kind: "standings" }
  | { kind: "competitions" }
  | { kind: "parlay-proposals" }
  | { kind: "matchdays"; roomId?: string };
export type Nav =
  | { view: "home" }
  | { view: "discover" }
  | { view: "group"; groupId: string; channel: Channel }
  | { view: "match"; matchId: string }
  | { view: "stream"; streamId: string }
  | { view: "predictions" }
  | { view: "activity" }
  | { view: "account" };
export const GENERAL: Channel = { kind: "general" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const destinations = [
  { view: "home", label: "Explore", icon: "explore" },
  { view: "discover", label: "Groups", icon: "groups" },
  { view: "predictions", label: "My predictions", icon: "picks" },
  { view: "activity", label: "Activity", icon: "activity" },
] as const;

export function ProductNav({ nav, profile, checking, unread, go, onLogin, onCreate }: {
  nav: Nav; profile: Profile | null; checking: boolean; unread: number;
  go: (nav: Nav) => void; onLogin: () => void; onCreate: () => void;
}) {
  return (
    <header className="product-header">
      <button className="product-brand" onClick={() => go({ view: "home" })} aria-label="Sledge home">
        <SledgeLogo />
      </button>
      <nav className="product-tabs" aria-label="Main navigation">
        {destinations.filter(({view}) => profile || view !== "activity").map(({ view, label, icon }) => {
          const current = nav.view === view || (view === "discover" && nav.view === "group");
          return (
            <button key={view} aria-current={current ? "page" : undefined} onClick={() => view === "predictions" && !profile ? onLogin() : go({ view })}>
              <InterfaceIcon name={icon} /><span>{label}</span>
              {view === "activity" && unread > 0 && <small className="product-count">{unread}</small>}
            </button>
          );
        })}
      </nav>
      <div className="product-actions">
        <a className="product-docs" href={DOCS_URL} target="_blank" rel="noopener noreferrer">Docs</a>
        <button className="button product-create" aria-label="New group" onClick={onCreate}><InterfaceIcon name="plus" /><span>New group</span></button>
        <ThemeToggle />
        {profile ? <button className="product-profile" onClick={() => go({ view: "account" })} aria-label="Account" title={profile.displayName}>{initials(profile.displayName)}</button>
          : <button className="button primary" onClick={onLogin} disabled={checking}>Sign in</button>}
      </div>
    </header>
  );
}

export const channelKey = (c: Channel) => (c.kind === "room" ? "room:" + c.roomId : c.kind);
export function navHash(n: Nav): string {
  switch (n.view) {
    case "home":
      return "";
    case "group":
      return `#/g/${n.groupId}/${n.channel.kind === "room" ? "room/" + n.channel.roomId : n.channel.kind==="matchdays"&&n.channel.roomId?"matchdays/"+n.channel.roomId:n.channel.kind}`;
    case "match":
      return `#/match/${n.matchId}`;
    case "stream":
      return `#/stream/${n.streamId}`;
    default:
      return `#/${n.view}`;
  }
}
export function parseNav(hash: string): Nav | null {
  if (!hash.startsWith("#/")) return null;
  const [a, b, c, d] = hash.slice(2).split("/");
  if (a === "explore" && !b) return { view: "home" };
  if (a === "g" && b && UUID.test(b)) {
    if (c === "room" && d && UUID.test(d)) return { view: "group", groupId: b, channel: { kind: "room", roomId: d } };
    if(c==="matchdays"&&d&&UUID.test(d))return {view:"group",groupId:b,channel:{kind:"matchdays",roomId:d}};
    const kinds = ["matchdays", "standings", "competitions", "parlay-proposals", "general", "pools", "parlays", "live", "settings", "practice", "slips", "host"] as const;
    const kind = kinds.find((k) => k === c) ?? "general";
    return { view: "group", groupId: b, channel: { kind } as Channel };
  }
  if (a === "match" && b && /^[A-Za-z0-9_-]{1,80}$/.test(b)) return { view: "match", matchId: b };
  if (a === "stream" && b && UUID.test(b)) return { view: "stream", streamId: b };
  if (a === "discover" || a === "predictions" || a === "activity" || a === "account") return { view: a };
  return null;
}

export const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase())
    .join("") || "S";

/** Newest message and live state per group, for rail badges. Seen marks are per browser. */
export function useChatHeads(enabled: boolean, viewingGroupId: string | null) {
  const [heads, setHeads] = useState<ChatHead[]>([]);
  const [seen, setSeen] = useState<Record<string, number>>({});
  const load = useCallback(async () => {
    try {
      setHeads(await request<ChatHead[]>("/chat/heads"));
    } catch {
      /* badges are best effort */
    }
  }, []);
  useEffect(() => {
    if (!enabled) return setHeads([]);
    try {
      setSeen(JSON.parse(localStorage.getItem("sledge-seen") ?? "{}") as Record<string, number>);
    } catch {
      setSeen({});
    }
    void load();
    const t = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 15000);
    return () => window.clearInterval(t);
  }, [enabled, load]);
  // Opening a group marks everything in it as seen.
  useEffect(() => {
    if (!viewingGroupId) return;
    const head = heads.find((h) => h.groupId === viewingGroupId);
    if (!head || (seen[viewingGroupId] ?? 0) >= head.lastSeq) return;
    const next = { ...seen, [viewingGroupId]: head.lastSeq };
    setSeen(next);
    try {
      localStorage.setItem("sledge-seen", JSON.stringify(next));
    } catch {
      /* private mode */
    }
  }, [heads, viewingGroupId, seen]);
  const state = new Map(heads.map((h) => [h.groupId, { unread: h.lastSeq > (seen[h.groupId] ?? 0), live: h.live }]));
  return { state, reload: load };
}

// ------------------------------------------------------------------ rail

export function Rail({
  groups,
  currentGroupId,
  homeActive,
  discoverActive,
  heads,
  onHome,
  onDiscover,
  onCreate,
  onGroup,
}: {
  groups: Group[];
  currentGroupId: string | null;
  homeActive: boolean;
  discoverActive: boolean;
  heads: Map<string, { unread: boolean; live: boolean }>;
  onHome: () => void;
  onDiscover: () => void;
  onCreate: () => void;
  onGroup: (id: string) => void;
}) {
  return (
    <nav className="rail" aria-label="Groups">
      <button className={"rail-item rail-home" + (homeActive ? " active" : "")} aria-label="Home" aria-current={homeActive ? "page" : undefined} title="Home" onClick={onHome}>
        <span className="rail-logo">S</span>
      </button>
      <span className="rail-divider" aria-hidden />
      {groups.map((g) => {
        const h = heads.get(g.id);
        const active = currentGroupId === g.id;
        return (
          <button
            key={g.id}
            className={"rail-item rail-group" + (active ? " active" : "") + (h?.unread && !active ? " unread" : "")}
            aria-label={g.name}
            aria-current={active ? "page" : undefined}
            data-role={g.role ?? ""}
            title={g.name}
            onClick={() => onGroup(g.id)}
          >
            <span className="rail-initials">{initials(g.name)}</span>
            {h?.live && <span className="rail-live" aria-label="Live now" />}
          </button>
        );
      })}
      <button className="rail-item rail-create" aria-label="Create group" title="Create group" onClick={onCreate}>
        ＋
      </button>
      <button className={"rail-item rail-discover" + (discoverActive ? " active" : "")} aria-label="Discover groups" title="Discover groups" onClick={onDiscover}>
        <InterfaceIcon name="explore" />
      </button>
    </nav>
  );
}

// ------------------------------------------------------------------ sidebars

export function HomeSidebar({ nav, signedIn, unread, go, practiceEnabled }: { nav: Nav; signedIn: boolean; unread: number; go: (n: Nav) => void; practiceEnabled: boolean }) {
  const item = (view: "home" | "discover" | "predictions" | "activity" | "account", icon: ReactNode, label: string, badge?: number) => (
    <button
      className={"channel home-link" + (nav.view === view ? " active" : "")}
      aria-current={nav.view === view ? "page" : undefined}
      onClick={() => go({ view } as Nav)}
    >
      <span className="channel-icon" aria-hidden>
        {icon}
      </span>
      {label}
      {!!badge && <span className="channel-badge">{badge}</span>}
    </button>
  );
  return (
    <div className="side-scroll">
      <header className="side-header">
        <b>Sledge</b>
        <span className="badge subtle">{solanaConfigured ? (solanaCluster === "localnet" ? "local test" : "devnet") : "preview"}</span>
      </header>
      <div className="channel-list">
        {item("home", "◉", "Explore")}
        {item("discover", <InterfaceIcon name="explore" />, "Discover groups")}
        {signedIn && item("predictions", "◇", "My predictions")}
        {signedIn && item("activity", "🔔", "Activity", unread)}
        {signedIn && item("account", "⚙", "Account")}
        {solanaConfigured && (
          <a className="channel home-link" href="/stats">
            <span className="channel-icon" aria-hidden>
              ↗
            </span>
            Live stats
          </a>
        )}
      </div>
      {solanaConfigured && <p className="side-note small muted">Solana test USDC has no cash value.</p>}
      {!solanaConfigured && practiceEnabled && <p className="side-note small muted">Practice rounds use non-redeemable credits.</p>}
    </div>
  );
}

export function ChannelSidebar({
  group,
  channel,
  live,
  studioLive,
  practiceEnabled,
  onChannel,
  onGroups,
  onInvite,
  onEdit,
  onCreateRoom,
}: {
  group: GroupDetail;
  channel: Channel | null;
  live: StreamSummary | null;
  studioLive: boolean;
  practiceEnabled: boolean;
  onChannel: (c: Channel) => void;
  onGroups: () => void;
  onInvite: () => void;
  onEdit: () => void;
  onCreateRoom: () => void;
}) {
  const canManage = group.role === "owner" || group.role === "host";
  const member = !!group.role;
  const key = channel ? channelKey(channel) : "";
  const ch = (c: Channel, icon: ReactNode, label: string, extra?: ReactNode) => (
    <button
      className={"channel" + (key === channelKey(c) ? " active" : "")}
      data-channel={channelKey(c)}
      aria-current={key === channelKey(c) ? "page" : undefined}
      onClick={() => onChannel(c)}
    >
      <span className="channel-icon" aria-hidden>
        {icon}
      </span>
      <span className="channel-name">{label}</span>
      {extra}
    </button>
  );
  return (
    <div className="side-scroll">
      <div className="group-identity">
        <button className="group-directory-link" type="button" onClick={onGroups}>
          <InterfaceIcon name="chevron" /> All groups
        </button>
        <div className="side-header group-header">
          <span className="group-emblem" aria-hidden="true">{initials(group.name)}</span>
          <span className="group-identity-copy">
            <b>{group.name}</b>
            <small>
              {group.visibility === "private" ? "Invite-only" : "Public"}
              {group.members.length > 0 && ` · ${group.members.length} ${group.members.length === 1 ? "member" : "members"}`}
            </small>
          </span>
        </div>
      </div>
      <nav className="channel-list" aria-label="Group destinations">
        {ch(GENERAL, "#", "Group chat")}
        {solanaConfigured && (
          <>
            <p className="channel-cat">Predictions</p>
            {member && ch({kind:"matchdays"}, <InterfaceIcon name="picks"/>, "Matchdays")}
            {member && ch({ kind: "standings" }, <InterfaceIcon name="standings" />, "Season standings")}
            {member && ch({ kind: "competitions" }, <InterfaceIcon name="standings" />, "Competitions")}
            {ch({ kind: "pools" }, "◎", "Pools")}
            {ch({ kind: "parlays" }, "▤", "Parlays")}
            {member && ch({ kind: "parlay-proposals" }, <InterfaceIcon name="groups" />, "Parlay proposals")}
            {member && ch({ kind: "slips" }, "▧", "Shared slips")}
          </>
        )}
        {(group.rooms.length > 0 || canManage) && <p className="channel-cat">Rooms</p>}
        {group.rooms.map((r) => ch({ kind: "room", roomId: r.id }, "#", r.name))}
        {canManage && (
          <button type="button" className="channel" onClick={onCreateRoom}>
            <span className="channel-icon"><InterfaceIcon name="plus" /></span>
            <span className="channel-name">Create room</span>
          </button>
        )}
        {solanaConfigured && member && (
          <>
            <p className="channel-cat">Stage</p>
            {ch(
              { kind: "live" },
              live || studioLive ? "●" : "▷",
              live || studioLive ? "Live now" : "Watch together",
              live ? (
                <span className="channel-live">
                  <span>{live.hostName}</span>
                  <span>👀 {live.viewers}</span>
                </span>
              ) : studioLive ? (
                <span className="channel-live">
                  <span>You</span>
                </span>
              ) : null,
            )}
          </>
        )}
        {practiceEnabled && member && ch({ kind: "practice" }, "◇", "practice")}
        {!solanaConfigured && member && ch({ kind: "slips" }, "▤", "slips")}
        {member && (
          <section className="group-management" aria-label={canManage ? "Manage group" : "Group preferences"}>
            <p className="channel-cat">{canManage ? "Manage group" : "Preferences"}</p>
            {canManage && (
              <button type="button" className="channel" onClick={onInvite}>
                <span className="channel-icon"><InterfaceIcon name="invite" /></span>
                <span className="channel-name">Invite people</span>
              </button>
            )}
            {canManage && solanaConfigured && ch({ kind: "host" }, <InterfaceIcon name="picks" />, "Host dashboard")}
            {ch({ kind: "settings" }, <InterfaceIcon name="settings" />, "Group settings")}
            {canManage && (
              <button type="button" className="channel" onClick={onEdit}>
                <span className="channel-icon"><InterfaceIcon name="edit" /></span>
                <span className="channel-name">Edit group</span>
              </button>
            )}
          </section>
        )}
      </nav>
    </div>
  );
}

// ------------------------------------------------------------------ user panel

export function UserPanel({
  profile,
  checking,
  onLogin,
  onAccount,
  liveBar,
}: {
  profile: Profile | null;
  checking: boolean;
  onLogin: () => void;
  onAccount: () => void;
  liveBar: { viewers: number; onReturn: () => void } | null;
}) {
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    const off = onSolanaAccount(setAddress);
    return () => {
      off();
    };
  }, []);
  return (
    <div className="user-panel">
      {liveBar && (
        <div className="live-bar" role="status">
          <span>
            <span className="live-badge">LIVE</span> 👀 {liveBar.viewers} watching
          </span>
          <button className="button small" onClick={liveBar.onReturn}>
            Return
          </button>
        </div>
      )}
      <div className="user-row">
        {checking ? (
          <span className="muted small">Loading account…</span>
        ) : profile ? (
          <>
            <span className="avatar mini">{initials(profile.displayName)}</span>
            <span className="user-meta">
              <b>{profile.displayName}</b>
              <small className="muted">{address ? "◎ " + short(address) : solanaConfigured ? "No wallet connected" : "Signed in"}</small>
            </span>
            <button className="icon" aria-label="Account settings" title="Account settings" onClick={onAccount}>
              ⚙
            </button>
          </>
        ) : (
          <button className="button primary wide" onClick={onLogin}>
            Sign in
          </button>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ members

export function MembersPanel({
  group,
  profileId,
  busy,
  onRole,
  onRemove,
  onClose,
}: {
  group: GroupDetail;
  profileId: string | null;
  busy: boolean;
  onRole: (userId: string, role: "host" | "member") => void;
  onRemove: (userId: string) => void;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const close = onClose && (
    <button className="icon members-close" aria-label="Close member list" onClick={onClose}>
      ×
    </button>
  );
  const canManage = group.role === "owner" || group.role === "host";
  if (!group.role)
    return (
      <aside className="members" aria-label="Members">
        {close}
        <p className="channel-cat">Members</p>
        <p className="small muted">Join to see who's in.</p>
      </aside>
    );
  const sections = [
    { label: "Owner", role: "owner" },
    { label: "Hosts", role: "host" },
    { label: "Members", role: "member" },
  ] as const;
  return (
    <aside className="members" aria-label="Members">
      {close}
      {sections.map(({ label, role }) => {
        const list = group.members.filter((m) => m.role === role);
        if (!list.length) return null;
        return (
          <div key={role}>
            <p className="channel-cat">
              {label} — {list.length}
            </p>
            {list.map((m) => {
              const social = m as typeof m & { username?: string | null; avatar?: string | null };
              const canRole = group.role === "owner" && m.role !== "owner";
              const canRemove = canManage && m.role !== "owner" && (group.role === "owner" || m.role === "member");
              const actions = (canRole || canRemove) && m.userId !== profileId;
              return (
                <div key={m.userId} className="member">
                  <button
                    className={"member-row role-" + m.role}
                    aria-expanded={actions ? open === m.userId : undefined}
                    onClick={() => actions && setOpen((o) => (o === m.userId ? null : m.userId))}
                  >
                    <span className="avatar mini member-avatar">{social.avatar?.startsWith("data:image/jpeg;base64,") ? <img src={social.avatar} width={32} height={32} alt="" loading="lazy"/> : initials(m.displayName)}</span>
                    <span className="member-name">
                      {m.displayName}
                      {m.userId === profileId && <small className="muted"> (you)</small>}
                      {social.username && <small className="member-handle muted">@{social.username}</small>}
                    </span>
                  </button>
                  {actions && open === m.userId && (
                    <div className="member-menu" role="menu">
                      {canRole && (
                        <button role="menuitem" className="menu-item" disabled={busy} onClick={() => (setOpen(null), onRole(m.userId, m.role === "host" ? "member" : "host"))}>
                          {m.role === "host" ? "Make member" : "Make host"}
                        </button>
                      )}
                      {canRemove && (
                        <button role="menuitem" className="menu-item danger" disabled={busy} onClick={() => (setOpen(null), onRemove(m.userId))}>
                          Remove from group
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </aside>
  );
}
