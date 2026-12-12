// Mirrors the isolated Matchday API contract on the backend feature branch. After the two
// backend PRs merge, import these types from @vertigo/consumer-contracts instead.
export type MatchdayScoreRef = {
  provider: "football-data" | "cricketdata";
  ref: string;
};
export type Matchday = {
  roomId: string;
  name: string;
  description: string;
  sport: "football" | "cricket" | "other";
  startsAt: string;
  score: MatchdayScoreRef | null;
  version: number;
  poolIds: string[];
  parlayIds: string[];
};
export type MatchdayCall = {
  poolId: string;
  userId: string;
  displayName: string;
  side: "yes" | "no";
};
export type MatchdayScore = {
  title: string;
  scoreline: string | null;
  status: string;
  source: string;
  updatedAt: string;
};
export type MatchdayInput = Omit<Matchday, "roomId" | "version" | "poolIds">;
export type MatchdayRank = {
  userId: string;
  displayName: string;
  correct: number;
  settled: number;
};
export function rankCalls(
  calls: MatchdayCall[],
  pools: { id: string; status: string; outcome: string }[],
): MatchdayRank[] {
  const rows = new Map<string, MatchdayRank>();
  const settled = new Map(
    pools
      .filter((p) => p.status === "final" && ["yes", "no"].includes(p.outcome))
      .map((p) => [p.id, p.outcome]),
  );
  for (const call of calls) {
    const result = settled.get(call.poolId);
    if (!result) continue;
    const r = rows.get(call.userId) ?? {
      userId: call.userId,
      displayName: call.displayName,
      correct: 0,
      settled: 0,
    };
    r.settled++;
    if (result === call.side) r.correct++;
    rows.set(call.userId, r);
  }
  return [...rows.values()].sort(
    (a, b) =>
      b.correct / b.settled - a.correct / a.settled ||
      b.settled - a.settled ||
      a.displayName.localeCompare(b.displayName),
  );
}

// Mirrors the group-only Matchday standings response.
export type GroupSeasonStandings = {
  season: number;
  seasons: number[];
  matchdays: number;
  pools: number;
  rows: (MatchdayRank & { rank: number })[];
};

export type SeasonStanding = MatchdayRank & { rank: number };
