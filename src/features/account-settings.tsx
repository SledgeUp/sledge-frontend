"use client";

import { useState, type FormEvent } from "react";
import type { Profile, WalletLink } from "@vertigo/consumer-contracts";
import { CareAccount } from "./care";
import { InterfaceIcon } from "./interface-icon";

export type AccountSection = "profile" | "wallets" | "preferences" | "support" | "operator";

const sections = [
  { id: "profile", name: "Profile", icon: "account" },
  { id: "wallets", name: "Wallets", icon: "picks" },
  { id: "preferences", name: "Privacy & preferences", icon: "settings" },
  { id: "support", name: "Support", icon: "groups" },
] as const;

function WalletRow({ wallet, busy, onUnlink }: { wallet: WalletLink; busy: boolean; onUnlink: () => void }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const network = wallet.namespace === "solana" ? `Solana ${wallet.network}` : `EVM · ${wallet.network}`;
  return (
    <div className="account-wallet-row">
      <div className="account-wallet-symbol" aria-hidden="true">{wallet.namespace === "solana" ? "◎" : "◇"}</div>
      <div className="account-wallet-info">
        <span className="account-wallet-network">{network} <small>Linked</small></span>
        <code title={wallet.address}>{wallet.address}</code>
        {copyError && <span className="small muted">Copy failed. Select the address to copy it.</span>}
      </div>
      <div className="account-wallet-actions">
        <button type="button" className="button small" onClick={async () => {
          try {
            await navigator.clipboard.writeText(wallet.address);
            setCopied(true);
            setCopyError(false);
          } catch {
            setCopyError(true);
          }
        }}>{copied ? "Copied" : "Copy"}</button>
        <button type="button" className="button small ghost" disabled={busy} onClick={onUnlink}>Unlink</button>
      </div>
    </div>
  );
}

export function AccountSettings({ profile, wallets, busy, walletsLoading, walletsError, onSave, onLink, onUnlink, onRetry, onSignOut }: {
  profile: Profile;
  wallets: WalletLink[];
  busy: boolean;
  walletsLoading: boolean;
  walletsError: string;
  onSave: (name: string) => void;
  onLink: () => void;
  onUnlink: (id: string) => void;
  onRetry: () => void;
  onSignOut: () => void;
}) {
  const [section, setSection] = useState<AccountSection>("profile");
  const [operator, setOperator] = useState(false);
  const [name, setName] = useState(profile.displayName);
  const [unlink, setUnlink] = useState<string | null>(null);
  const initials = profile.displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const nav = operator ? [...sections, { id: "operator" as const, name: "Operator tools", icon: "settings" as const }] : sections;
  const chosen = section === "operator" && !operator ? "profile" : section;
  function save(event: FormEvent) {
    event.preventDefault();
    onSave(name.trim());
  }
  return (
    <div className="account-page">
      <header className="account-intro">
        <div><h1>Account</h1><p>Manage your Sledge profile, wallets and preferences.</p></div>
        <button type="button" className="button ghost" disabled={busy} onClick={onSignOut}>Sign out</button>
      </header>
      <div className="account-layout">
        <aside className="account-nav" aria-label="Account settings">
          <div className="account-avatar-row">
            <div className="account-avatar" aria-hidden="true">{initials || "S"}</div>
            <div><strong>{profile.displayName}</strong><span>Personal account</span></div>
          </div>
          <nav className="account-menu" aria-label="Settings sections">
            {nav.map(item => (
              <button key={item.id} type="button" aria-pressed={chosen === item.id}
                onClick={() => setSection(item.id)}><InterfaceIcon name={item.icon} /><span>{item.name}</span></button>
            ))}
          </nav>
        </aside>
        <div className="account-content">
          {chosen === "profile" && (
            <section className="account-section">
              <h2>Profile</h2>
              <p className="muted">The name your friends see in groups, chat and predictions.</p>
              <form className="account-form" onSubmit={save}>
                <label className="field"><span>Display name</span>
                  <input name="name" value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={80} />
                </label>
                <button className="button primary" disabled={busy || name.trim().length < 2 || name.trim() === profile.displayName}>Save changes</button>
              </form>
              <div className="account-shortcuts">
                <button type="button" onClick={() => setSection("wallets")}>
                  <span><b>Funding wallets</b><small>{walletsLoading ? "Checking wallets…" : walletsError ? "Wallet status unavailable" : `${wallets.length} linked ${wallets.length === 1 ? "wallet" : "wallets"}`}</small></span>
                  <InterfaceIcon name="chevron" />
                </button>
                <button type="button" onClick={() => setSection("preferences")}>
                  <span><b>Privacy & preferences</b><small>Notifications, personal data and account recovery</small></span>
                  <InterfaceIcon name="chevron" />
                </button>
              </div>
            </section>
          )}
          {chosen === "wallets" && (
            <section className="account-section">
              <header className="account-section-header">
                <div><h2>Wallets</h2><p className="muted">Link a wallet to fund and receive predictions. Linking verifies ownership.</p></div>
                <button type="button" className="button primary" disabled={busy} onClick={onLink}><InterfaceIcon name="plus" />Link wallet</button>
              </header>
              {walletsError && <div className="account-feedback" role="alert"><span>{walletsError}</span><button type="button" className="button small" onClick={onRetry}>Retry</button></div>}
              {walletsLoading && <p className="muted" role="status">Loading linked wallets…</p>}
              {!walletsLoading && !walletsError && !wallets.length && <div className="account-wallet-empty"><InterfaceIcon name="picks" /><b>No funding wallet linked</b><span>Connect a supported wallet when you’re ready to make your first funded prediction.</span></div>}
              {wallets.map(wallet => <WalletRow key={wallet.id} wallet={wallet} busy={busy} onUnlink={() => setUnlink(wallet.id)} />)}
              {unlink && <div className="account-feedback"><span>Unlink this wallet from your Sledge account?</span><button type="button" className="button small" onClick={() => setUnlink(null)}>Cancel</button><button type="button" className="button small danger" disabled={busy} onClick={() => { onUnlink(unlink); setUnlink(null); }}>Unlink wallet</button></div>}
              <p className="account-wallet-note">Network fees are currently covered by Sledge on Solana devnet.</p>
            </section>
          )}
          <CareAccount profile={profile} section={chosen} onOperatorChange={setOperator} />
        </div>
      </div>
    </div>
  );
}
