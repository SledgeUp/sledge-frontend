"use client";

import { SledgeLogo } from "./rally-logo";
import { useState } from "react";
import { rally, rallyMarkPath, rallyWordmarkPaths } from "../lib/rally";
import "../app/community.css";

export type ShareCardContent = {
  title: string;
  label: string;
  note: string;
  href: string;
  pick?: "yes" | "no";
  picks?: ("yes" | "no")[];
  result?: "yes" | "no" | "void";
  finalized?: boolean;
  details?: string[];
};

function cardBadges(card: ShareCardContent, showPick: boolean) {
  return [
    ...(showPick && card.pick
      ? [{ text: "My call: " + card.pick.toUpperCase(), value: card.pick }]
      : []),
    ...(showPick && card.picks
      ? card.picks.map((pick, i) => ({
          text: i + 1 + " " + pick.toUpperCase(),
          value: pick,
        }))
      : []),
    ...(card.result
      ? [
          {
            text: "Final result: " + card.result.toUpperCase(),
            value: card.result,
          },
        ]
      : []),
  ];
}

function drawCard(card: ShareCardContent, showPick: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 800;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image export is unavailable.");
  ctx.fillStyle = rally.navy;
  ctx.fillRect(0, 0, 1200, 800);
  ctx.save();
  ctx.translate(56, 56);
  ctx.scale(0.52, 0.52);
  ctx.fillStyle = rally.signal;
  ctx.fill(new Path2D(rallyMarkPath));
  ctx.translate(116, 0);
  ctx.transform(1, 0, -0.18, 1, 18, 0);
  ctx.fillStyle = rally.chalk;
  for (const { x, path } of rallyWordmarkPaths) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.fill(new Path2D(path), "evenodd");
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = "#b8c2d1";
  ctx.font = "26px sans-serif";
  ctx.fillText(card.label, 56, 166);
  // Wrap at word boundaries and split very long tokens; resize for longer market titles.
  const text = card.title.trim();
  function linesAt(size: number) {
    ctx!.font = "bold " + size + "px sans-serif";
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (ctx!.measureText(next).width <= 1088) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of Array.from(word)) {
        if (ctx!.measureText(line + char).width > 1088) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    if (line) lines.push(line);
    return lines;
  }
  let size = 65,
    lines = linesAt(size);
  while (lines.length * size * 1.16 > (card.details?.length ? 210 : 280) && size > 28) {
    size -= 3;
    lines = linesAt(size);
  }
  ctx.fillStyle = rally.chalk;
  ctx.font = "bold " + size + "px sans-serif";
  lines.forEach((line, i) => ctx.fillText(line, 56, 238 + i * size * 1.16));
  if(card.details?.length){
    ctx.font="31px sans-serif";
    ctx.fillStyle=rally.chalk;
    card.details.slice(0,3).forEach((detail,i)=>{
      let text=detail;
      if(ctx.measureText(text).width>1088){
        while(text.length>1&&ctx.measureText(text+"…").width>1088)text=text.slice(0,-1);
        text+="…";
      }
      ctx.fillText(text,56,495+i*47);
    });
  }
  const badges = cardBadges(card, showPick);
  let x = 56,
    y = badges.length > 5 ? 546 : 574;
  for (const badge of badges) {
    const compact = badges.length > 5;
    ctx.font = "bold " + (compact ? 24 : 30) + "px sans-serif";
    const w = ctx.measureText(badge.text).width + 36;
    if (x + w > 1144) {
      x = 56;
      y += 56;
    }
    ctx.fillStyle =
      badge.value === "yes"
        ? "#153e30"
        : badge.value === "no"
          ? "#432620"
          : "#2d3950";
    ctx.fillRect(x, y, w, compact ? 46 : 62);
    ctx.fillStyle =
      badge.value === "yes"
        ? "#97e3c2"
        : badge.value === "no"
          ? "#ffaca4"
          : rally.chalk;
    ctx.fillText(badge.text, x + 18, y + (compact ? 31 : 40));
    x += w + 12;
  }
  ctx.fillStyle = "#b8c2d1";
  ctx.fillRect(56, 672, 1088, 1);
  ctx.font = "26px sans-serif";
  ctx.fillText(card.note, 56, 728, 1088);
  ctx.fillStyle = rally.chalk;
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(
    "Open on Sledge · " + new URL(card.href, location.origin).host,
    56,
    767,
    1088,
  );
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Couldn't export the card.")),
      "image/png",
    ),
  );
}
export function ShareCard({ card }: { card: ShareCardContent }) {
  return <Preview key={JSON.stringify(card)} original={card}/>;
}

