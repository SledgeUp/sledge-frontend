// URL targets are navigation hints, never authorization. Private content is read only after
// the API has accepted membership; an invitation does not grant access to a private draft.
export type InviteDestination =
  | { kind: "room"; id: string }
  | { kind: "pool"; id: string; side?: "yes" | "no" }
  | { kind: "parlay"; id: string }
  | { kind: "draft"; id: string };
export type SocialEntry =
  | {
      kind: "invite";
      token: string;
      destination?: InviteDestination;
      joinedGroupId?: string;
    }
  | { kind: "pool" | "parlay"; address: string; side?: "yes" | "no" }
  | { kind: "draft"; groupId: string; id: string; focusReview?: boolean };
const key = "sledge-social-entry-v1";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const address = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const side = (x: unknown) => (x === "yes" || x === "no" ? x : undefined);
function destination(
  kind: unknown,
  id: unknown,
  pick: unknown,
): InviteDestination | undefined {
  if (typeof id !== "string" || !uuid.test(id)) return;
  if (kind === "pool") return { kind, id, side: side(pick) };
  if (kind === "room" || kind === "parlay" || kind === "draft")
    return { kind, id };
}
export function entryFromHash(hash: string): SocialEntry | null {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  const token = q.get("invite"),
    pool = q.get("pool"),
    parlay = q.get("slip"),
    draft = q.get("parlay");
  if (token && tokenPattern.test(token))
    return {
      kind: "invite",
      token,
      destination: destination(q.get("to"), q.get("id"), q.get("side")),
    };
  if (pool && address.test(pool))
    return { kind: "pool", address: pool, side: side(q.get("side")) };
  if (parlay && address.test(parlay))
    return { kind: "parlay", address: parlay };
  if (draft) {
    const [groupId, id, extra] = draft.split(".");
    if (!extra && groupId && id && uuid.test(groupId) && uuid.test(id))
      return {
        kind: "draft",
        groupId,
        id,
        focusReview: q.get("focus") === "review",
      };
  }
  return null;
}
export function storeEntry(entry: SocialEntry | null) {
  try {
    if (entry) sessionStorage.setItem(key, JSON.stringify(entry));
    else sessionStorage.removeItem(key);
  } catch {
    /* navigation remains usable */
  }
}
export function readEntry(): SocialEntry | null {
  try {
    const r = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!r || typeof r !== "object") return null;
    if (
      r.kind === "invite" &&
      typeof r.token === "string" &&
      tokenPattern.test(r.token)
    )
      return {
        kind: "invite",
        token: r.token,
        destination: destination(
          r.destination?.kind,
          r.destination?.id,
          r.destination?.side,
        ),
        joinedGroupId:
          typeof r.joinedGroupId === "string" && uuid.test(r.joinedGroupId)
            ? r.joinedGroupId
            : undefined,
      };
    if (
      (r.kind === "pool" || r.kind === "parlay") &&
      typeof r.address === "string" &&
      address.test(r.address)
    )
      return { kind: r.kind, address: r.address, side: side(r.side) };
    if (
      r.kind === "draft" &&
      typeof r.groupId === "string" &&
      uuid.test(r.groupId) &&
      typeof r.id === "string" &&
      uuid.test(r.id)
    )
      return {
        kind: "draft",
        groupId: r.groupId,
        id: r.id,
        focusReview: r.focusReview === true,
      };
  } catch {
    /* no valid stored entry */
  }
  return null;
}
export function inviteLink(
  origin: string,
  token: string,
  target?: InviteDestination,
) {
  const q = new URLSearchParams({ invite: token });
  if (target) {
    q.set("to", target.kind);
    q.set("id", target.id);
    if (target.kind === "pool" && target.side) q.set("side", target.side);
  }
  return origin + "/app#" + q.toString();
}
