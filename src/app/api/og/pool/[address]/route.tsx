import { ImageResponse } from "next/og";
import { rally, rallyMarkPath, rallyWordmarkPaths } from "../../../../../lib/rally";
import { money as formatUsdc } from "../../../../../lib/actions";
import { publicPool } from "../../../../../lib/backend";

export const runtime = "nodejs";

/** Square card used as the Blink icon and share image: question + live split. */
export async function GET(_req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address: pool } = await params;
  let question = "Sledge";
  let yes = 0n;
  let no = 0n;
  let people = 0;
  let status = "open";
  try {
    const p = await publicPool(pool);
    if (p) {
      question = p.question;
      yes = BigInt(p.yesTotal);
      no = BigInt(p.noTotal);
      people = p.yesPeople + p.noPeople;
      status = p.status === "final" ? `settled: ${p.outcome}` : p.closeAt < Date.now() / 1000 ? "closed" : "open";
    }
  } catch {
    // fall back to the brand card
  }
  const total = yes + no;
  const yesPct = total === 0n ? 50 : Number((yes * 100n) / total);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: rally.navy, color: rally.chalk, padding: 56, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <svg width="234" height="53" viewBox="0 0 466 104">
            <path d={rallyMarkPath} fill={rally.signal} />
            <g transform="translate(116 2) matrix(1 0 -.18 1 18 0)" fill={rally.chalk} fillRule="evenodd">
              {rallyWordmarkPaths.map(({ x, path }) => <path key={x} d={path} transform={`translate(${x} 0)`} />)}
            </g>
          </svg>
          <div style={{ fontSize: 24, color: "#b8c2d1", textTransform: "uppercase" }}>{status}</div>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", fontSize: question.length > 70 ? 48 : 60, fontWeight: 800, lineHeight: 1.1 }}>
          {question}
        </div>
        <div style={{ display: "flex", width: "100%", height: 64, borderRadius: 16, overflow: "hidden", background: "#283449" }}>
          <div style={{ display: "flex", width: `${yesPct}%`, background: "#5fd39a" }} />
          <div style={{ display: "flex", flex: 1, background: "#ff8f86" }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 20, fontSize: 32, fontWeight: 700 }}>
          <div style={{ display: "flex", color: "#5fd39a" }}>{`YES ${formatUsdc(yes, 0)}`}</div>
          <div style={{ display: "flex", color: "#b8c2d1", fontSize: 26 }}>{`${people} in · no house`}</div>
          <div style={{ display: "flex", color: "#ff8f86" }}>{`NO ${formatUsdc(no, 0)}`}</div>
        </div>
      </div>
    ),
    { width: 800, height: 800, headers: { "cache-control": "public, max-age=30" } },
  );
}