function Preview({original}:{original:ShareCardContent}){
  const [details,setDetails]=useState(false);
  const card:ShareCardContent=details?original:{href:original.href,title:"Predict with your people.",label:"Sledge",note:"Open in Sledge to see the details.",pick:original.pick,picks:original.picks,finalized:original.finalized};
  const [include, setInclude] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const link = () => new URL(card.href, location.origin).href;
  const message = () =>
    [
      card.title,
      card.note,
      ...(card.details??[]),
      ...cardBadges(card, include).map((b) => b.text),
      link(),
    ]
      .filter(Boolean)
      .join("\n");
  const save = async (nativeShare = false) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const blob = await drawCard(card, include);
      const file = new File([blob], "sledge-prediction.png", {
        type: "image/png",
      });
      if (nativeShare && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: message() });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        document.body.append(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setNotice("Card saved. Copy the link to share it with friends.");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setError(e instanceof Error ? e.message : "Couldn't share the card.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="share-card">
      <summary>
        Share {original.details ? "recap" : original.result || original.finalized ? "result" : "prediction"} card
      </summary>
      <div className="share-card-preview">
        <div className="share-card-brand"><SledgeLogo/></div>
        <small>{card.label}</small>
        <strong>{card.title}</strong>
        <div className="chips">
          {cardBadges(card, include).map((badge) => (
            <span className={"chip " + badge.value} key={badge.text}>
              {badge.text}
            </span>
          ))}
        </div>
        {!!card.details?.length&&<ul>{card.details.map((line,i)=><li key={i}>{line}</li>)}</ul>}
        <small>{card.note}</small>
      </div>
      <label className="market-review"><input type="checkbox" checked={details} onChange={e=>setDetails(e.target.checked)}/>Include question and group details in the export</label>
      <small>Anyone who receives an image can see its contents. Group access still applies to links.</small>
      {card.pick || card.picks?.length ? (
        <label className="market-review">
          <input
            type="checkbox"
            checked={include}
            onChange={(e) => setInclude(e.target.checked)}
          />
          <span>
            {card.picks?.length
              ? "Include my ticket picks"
              : "Include my pick in the card"}
          </span>
        </label>
      ) : null}
      <p className="small muted">
        Review the card before sharing. Anyone you share it with can see its
        contents; group access still follows your group’s permissions.
      </p>
      <div className="actions">
        <button
          className="button small"
          disabled={busy}
          onClick={() => void save()}
        >
          Save image
        </button>
        {typeof navigator !== "undefined" &&
          typeof navigator.share === "function" && (
            <button
              className="button small"
              disabled={busy}
              onClick={() => void save(true)}
            >
              Share image
            </button>
          )}
        <button
          className="button small"
          onClick={async () => {
            setError("");
            try {
              await navigator.clipboard.writeText(message());
              setNotice("Share text copied.");
            } catch {
              setError(
                "Clipboard access failed. Copy the link from the field below.",
              );
            }
          }}
        >
          Copy share text
        </button>
      </div>
      <input
        className="share-card-url"
        aria-label="Share link"
        readOnly
        value={typeof window !== "undefined" ? link() : card.href}
        onFocus={(e) => e.target.select()}
      />
      {error && (
        <p role="alert" className="small muted">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="small muted">
          {notice}
        </p>
      )}
    </details>
  );
}
