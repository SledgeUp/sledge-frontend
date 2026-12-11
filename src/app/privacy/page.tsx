import type { Metadata } from "next";
import { LEGAL_CONTACT, LegalPage } from "../../features/legal-page";

export const metadata: Metadata = {
  title: "Privacy policy · Sledge",
  description: "What Sledge collects, why, who processes it and the choices you have.",
};

export default function Privacy() {
  return (
    <LegalPage current="privacy" title="Privacy policy">
      <p className="legal-lede">
        Sledge is a social prediction app run by the Sledge team on Solana devnet with test USDC. We collect only what we need to run your
        groups, pools and tickets. We don’t sell your data or show ads.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Sign-in details.</b> If you sign in with a Solana wallet, your public wallet address and the message you signed. If you sign in with Google, the name, email address and profile picture Google shares with us.</li>
        <li><b>Your profile.</b> Display name and, if you add them, a username and profile photo, plus your settings: preferred wallet, reminders, spending limit and cooling-off period.</li>
        <li><b>What you do in Sledge.</b> Groups you create or join, invites, chat messages and reactions, pools and tickets you create, stakes, result proposals, objections, and support requests or reports you send.</li>
        <li><b>Session and security data.</b> The sign-in sessions our server sees (kept for 30 days, with a short device label), and your IP address, used briefly to limit abuse. Our hosting provider keeps standard request logs.</li>
        <li><b>Optional analytics.</b> Only if you turn it on: counts of product events such as “group created” or “invite accepted”. It is off unless you opt in.</li>
      </ul>

      <h2>What is public on Solana</h2>
      <p>
        Stakes, tickets, results and payouts are recorded on the Solana devnet blockchain together with your wallet address. Anyone can read
        them, and nobody, including us, can change or delete them. Your name and email are never written on-chain.
      </p>

      <h2>Who can see what</h2>
      <ul>
        <li>Members of a group see your display name, username and photo, your messages and your activity in that group.</li>
        <li>Public groups, public pools and live streams can be viewed by anyone, including people who are not signed in.</li>
        <li>Live video is relayed in real time and is not recorded by Sledge. Stream chat is stored with the group.</li>
      </ul>

      <h2>How we use it</h2>
      <p>
        To sign you in, run groups and chat, create and settle pools and tickets, pay network fees for you, send test USDC from the faucet,
        enforce your spending limit and cooling-off period, prevent abuse and answer support requests.
      </p>

      <h2>Services we rely on</h2>
      <ul>
        <li><b>Supabase</b>: sign-in and our database (United States).</li>
        <li><b>Vercel</b>: hosting for the website and API.</li>
        <li><b>LiveKit</b>: real-time video for live streams.</li>
        <li><b>Helius</b> and the Solana network: reading and sending devnet transactions.</li>
        <li><b>Google</b>: only if you choose Google sign-in.</li>
        <li><b>YouTube</b>: videos that groups link are embedded in privacy-enhanced mode. YouTube’s own policy applies once you press play.</li>
        <li><b>football-data.org</b> and <b>CricketData</b>: match results for auto-resolved pools. We send them no personal data.</li>
      </ul>

      <h2>Your choices</h2>
      <ul>
        <li>Download a copy of your data, and turn analytics on or off, under <b>Account → Privacy &amp; data</b> in the app.</li>
        <li>Sign out other sessions from your Account.</li>
        <li>Ask us to delete your account from the same place. We review each request, then remove your profile and personal details. We keep what is needed to settle or refund pools you took part in, and on-chain records cannot be removed.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        For as long as your account is open, or until you ask us to delete it. Sledge is a devnet project, so test data may also be reset.
      </p>

      <h2>Children</h2>
      <p>Sledge is not intended for anyone under 18.</p>

      <h2>Changes and contact</h2>
      <p>
        If this policy changes, we update this page and the date above. Questions or requests: <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>.
      </p>
    </LegalPage>
  );
}
