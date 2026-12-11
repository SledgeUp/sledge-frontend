import type { ExploreFeed, PublicStats } from "@vertigo/consumer-contracts";
// The Sledge backend (sledge-backend) is a separate service; the frontend only talks to it over HTTPS.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");

export type PublicPool = {
  address: string;
  question: string;
  yesTotal: string;
  noTotal: string;
  yesPeople: number;
  noPeople: number;
  status: "open" | "proposed" | "disputed" | "final";
  outcome: "pending" | "yes" | "no" | "void";
  closeAt: number;
};

/** Chain-only pool data for share pages and images (no auth). */
export async function publicPool(address: string): Promise<PublicPool | null> {
  try {
    const res = await fetch(`${API_URL}/api/public/pools/${encodeURIComponent(address)}`, { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok: boolean; data?: PublicPool };
    return body.ok && body.data ? body.data : null;
  } catch {
    return null;
  }
}

/** Public traction numbers (no auth). Null if the backend is unreachable. */
export type ScopedPublicStats = PublicStats & { scope?: "standard-pools-and-parlays" };
export async function publicStats(): Promise<ScopedPublicStats | null> {
  try {
    const res = await fetch(`${API_URL}/api/v1/stats`, { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok: boolean; data?: ScopedPublicStats };
    return body.ok && body.data ? body.data : null;
  } catch {
    return null;
  }
}

/** Signed-out Explore feed (open pools, parlays, live rooms) for the landing page. */
export async function publicExplore(): Promise<ExploreFeed | null> {
  try {
    const res = await fetch(`${API_URL}/api/v1/explore`, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok: boolean; data?: ExploreFeed };
    return body.ok && body.data ? body.data : null;
  } catch {
    return null;
  }
}

export const blinkUrl = (address: string) => `${API_URL}/api/actions/pool/${address}`;
