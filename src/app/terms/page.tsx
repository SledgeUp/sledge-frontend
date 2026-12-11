import type { Metadata } from "next";
import { LEGAL_CONTACT, LegalPage } from "../../features/legal-page";

export const metadata: Metadata = {
  title: "Terms of service · Sledge",
  description: "The rules for using Sledge on Solana devnet with test USDC.",
};

export default function Terms() {
  return (
    <LegalPage current="terms" title="Terms of service">
      <p className="legal-lede">
        Sledge is an experimental app on Solana devnet. Every stake uses test USDC, which has no monetary value and cannot be exchanged for
        money. By using Sledge you agree to these terms.
      </p>

      <h2>Who can use Sledge</h2>
      <p>You must be 18 or older and allowed to use an app like this where you live.</p>

      <h2>Test tokens only</h2>
      <ul>
        <li>Sledge runs on Solana devnet. Test USDC from the faucet has no value, and winning it is not a prize.</li>
        <li>Devnet can be reset or go down, and test balances or records may be lost.</li>
        <li>Sledge does not hold your funds. Test tokens stay in your own wallet until you stake them in an on-chain pool or ticket.</li>
      </ul>

      <h2>Pools, tickets and results</h2>
      <ul>
        <li>The creator of a pool or ticket sets its question, rules and closing time, and proposes the result unless the pool resolves automatically from official data.</li>
        <li>Participants can object during the objection window. Disputed pools go to a Sledge arbiter, whose decision is final.</li>
        <li>Pools that end void, or with stakes on only one side, refund stakes.</li>
        <li>Transactions you sign on Solana cannot be reversed.</li>
      </ul>

      <h2>Your conduct</h2>
      <ul>
        <li>Don’t harass people, post illegal content, impersonate others or try to manipulate results.</li>
        <li>When you go live, stream only yourself or content you have the right to share. Don’t restream match footage or other copyrighted video.</li>
        <li>Don’t attack, overload or try to get around the limits of the app, the API or the faucet.</li>
      </ul>
      <p>Hosts and Sledge can remove messages and people from streams and groups, and we may suspend accounts that break these rules.</p>

      <h2>Your content</h2>
      <p>
        You keep ownership of what you post. You let Sledge store and show it to the people it is shared with so the app can work.
      </p>

      <h2>No warranty</h2>
      <p>
        Sledge is provided as is, without any warranty. It is not financial advice. To the extent the law allows, we are not liable for lost
        test tokens, lost data or interruptions.
      </p>

      <h2>Changes and contact</h2>
      <p>
        We may update these terms and will change the date above when we do. Our <a href="/privacy">privacy policy</a> explains how we handle
        your data. Questions: <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>.
      </p>
    </LegalPage>
  );
}
