export type PredictionIntent =
  | {
      kind: "pool";
      groupId: string;
      poolId: string;
      side?: "yes" | "no";
      amount?: string;
      matchId?: string;
    }
  | { kind: "parlay"; groupId: string; parlayId: string };

const key = "sledge-public-intent";
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function savePredictionIntent(intent: PredictionIntent) {
  sessionStorage.setItem(
    key,
    JSON.stringify({ ...intent, savedAt: Date.now() }),
  );
}

export function clearPredictionIntent() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Storage may be disabled. */
  }
}

export function readPredictionIntent(): PredictionIntent | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      !value ||
      !uuid.test(value.groupId) ||
      typeof value.savedAt !== "number" ||
      Date.now() - value.savedAt > 24 * 60 * 60_000
    )
      return null;
    if (
      value.kind === "pool" &&
      uuid.test(value.poolId) &&
      [undefined, "yes", "no"].includes(value.side)
    ) {
      return {
        kind: "pool",
        groupId: value.groupId,
        poolId: value.poolId,
        side: value.side,
        amount:
          typeof value.amount === "string" &&
          /^\d{0,12}(?:\.\d{0,6})?$/.test(value.amount)
            ? value.amount
            : undefined,
        matchId:
          typeof value.matchId === "string" &&
          /^[A-Za-z0-9_-]{1,80}$/.test(value.matchId)
            ? value.matchId
            : undefined,
      };
    }
    if (value.kind === "parlay" && uuid.test(value.parlayId)) {
      return {
        kind: "parlay",
        groupId: value.groupId,
        parlayId: value.parlayId,
      };
    }
  } catch {
    // A missing or invalid local intent should never prevent sign-in.
  }
  return null;
}
