import type { Metadata } from "next";
import { SledgeLogo } from "../../../features/rally-logo";
import { money } from "../../../lib/actions";
import "../../matchday.css";
import { publicPool } from "../../../lib/backend";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ address: string }> };

async function load(address: string) {
  return publicPool(address);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address } = await params;
  const pool = await load(address);
  const title = pool ? pool.question : "Sledge pool";
  return {
    title: `${title} · Sledge`,
    description: "Back Yes or No with your friends. Winners split the losing side, settled on Solana.",
    openGraph: { title, images: [`/api/og/pool/${address}`] },
    twitter: { card: "summary_large_image", title, images: [`/api/og/pool/${address}`] },
  };
}

/** Public landing for a shared pool link (Blink clients use /actions.json instead). */
export default async function PoolPage({ params }: Props) {
  const { address } = await params;
  const pool = await load(address);
  const yes = BigInt(pool?.yesTotal ?? "0");
  const no = BigInt(pool?.noTotal ?? "0");
  const total = yes + no;
  const pct = total === 0n ? 50 : Number((yes * 100n) / total);
  return (
    <main className="pool-landing">
      <div className="pool-landing-card">
        <a className="pool-landing-brand" href="/" aria-label="Sledge home"><SledgeLogo /></a>
        {pool ? (
          <>
            <h1>{pool.question}</h1>
            <div className="sledge-bar large" aria-label={`Yes ${pct}%`}>
              <span style={{ width: `${pct}%` }} />
            </div>
            <div className="spread">
              <b className="yes">YES {money(yes, 0)}</b>
              <span className="muted small">{pool.yesPeople + pool.noPeople} in · no house</span>
              <b className="no">NO {money(no, 0)}</b>
            </div>
            {pool.status==="open"&&<div className="entry-sides"><a className="entry-side yes" href={`/app#pool=${address}&side=yes`}><b>Back Yes</b><small>Review before staking</small></a><a className="entry-side no" href={`/app#pool=${address}&side=no`}><b>Back No</b><small>Review before staking</small></a></div>}
            <div className="actions">
              <a className="button primary" href={`/app#pool=${address}`}>
                Open in Sledge
              </a>
            </div>
            <p className="muted small">
              This link opens as a Blink in clients that support Solana Actions. Use Sledge to view the pool in your browser.
            </p>
          </>
        ) : (
          <><h1>Private or unavailable pool</h1><p>Open the link with your group account to check access.</p><a className="button primary" href={"/app#pool="+encodeURIComponent(address)}>Open in Sledge</a></>
        )}
      </div>
    </main>
  );
}
