"use client";
// A live scorecard sent by the stream host as LiveKit data ({ type: "score", ... }). Only messages from
// the participant publishing video (the host) are accepted, and every field is checked and capped.

export type LiveScore = {
  title: string;
  subtitle?: string;
  team: string;
  label?: string;
  score: string;
  overs?: string;
  status?: string;
  batters: { name: string; runs: number; balls: number; striker: boolean }[];
  bowler?: { name: string; figures: string };
  over?: { label: string; balls: string[] };
  last?: string;
  event?: "FOUR" | "SIX" | "WICKET";
  replay: boolean;
  source?: string;
};

const str = (v: unknown, max = 120) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 10_000 ? Math.floor(v) : 0);

export function parseScore(msg: Record<string, unknown>): LiveScore | null {
  const title = str(msg.title), team = str(msg.team, 40), score = str(msg.score, 16);
  if (!title || !team || !score) return null;
  const batters = (Array.isArray(msg.batters) ? msg.batters : []).slice(0, 2).flatMap((b) => {
    const o = (b ?? {}) as Record<string, unknown>;
    const name = str(o.name, 40);
    return name ? [{ name, runs: num(o.runs), balls: num(o.balls), striker: o.striker === true }] : [];
  });
  const bw = (msg.bowler ?? null) as Record<string, unknown> | null;
  const ov = (msg.over ?? null) as Record<string, unknown> | null;
  const balls = ov && Array.isArray(ov.balls) ? ov.balls.slice(-10).flatMap((x) => (str(x, 4) ? [str(x, 4)!] : [])) : [];
  const event = msg.event === "FOUR" || msg.event === "SIX" || msg.event === "WICKET" ? msg.event : undefined;
  return {
    title,
    subtitle: str(msg.subtitle),
    team,
    label: str(msg.label, 40),
    score,
    overs: str(msg.overs, 8),
    status: str(msg.status),
    batters,
    bowler: bw && str(bw.name, 40) ? { name: str(bw.name, 40)!, figures: str(bw.figures, 16) ?? "" } : undefined,
    over: ov && str(ov.label, 20) ? { label: str(ov.label, 20)!, balls } : undefined,
    last: str(msg.last, 160),
    event,
    replay: msg.replay === true,
    source: str(msg.source),
  };
}

const ballClass = (b: string) => (b === "W" ? "w" : b === "6" ? "six" : b === "4" ? "four" : /wd|nb/.test(b) ? "extra" : b === "•" ? "dot" : "");

export function LiveScorecard({ score, live, viewers }: { score: LiveScore; live: boolean; viewers: number }) {
  return (
    <section className="live-score" aria-label={`Live score: ${score.team} ${score.score}${score.overs ? ` after ${score.overs} overs` : ""}`}>
      <div className="live-score-top">
        {live ? <span className="live-badge">LIVE</span> : <span className="chip">Ended</span>}
        {score.replay && <span className="chip">Replay</span>}
        <span className="small muted">👀 {viewers} watching</span>
      </div>
      <div>
        <p className="live-score-title">{score.title}</p>
        {score.subtitle && <p className="small muted">{score.subtitle}</p>}
      </div>
      <div className="live-score-main">
        <p className="small muted">
          {score.team}
          {score.label ? ` · ${score.label}` : ""}
        </p>
        <p className="live-score-runs">
          <b>{score.score}</b>
          {score.overs && <span>({score.overs})</span>}
        </p>
        {score.status && <p className="live-score-status">{score.status}</p>}
      </div>
      {score.batters.length > 0 && (
        <table className="live-score-bat">
          <tbody>
            {score.batters.map((b) => (
              <tr key={b.name}>
                <td>
                  {b.name}
                  {b.striker ? " *" : ""}
                </td>
                <td>
                  <b>{b.runs}</b> <span className="muted">({b.balls})</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(score.bowler || score.over) && (
        <div className="live-score-over">
          <p className="small">
            {score.over && <span className="muted">{score.over.label} · </span>}
            {score.bowler && (
              <>
                <b>{score.bowler.name}</b> {score.bowler.figures}
              </>
            )}
          </p>
          {score.over && score.over.balls.length > 0 && (
            <div className="live-score-balls" aria-label={`This over: ${score.over.balls.join(", ")}`}>
              {score.over.balls.map((b, i) => (
                <span key={i} className={"ball " + ballClass(b)}>
                  {b}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {score.last && (
        <p className="live-score-last">
          {score.event && <span className={"ball " + ballClass(score.event === "WICKET" ? "W" : score.event === "SIX" ? "6" : "4")}>{score.event}</span>}
          {score.last}
        </p>
      )}
      {score.source && <p className="live-score-source">{score.source}</p>}
    </section>
  );
}
