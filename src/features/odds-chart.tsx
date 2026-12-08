"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { MarketPoolPoint } from "@vertigo/consumer-contracts";

const UNIT = 1_000_000n;
const yesStakeShare = (yes: bigint, no: bigint) => (yes + no === 0n ? 50 : Number((yes * 100n) / (yes + no)));
const money = (minor: string) => {
  const v = BigInt(minor);
  return `${(v / UNIT).toLocaleString("en-US")}.${(v % UNIT).toString().padStart(6, "0").slice(0, 2)}`;
};

type Step = { chance: number; label: string; at: string | null };

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const H = 168;
const PAD = { top: 12, right: 44, bottom: 26, left: 2 };

/**
 * Yes share of the stake after each recorded stake, as a step line. Steps are evenly
 * spaced so a burst of early stakes stays readable; times are in the tooltip and the axis ends.
 */
export function OddsChart({ history, yesTotal, noTotal }: { history: MarketPoolPoint[] | undefined; yesTotal: bigint; noTotal: bigint }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!history) return null;

  const steps: Step[] = history.map((p) => ({
    chance: yesStakeShare(BigInt(p.yes), BigInt(p.no)),
    label: `${p.side.toUpperCase()} +${money(p.amount)}`,
    at: p.at,
  }));
  // Stakes made outside the app (for example a Blink) reach the chain without a receipt.
  const last = history.at(-1);
  if (yesTotal + noTotal > 0n && (!last || BigInt(last.yes) !== yesTotal || BigInt(last.no) !== noTotal))
    steps.push({ chance: yesStakeShare(yesTotal, noTotal), label: "Current pool", at: null });

  const head = (
    <div className="odds-head">
      <h4 id={titleId}>Yes stake share</h4>
      {steps.length > 0 && <b className="odds-now">{steps.at(-1)!.chance}%</b>}
    </div>
  );
  if (steps.length === 0)
    return (
      <div className="odds-chart" aria-labelledby={titleId}>
        {head}
        <p className="small muted odds-empty">The chart starts with the first stake.</p>
      </div>
    );

  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const n = steps.length;
  const x = (i: number) => PAD.left + (plotW * i) / n;
  const y = (c: number) => PAD.top + plotH * (1 - c / 100);
  let line = `M ${x(0)} ${y(steps[0]!.chance)}`;
  steps.forEach((s, i) => {
    if (i > 0) line += ` V ${y(s.chance)}`;
    line += ` H ${x(i + 1)}`;
  });
  const area = `${line} V ${y(0)} H ${x(0)} Z`;
  const first = steps[0]!;
  const end = steps.at(-1)!;
  const showDots = n <= 30;
  const pick = (clientX: number) => {
    const r = wrap.current?.getBoundingClientRect();
    if (!r || plotW <= 0) return;
    setActive(Math.min(n - 1, Math.max(0, Math.floor(((clientX - r.left - PAD.left) / plotW) * n))));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const cur = active ?? n - 1;
    setActive(e.key === "Home" ? 0 : e.key === "End" ? n - 1 : Math.min(n - 1, Math.max(0, cur + (e.key === "ArrowRight" ? 1 : -1))));
  };
  const a = active === null ? null : steps[active]!;
  const ax = active === null ? 0 : (x(active) + x(active + 1)) / 2;
  const summary = `Yes stake share after each of ${history.length} stake${history.length === 1 ? "" : "s"}: ${first.chance}% after the first, ${end.chance}% now.`;

  return (
    <div className="odds-chart">
      {head}
      <div
        ref={wrap}
        className="odds-plot"
        tabIndex={0}
        role="img"
        aria-label={summary}
        aria-describedby={titleId}
        onPointerMove={(e: PointerEvent) => pick(e.clientX)}
        onPointerDown={(e: PointerEvent) => pick(e.clientX)}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        {width > 0 && (
          <svg width={width} height={H} aria-hidden="true">
            <defs>
              <linearGradient id={`${titleId}-fill`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--yes)" stopOpacity="0.22" />
                <stop offset="1" stopColor="var(--yes)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 50, 100].map((c) => (
              <g key={c} className={c === 50 ? "odds-grid mid" : "odds-grid"}>
                <line x1={PAD.left} x2={PAD.left + plotW} y1={y(c)} y2={y(c)} />
                <text x={width - 4} y={y(c) + 4} textAnchor="end">{c}%</text>
              </g>
            ))}
            <path d={area} fill={`url(#${titleId}-fill)`} />
            <path d={line} className="odds-line" />
            {showDots && steps.map((s, i) => <circle key={i} className="odds-dot" cx={x(i)} cy={y(s.chance)} r={3} />)}
            {a && (
              <>
                <line className="odds-cross" x1={ax} x2={ax} y1={PAD.top} y2={PAD.top + plotH} />
                <circle className="odds-dot active" cx={ax} cy={y(a.chance)} r={5} />
              </>
            )}
            <circle className="odds-dot end" cx={x(n)} cy={y(end.chance)} r={4.5} />
            <text className="odds-axis" x={PAD.left} y={H - 6}>{first.at ? when(first.at) : ""}</text>
            <text className="odds-axis" x={PAD.left + plotW} y={H - 6} textAnchor="end">Now</text>
          </svg>
        )}
        {a && (
          <div className="odds-tip" style={{ left: Math.min(Math.max(ax, 70), Math.max(70, width - 70)) }} role="status">
            <b>{a.chance}% Yes</b>
            <span>{a.label}</span>
            {a.at && <span className="muted">{when(a.at)}</span>}
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>Yes stake share after each stake</caption>
        <thead>
          <tr><th>Stake</th><th>Time</th><th>Yes stake share</th></tr>
        </thead>
        <tbody>
          {steps.map((s, i) => (
            <tr key={i}><td>{s.label}</td><td>{s.at ? when(s.at) : "Now"}</td><td>{s.chance}%</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
