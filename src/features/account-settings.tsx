"use client";

import { sessionClient } from "../lib/session-client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  request,
  type Profile,
  type WalletLink,
} from "@vertigo/consumer-contracts";
import { CareAccount } from "./care";
import { InterfaceIcon } from "./interface-icon";
import { browserAuth, googleProviderEnabled } from "../lib/auth-browser";

export type AccountSection =
  | "overview"
  | "profile"
  | "wallets"
  | "transactions"
  | "security"
  | "notifications"
  | "limits"
  | "performance"
  | "referrals"
  | "preferences"
  | "support"
  | "operator";
type AlertKind = "matchReminders" | "coownerInvites" | "results" | "payouts";
type Details = {
  username: string | null;
  avatar: string | null;
  preferredWallet: string | null;
  dailyLimit: string | null;
  coolingUntil: string | null;
  memberSince: string;
  referralCode: string;
  notificationsEnabled: boolean;
  authorizedToday: string;
  referred: boolean;
  activityReminders: boolean;
  referrals: { createdAt: string }[];
  sessions: {
    id: string;
    device: string;
    lastSeen: string;
    revokedAt: string | null;
    current: boolean;
  }[];
} & Record<AlertKind, boolean>;
type Portfolio = {
  network: string;
  available: string;
  active: string;
  pending: string;
  unavailable: number;
  withdrawnWallets: number;
  awaitingScoring: number;
  wallets: { id: string; address: string; balance: string }[];
  performance: {
    correct: number;
    total: number;
    wins: number;
    decisions: number;
    streak: number;
    categories: { name: string; correct: number; total: number }[];
  };
  shared: {
    entry: string;
    title: string;
    owners: number;
    share: string;
    status: string;
    link: string;
  }[];
  reminders: { kind: AlertKind; text: string; link: string }[];
};
type History = {
  transactions: {
    id: string;
    wallet: string;
    kind: string;
    amount: string;
    at: number | null;
    link: string;
  }[];
  limitPerWallet: number;
  unavailable?: number;
};
type Identity = {
  id: string;
  provider: string;
  identity_data?: Record<string, unknown>;
};
const sections = [
  {
    label: "Account",
    items: [
      { id: "overview", name: "Overview", icon: "account" },
      { id: "profile", name: "Profile", icon: "edit" },
      { id: "wallets", name: "Wallets", icon: "picks" },
      { id: "transactions", name: "Transactions", icon: "clock" },
      { id: "security", name: "Sign-in & security", icon: "settings" },
    ],
  },
  {
    label: "Your experience",
    items: [
      { id: "performance", name: "Performance", icon: "explore" },
      { id: "notifications", name: "Notifications", icon: "activity" },
      { id: "limits", name: "Play controls", icon: "clock" },
      { id: "referrals", name: "Referrals", icon: "invite" },
    ],
  },
  {
    label: "Help & privacy",
    items: [
      { id: "preferences", name: "Privacy & data", icon: "settings" },
      { id: "support", name: "Support", icon: "groups" },
    ],
  },
] as const;
const notificationOptions = [
  [
    "matchReminders",
    "Matchday and closing reminders",
    "Upcoming matchdays and pools you follow or backed.",
  ],
  [
    "coownerInvites",
    "Co-owner invitations",
    "Shared tickets waiting for your contribution.",
  ],
  ["results", "Results", "Final results for your recent predictions."],
  [
    "payouts",
    "Payout updates",
    "Payout and refund updates for your predictions.",
  ],
  [
    "activityReminders",
    "Activity reminders",
    "See when you are approaching your spending limit.",
  ],
] as const;
const errText = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Try again.";
const date = (s: string | number) =>
  new Date(typeof s === "number" ? s * 1000 : s).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const dateTime = (s: string | number) =>
  new Date(typeof s === "number" ? s * 1000 : s).toLocaleString();
const short = (s: string) => s.slice(0, 5) + "…" + s.slice(-4);
function money(s: string | undefined) {
  if (s === undefined) return "—";
  const v = BigInt(s),
    n = v < 0n ? -v : v;
  return (
    (v < 0n ? "−" : "") +
    (n / 1000000n).toLocaleString() +
    "." +
    (n % 1000000n).toString().padStart(6, "0").replace(/0+$/, "").padEnd(2, "0")
  );
}
function minor(s: string) {
  const match = /^(\d{1,9})(?:\.(\d{1,6}))?$/.exec(s.trim());
  if (!match)
    throw new Error("Enter a test USDC amount with up to six decimal places.");
  return (
    BigInt(match[1]!) * 1000000n +
    BigInt((match[2] ?? "").padEnd(6, "0"))
  ).toString();
}
const decimal = (s: string) => {
  const n = BigInt(s);
  return (
    String(n / 1000000n) +
    "." +
    (n % 1000000n).toString().padStart(6, "0").replace(/0+$/, "").padEnd(2, "0")
  );
};
function percent(a: number, b: number) {
  return b ? Math.round((a / b) * 100) + "%" : "—";
}
function Empty({ children }: { children: ReactNode }) {
  return <div className="account-empty">{children}</div>;
}
function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail?: string;
}) {
  return (
    <div className="account-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}
function Section({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="account-section">
      <header className="account-section-header">
        <div>
          <h2>{title}</h2>
          {description && <p className="muted">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
function Feedback({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <div className="account-feedback" role="alert">
      <span>{error}</span>
      {retry && (
        <button type="button" className="button small" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}
function CopyButton({
  value,
  label = "Copy",
}: {
  value: string;
  label?: string;
}) {
  const [text, setText] = useState(label);
  return (
    <button
      type="button"
      className="button small"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setText("Copied");
        } catch {
          setText("Copy unavailable");
        }
      }}
    >
      {text}
    </button>
  );
}
async function avatarImage(file: File) {
  if (!file.type.startsWith("image/") || file.size > 10_000_000)
    throw new Error("Choose an image smaller than 10 MB.");
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const side = Math.min(img.width, img.height);
  canvas
    .getContext("2d")!
    .drawImage(
      img,
      (img.width - side) / 2,
      (img.height - side) / 2,
      side,
      side,
      0,
      0,
      128,
      128,
    );
  img.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}
function WalletRow({
  wallet,
  busy,
  onUnlink,
  preferred,
  onPrefer,
  balance,
}: {
  wallet: WalletLink;
  busy: boolean;
  onUnlink: () => void;
  preferred: boolean;
  onPrefer?: () => void;
  balance?: string;
}) {
  const network =
    wallet.namespace === "solana"
      ? "Solana " + wallet.network
      : "EVM · " + wallet.network;
  return (
    <div className="account-wallet-row">
      <div className="account-wallet-symbol" aria-hidden="true">
        {wallet.namespace === "solana" ? "◎" : "◇"}
      </div>
      <div className="account-wallet-info">
        <span className="account-wallet-network">
          {network} <small>{preferred ? "Preferred" : "Linked"}</small>
        </span>
        <code title={wallet.address}>{wallet.address}</code>
        <span className="account-wallet-balance">
          {balance !== undefined
            ? money(balance) + " test USDC"
            : "Balance unavailable for this network"}
        </span>
      </div>
      <div className="account-wallet-actions">
        {onPrefer && !preferred && (
          <button
            type="button"
            className="button small"
            disabled={busy}
            onClick={onPrefer}
          >
            Set preferred
          </button>
        )}
        <CopyButton value={wallet.address} />
        <button
          type="button"
          className="button small ghost"
          disabled={busy}
          onClick={onUnlink}
        >
          Unlink
        </button>
      </div>
    </div>
  );
}

export function AccountSettings({
  profile,
  wallets,
  busy,
  walletsLoading,
  walletsError,
  onSave,
  onLink,
  onUnlink,
  onRetry,
  onSignOut,
}: {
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
  const [section, setSection] = useState<AccountSection>("overview"),
    [operator, setOperator] = useState(false),
    [name, setName] = useState(profile.displayName),
    [unlink, setUnlink] = useState<string | null>(null);
  const [details, setDetails] = useState<Details | null>(null),
    [detailsError, setDetailsError] = useState(""),
    [detailsLoading, setDetailsLoading] = useState(true);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null),
    [portfolioError, setPortfolioError] = useState(""),
    [portfolioLoading, setPortfolioLoading] = useState(true);
  const [history, setHistory] = useState<History | null>(null),
    [historyError, setHistoryError] = useState(""),
    [historyLoading, setHistoryLoading] = useState(false),
    [historyFilter, setHistoryFilter] = useState("All");
  const [username, setUsername] = useState(""),
    [limit, setLimit] = useState(""),
    [referral, setReferral] = useState("");
  const [saving, setSaving] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const [identities, setIdentities] = useState<Identity[] | null>(null),
    [identityError, setIdentityError] = useState(""),
    [google, setGoogle] = useState(false);
  const [confirmPause, setConfirmPause] = useState<1 | 7 | null>(null),
    [confirmSessions, setConfirmSessions] = useState(false);
  const initials = profile.displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  const refreshDetails = useCallback(async () => {
    setDetailsLoading(true);
    setDetailsError("");
    try {
      const d = await request<Details>("/account/details");
      setDetails(d);
      setUsername(d.username ?? "");
      setLimit(d.dailyLimit === null ? "" : decimal(d.dailyLimit));
    } catch (e) {
      setDetailsError(errText(e));
    } finally {
      setDetailsLoading(false);
    }
  }, []);
  const refreshPortfolio = useCallback(async () => {
    setPortfolioLoading(true);
    setPortfolioError("");
    try {
      setPortfolio(await request<Portfolio>("/account/portfolio"));
    } catch (e) {
      setPortfolio(null);
      setPortfolioError(errText(e));
    } finally {
      setPortfolioLoading(false);
    }
  }, []);
  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      setHistory(await request<History>("/account/transactions"));
    } catch (e) {
      setHistoryError(errText(e));
    } finally {
      setHistoryLoading(false);
    }
  }, []);
  const refreshIdentities = useCallback(async () => {
    setIdentityError("");
    try {
      const { data, error } = await browserAuth().auth.getUserIdentities();
      if (error) throw error;
      setIdentities(data.identities as Identity[]);
      setGoogle(await googleProviderEnabled());
    } catch (e) {
      setIdentityError(errText(e));
    }
  }, []);
  useEffect(() => {
    void refreshDetails();
  }, [refreshDetails]);
  const walletKey = wallets.map((w) => w.id).join(",");
  useEffect(() => {
    if (!walletsLoading) void refreshPortfolio();
  }, [walletKey, walletsLoading, refreshPortfolio]);
  useEffect(() => {
    if (section === "transactions") void refreshHistory();
    if (section === "security") void refreshIdentities();
    if (section === "notifications") void refreshDetails();
  }, [section, refreshHistory, refreshIdentities, refreshDetails, walletKey]);
  const run = async (fn: () => Promise<void>, success: string) => {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await fn();
      if (success) setMessage(success);
    } catch (e) {
      setError(errText(e));
    } finally {
      setSaving(false);
    }
  };
  const saveSettings = (
    change: Record<string, unknown>,
    success = "Changes saved.",
  ) =>
    run(async () => {
      setDetails(
        await request<Details>("/account/details", {
          method: "PATCH",
          body: JSON.stringify(change),
        }),
      );
    }, success);
  const chosen = section === "operator" && !operator ? "overview" : section;
  const select = (s: AccountSection) => {
    setSection(s);
    setError("");
    setMessage("");
    setConfirmPause(null);
    setConfirmSessions(false);
  };
  const profilePic = details?.avatar ? (
    <img src={details.avatar} alt="" width={48} height={48} />
  ) : (
    initials || "S"
  );
  const waitDetails = !details && (
    <>
      {detailsLoading ? (
        <p className="muted" role="status">
          Loading account settings…
        </p>
      ) : (
        <Feedback
          error={detailsError || "Account settings unavailable."}
          retry={() => void refreshDetails()}
        />
      )}
    </>
  );
  const waitPortfolio = portfolioError ? (
    <Feedback error={portfolioError} retry={() => void refreshPortfolio()} />
  ) : (
    !portfolio && (
      <p className="muted" role="status">
        {portfolioLoading
          ? "Reading confirmed Solana balances…"
          : "No portfolio data."}
      </p>
    )
  );
  const refLink =
    details && typeof window !== "undefined"
      ? location.origin + "/app#referral=" + details.referralCode
      : "";
  const perf = portfolio?.performance;
  const cooling =
    details?.coolingUntil && Date.parse(details.coolingUntil) > Date.now();
  return (
    <div className="account-page">
      <header className="account-intro">
        <div className="account-intro-identity">
          <div className="account-avatar" aria-hidden="true">
            {profilePic}
          </div>
          <div>
            <h1>Account</h1>
            <p>
              {profile.displayName}
              {details?.username && (
                <>
                  {" "}
                  · <span>@{details.username}</span>
                </>
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="button ghost"
          disabled={busy}
          onClick={onSignOut}
        >
          Sign out
        </button>
      </header>
      <div className="account-layout">
        <aside className="account-nav" aria-label="Account settings">
          <p className="account-nav-title">Settings</p>
          <nav className="account-menu" aria-label="Settings sections">
            {sections.map((group) => (
              <div className="account-nav-group" key={group.label}>
                <span>{group.label}</span>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={chosen === item.id}
                    onClick={() => select(item.id)}
                  >
                    <InterfaceIcon name={item.icon} />
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
            ))}
            {operator && (
              <button
                type="button"
                aria-pressed={chosen === "operator"}
                onClick={() => select("operator")}
              >
                <InterfaceIcon name="settings" />
                Operator tools
              </button>
            )}
          </nav>
          <label className="account-mobile-menu">
            <span>Settings section</span>
            <select
              aria-label="Account section"
              value={chosen}
              onChange={(e) => select(e.target.value as AccountSection)}
            >
              {sections.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </optgroup>
              ))}
              {operator && <option value="operator">Operator tools</option>}
            </select>
          </label>
        </aside>
        <div className="account-content" aria-label="Account content">
          {error && <Feedback error={error} />}
          {message && (
            <div className="account-feedback account-success" role="status">
              <span>{message}</span>
              <button
                className="button small ghost"
                onClick={() => setMessage("")}
              >
                Dismiss
              </button>
            </div>
          )}
          {chosen === "overview" && (
            <>
              <Section
                title="Portfolio"
                description="Live test USDC from your linked Solana wallets."
                action={
                  <button
                    className="button small"
                    disabled={portfolioLoading}
                    onClick={() => void refreshPortfolio()}
                  >
                    Refresh
                  </button>
                }
              >
                {waitPortfolio}
                <div className="account-balance">
                  <span>Available wallet balance</span>
                  <strong>
                    {money(portfolio?.available)} <small>test USDC</small>
                  </strong>
                  <div className="account-balance-actions">
                    <button
                      className="button primary"
                      onClick={() => select("wallets")}
                    >
                      Manage wallets
                    </button>
                    <button
                      className="button"
                      onClick={() => select("transactions")}
                    >
                      View transactions
                    </button>
                  </div>
                </div>
                <div className="account-stat-grid two">
                  <Stat
                    label="Active stakes"
                    value={money(portfolio?.active)}
                    detail="Not yet payable"
                  />
                  <Stat
                    label="Pending payouts"
                    value={money(portfolio?.pending)}
                    detail="Confirmed, not yet paid"
                  />
                </div>
                {portfolio?.awaitingScoring ? (
                  <p className="small muted">
                    Some tickets are still being scored.
                  </p>
                ) : null}
                {portfolio?.unavailable || portfolio?.withdrawnWallets ? (
                  <p className="small muted">
                    Some past positions or unlinked wallets are outside the
                    current balance totals. Review your receipts for details.
                  </p>
                ) : null}
              </Section>
              <Section
                title="Your activity"
                description="How your settled predictions have performed."
              >
                <div className="account-stat-grid three">
                  <Stat
                    label="Accuracy"
                    value={perf ? percent(perf.correct, perf.total) : "—"}
                  />
                  <Stat
                    label="Win rate"
                    value={perf ? percent(perf.wins, perf.decisions) : "—"}
                  />
                  <Stat
                    label="Shared tickets"
                    value={portfolio?.shared.length ?? "—"}
                  />
                </div>
                <button
                  className="button small"
                  onClick={() => select("performance")}
                >
                  See performance
                </button>
              </Section>
              {detailsError && (
                <Feedback
                  error={detailsError}
                  retry={() => void refreshDetails()}
                />
              )}
            </>
          )}
          {chosen === "profile" && (
            <Section
              title="Profile"
              description="Your display name, username and picture are visible to fellow group members."
            >
              <div className="account-profile-image">
                <div className="account-avatar">{profilePic}</div>
                <div>
                  <strong>{profile.displayName}</strong>
                  <p className="muted small">
                    {details?.memberSince
                      ? "Member since " + date(details.memberSince)
                      : "Sledge member"}
                  </p>
                  {details && (
                    <div className="account-inline">
                      <label className="button small account-upload">
                        Upload picture
                        <input
                          type="file"
                          accept="image/*"
                          disabled={saving}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file)
                              void run(async () => {
                                const avatar = await avatarImage(file);
                                setDetails(
                                  await request<Details>("/account/details", {
                                    method: "PATCH",
                                    body: JSON.stringify({ avatar }),
                                  }),
                                );
                              }, "Profile photo updated.");
                            e.target.value = "";
                          }}
                        />
                      </label>
                      {details.avatar && (
                        <button
                          className="button small ghost"
                          disabled={saving}
                          onClick={() => void saveSettings({ avatar: null })}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <form
                className="account-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  onSave(name.trim());
                }}
              >
                <label className="field">
                  <span>Display name</span>
                  <input
                    name="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={80}
                  />
                </label>
                <button
                  className="button primary"
                  disabled={
                    busy ||
                    name.trim().length < 2 ||
                    name.trim() === profile.displayName
                  }
                >
                  Save name
                </button>
              </form>
              {waitDetails}
              {details && (
                <form
                  className="account-form account-divided"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveSettings({
                      username: username.trim().toLowerCase() || null,
                    });
                  }}
                >
                  <label className="field">
                    <span>Username</span>
                    <input
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      pattern="[a-zA-Z0-9_]{3,24}"
                      maxLength={24}
                      placeholder="your_username"
                    />
                    <small className="muted">
                      3–24 letters, numbers or underscores. Leave blank to
                      remove.
                    </small>
                  </label>
                  <button
                    className="button primary"
                    disabled={
                      saving ||
                      username.toLowerCase() === (details.username ?? "")
                    }
                  >
                    Save username
                  </button>
                </form>
              )}
              <div className="account-divided">
                <h3>Achievements</h3>
                <div className="account-badges">
                  {portfolio &&
                  (portfolio.performance.total > 0 ||
                    portfolio.shared.length > 0) ? (
                    <>
                      {portfolio.performance.total > 0 && (
                        <span>✓ First settled prediction</span>
                      )}
                      {portfolio.shared.length > 0 && (
                        <span>◎ Team player</span>
                      )}
                    </>
                  ) : (
                    <span className="muted">No achievements yet.</span>
                  )}
                </div>
              </div>
              <div className="account-divided">
                <h3>Shared-ticket history</h3>
                {waitPortfolio}
                {portfolio?.shared.length ? (
                  portfolio.shared.map((t) => (
                    <a
                      className="account-list-row"
                      key={t.entry}
                      href={t.link}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <div>
                        <strong>{t.title}</strong>
                        <small>
                          {t.owners} owners · {t.status}
                        </small>
                      </div>
                      <span>{money(t.share)} test USDC ↗</span>
                    </a>
                  ))
                ) : (
                  <Empty>No shared tickets yet.</Empty>
                )}
              </div>
            </Section>
          )}
          {chosen === "wallets" && (
            <Section
              title="Wallets"
              description="Link verified wallets. Funds remain in your wallet."
              action={
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={onLink}
                >
                  <InterfaceIcon name="plus" />
                  Link wallet
                </button>
              }
            >
              {walletsError && (
                <Feedback error={walletsError} retry={onRetry} />
              )}
              {walletsLoading && (
                <p className="muted" role="status">
                  Loading linked wallets…
                </p>
              )}
              {waitPortfolio}
              {!walletsLoading && !walletsError && !wallets.length && (
                <Empty>
                  <b>No funding wallet linked</b>
                  <span>
                    Link a wallet when you're ready to fund predictions.
                  </span>
                </Empty>
              )}
              {wallets.map((w) => (
                <WalletRow
                  key={w.id}
                  wallet={w}
                  busy={busy || saving}
                  balance={
                    portfolio?.wallets.find((b) => b.id === w.id)?.balance
                  }
                  preferred={details?.preferredWallet === w.id}
                  onPrefer={
                    details
                      ? () =>
                          void saveSettings(
                            { preferredWallet: w.id },
                            "Preferred wallet saved.",
                          )
                      : undefined
                  }
                  onUnlink={() => setUnlink(w.id)}
                />
              ))}
              {unlink && (
                <div className="account-feedback">
                  <span>
                    Unlink this wallet? Existing on-chain payouts still go to
                    the original wallet.
                  </span>
                  <button
                    className="button small"
                    onClick={() => setUnlink(null)}
                  >
                    Cancel
                  </button>
                  <button
                    className="button small danger"
                    disabled={busy}
                    onClick={() => {
                      onUnlink(unlink);
                      setUnlink(null);
                    }}
                  >
                    Unlink wallet
                  </button>
                </div>
              )}
              <p className="account-wallet-note">
                Balances are the funding token in the associated token account
                on the displayed network. Your preferred wallet is a
                convenience; you still choose the actual signing account.
              </p>
            </Section>
          )}
          {chosen === "transactions" && (
            <Section
              title="Transactions"
              description="Confirmed token movements and their on-chain receipts."
              action={
                <button
                  className="button small"
                  disabled={historyLoading}
                  onClick={() => void refreshHistory()}
                >
                  Refresh
                </button>
              }
            >
              {historyError && (
                <Feedback
                  error={historyError}
                  retry={() => void refreshHistory()}
                />
              )}
              {historyLoading && !history && (
                <p className="muted" role="status">
                  Loading confirmed transactions…
                </p>
              )}
              {history && (
                <>
                  <div
                    className="account-filter"
                    role="group"
                    aria-label="Transaction type"
                  >
                    {["All", "Incoming", "Outgoing"].map((f) => (
                      <button
                        className="button small"
                        type="button"
                        aria-pressed={historyFilter === f}
                        key={f}
                        onClick={() => setHistoryFilter(f)}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                  {history.transactions
                    .filter(
                      (t) =>
                        historyFilter === "All" ||
                        (historyFilter === "Incoming"
                          ? BigInt(t.amount) > 0n
                          : BigInt(t.amount) < 0n),
                    )
                    .map((t) => (
                      <a
                        className="account-list-row"
                        href={t.link}
                        target="_blank"
                        rel="noreferrer"
                        key={t.id}
                      >
                        <div>
                          <strong>{t.kind}</strong>
                          <small>
                            {t.at ? dateTime(t.at) : "Confirmed"} ·{" "}
                            {short(t.wallet)}
                          </small>
                        </div>
                        <span
                          className={
                            BigInt(t.amount) > 0n ? "account-positive" : ""
                          }
                        >
                          {BigInt(t.amount) > 0n ? "+" : ""}
                          {money(t.amount)} <small>test USDC ↗</small>
                        </span>
                      </a>
                    ))}
                  {!history.transactions.filter(
                    (t) =>
                      historyFilter === "All" ||
                      (historyFilter === "Incoming"
                        ? BigInt(t.amount) > 0n
                        : BigInt(t.amount) < 0n),
                  ).length && <Empty>No matching transactions.</Empty>}
                  {!!history.unavailable && (
                    <p className="small muted">
                      {history.unavailable} confirmed transactions were
                      unavailable from the RPC. Refresh to retry.
                    </p>
                  )}
                  <p className="small muted">
                    Most recent {history.limitPerWallet} signatures per linked
                    Solana funding wallet. Transfers are not custodial deposits.
                  </p>
                </>
              )}
            </Section>
          )}
          {chosen === "security" && (
            <>
              <Section
                title="Sign-in methods"
                description="Manage how you access your Sledge account."
              >
                {identityError && (
                  <Feedback
                    error={identityError}
                    retry={() => void refreshIdentities()}
                  />
                )}
                {!identities && !identityError && (
                  <p className="muted" role="status">
                    Loading sign-in methods…
                  </p>
                )}
                {identities?.length === 0 && (
                  <Empty>No linked sign-in methods were found.</Empty>
                )}
                {!!identities?.length && (
                  <ul
                    className="account-signin-list"
                    aria-label="Linked sign-in methods"
                  >
                    {identities.map((identity) => {
                      const isGoogle = identity.provider === "google";
                      const isWallet = identity.provider === "web3";
                      const email = identity.identity_data?.email;
                      return (
                        <li className="account-signin-row" key={identity.id}>
                          <span
                            className="account-signin-icon"
                            aria-hidden="true"
                          >
                            {isGoogle ? (
                              "G"
                            ) : isWallet ? (
                              "◇"
                            ) : (
                              <InterfaceIcon name="account" />
                            )}
                          </span>
                          <div className="account-signin-copy">
                            <strong>
                              {isGoogle
                                ? "Google"
                                : isWallet
                                  ? "Wallet"
                                  : identity.provider}
                            </strong>
                            <small>
                              {typeof email === "string" && email
                                ? email
                                : isWallet
                                  ? "Sign in by signing a wallet message"
                                  : "Verified sign-in"}
                            </small>
                          </div>
                          <span className="account-signin-linked">
                            <span aria-hidden="true">✓</span> Linked
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {google &&
                  identities &&
                  !identities.some(
                    (identity) => identity.provider === "google",
                  ) && (
                    <div className="account-signin-row account-signin-add">
                      <span className="account-signin-icon" aria-hidden="true">
                        G
                      </span>
                      <div className="account-signin-copy">
                        <strong>Add Google</strong>
                        <small>
                          Use your Google account to sign in to this same Sledge
                          account.
                        </small>
                      </div>
                      <button
                        type="button"
                        className="button primary"
                        disabled={saving}
                        onClick={() =>
                          void run(async () => {
                            const result =
                              await browserAuth().auth.linkIdentity({
                                provider: "google",
                                options: {
                                  redirectTo:
                                    location.origin + "/auth/callback",
                                },
                              });
                            if (result.error) throw result.error;
                          }, "")
                        }
                      >
                        Link Google
                      </button>
                    </div>
                  )}
                <div className="account-signin-help">
                  <div className="account-signin-copy">
                    <strong>Need help signing in?</strong>
                    <small>
                      Try a linked method to recover access. Manage funding
                      wallets under Wallets.
                    </small>
                  </div>
                  <button
                    type="button"
                    className="button small ghost"
                    onClick={() => select("support")}
                  >
                    Contact support
                  </button>
                </div>
              </Section>
              <Section
                title="Sessions"
                description="Sessions seen on Sledge in the last 30 days."
              >
                {waitDetails}
                {details && (
                  <>
                    {details.sessions.length ? (
                      <ul
                        className="account-signin-list"
                        aria-label="Recent sessions"
                      >
                        {[...details.sessions]
                          .sort((a, b) => Number(b.current) - Number(a.current))
                          .map((session) => (
                            <li
                              className="account-signin-row account-session-row"
                              data-current={session.current}
                              key={session.id}
                            >
                              <span
                                className="account-signin-icon"
                                aria-hidden="true"
                              >
                                <InterfaceIcon name="clock" />
                              </span>
                              <div className="account-signin-copy">
                                <strong>{sessionClient(session.device)}</strong>
                                <small>
                                  Last seen{" "}
                                  <time dateTime={session.lastSeen}>
                                    {dateTime(session.lastSeen)}
                                  </time>
                                </small>
                              </div>
                              {session.current ? (
                                <span className="account-session-current">
                                  <span aria-hidden="true">✓</span> Current
                                  session
                                </span>
                              ) : session.revokedAt ? (
                                <span className="account-pill">Signed out</span>
                              ) : null}
                            </li>
                          ))}
                      </ul>
                    ) : (
                      <Empty>No recent sessions are available.</Empty>
                    )}
                    <div className="account-session-actions">
                      {confirmSessions ? (
                        <div className="account-feedback">
                          <span>
                            Sign out all other sessions? This device stays
                            signed in.
                          </span>
                          <button
                            className="button small"
                            onClick={() => setConfirmSessions(false)}
                          >
                            Cancel
                          </button>
                          <button
                            className="button small danger"
                            disabled={saving}
                            onClick={() =>
                              void run(async () => {
                                await request(
                                  "/account/sessions/revoke-others",
                                  {
                                    method: "POST",
                                  },
                                );
                                const { error } =
                                  await browserAuth().auth.signOut({
                                    scope: "others",
                                  });
                                await refreshDetails();
                                setConfirmSessions(false);
                                if (error) throw error;
                              }, "Other sessions signed out.")
                            }
                          >
                            Confirm
                          </button>
                        </div>
                      ) : (
                        <button
                          className="button"
                          onClick={() => setConfirmSessions(true)}
                        >
                          Sign out other sessions
                        </button>
                      )}
                    </div>
                  </>
                )}
              </Section>
            </>
          )}
          {chosen === "notifications" && (
            <Section
              title="Notifications"
              description="Choose the in-app reminders you want to see in your account."
            >
              {waitDetails}
              {details && (
                <>
                  {notificationOptions.map(([key, label, desc]) => (
                    <label className="account-toggle-row" key={key}>
                      <span>
                        <strong>{label}</strong>
                        <small>{desc}</small>
                      </span>
                      <input
                        type="checkbox"
                        checked={details[key]}
                        disabled={saving}
                        onChange={(e) =>
                          void saveSettings(
                            { [key]: e.target.checked },
                            "Preference saved.",
                          )
                        }
                      />
                    </label>
                  ))}
                  <div className="account-divided">
                    <h3>Recent reminders</h3>
                    {details.notificationsEnabled === false ? (
                      <div className="account-feedback">
                        <span>In-app notifications are paused.</span>
                        <button
                          className="button small"
                          onClick={() => select("preferences")}
                        >
                          Open privacy settings
                        </button>
                      </div>
                    ) : (
                      <>
                        {waitPortfolio}
                        {portfolio?.reminders
                          .filter((r) => details[r.kind])
                          .map((r, i) => (
                            <a
                              key={r.link + i}
                              className="account-list-row"
                              href={r.link}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <span>{r.text}</span>
                              <span>↗</span>
                            </a>
                          ))}
                        {details.activityReminders &&
                          details.dailyLimit !== null &&
                          BigInt(details.authorizedToday) * 5n >=
                            BigInt(details.dailyLimit) * 4n && (
                            <div className="account-feedback">
                              You have used at least 80% of your 24-hour
                              authorization limit.
                            </div>
                          )}
                        {portfolio &&
                          !portfolio.reminders.some((r) => details[r.kind]) && (
                            <Empty>No recent prediction reminders.</Empty>
                          )}
                      </>
                    )}
                  </div>
                  <p className="small muted">
                    These reminders appear here; email and push delivery are not
                    enabled. General in-app activity and data choices are under
                    Privacy & data.
                  </p>
                </>
              )}
            </Section>
          )}
          {chosen === "limits" && (
            <Section
              title="Play controls"
              description="Set boundaries that work for you."
            >
              {waitDetails}
              {details && (
                <>
                  <div className="account-stat-grid two">
                    <Stat
                      label="Authorized in the last 24 hours"
                      value={money(details.authorizedToday)}
                      detail="Test USDC"
                    />
                    <Stat
                      label="Daily limit"
                      value={
                        details.dailyLimit === null
                          ? "Not set"
                          : money(details.dailyLimit)
                      }
                      detail="Rolling 24 hours"
                    />
                  </div>
                  {details.dailyLimit !== null && (
                    <div
                      className="account-progress"
                      role="progressbar"
                      aria-label="Daily limit used"
                      aria-valuenow={Number(
                        BigInt(details.dailyLimit) === 0n
                          ? 100n
                          : (BigInt(details.authorizedToday) * 100n) /
                                BigInt(details.dailyLimit) >
                              100n
                            ? 100n
                            : (BigInt(details.authorizedToday) * 100n) /
                              BigInt(details.dailyLimit),
                      )}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <i
                        style={{
                          width:
                            BigInt(details.dailyLimit) === 0n
                              ? "100%"
                              : Math.min(
                                  100,
                                  Number(
                                    (BigInt(details.authorizedToday) * 100n) /
                                      BigInt(details.dailyLimit),
                                  ),
                                ) + "%",
                        }}
                      />
                    </div>
                  )}
                  <form
                    className="account-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run(async () => {
                        const dailyLimit = minor(limit);
                        setDetails(
                          await request<Details>("/account/details", {
                            method: "PATCH",
                            body: JSON.stringify({ dailyLimit }),
                          }),
                        );
                      }, "Spending limit saved.");
                    }}
                  >
                    <label className="field">
                      <span>24-hour spending limit (test USDC)</span>
                      <input
                        inputMode="decimal"
                        value={limit}
                        onChange={(e) => setLimit(e.target.value)}
                        placeholder="Enter amount"
                        required
                      />
                    </label>
                    <div className="account-inline">
                      <button className="button primary" disabled={saving}>
                        Set limit
                      </button>
                      {details.dailyLimit !== null && !cooling && (
                        <button
                          type="button"
                          className="button ghost"
                          disabled={saving}
                          onClick={() =>
                            void run(async () => {
                              setDetails(
                                await request<Details>("/account/details", {
                                  method: "PATCH",
                                  body: JSON.stringify({ dailyLimit: null }),
                                }),
                              );
                              setLimit("");
                            }, "Limit removed.")
                          }
                        >
                          Remove limit
                        </button>
                      )}
                    </div>
                  </form>
                  <p className="small muted">
                    Limits apply to new signed-in Sledge funding authorizations,
                    including pending wallet approvals, for 24 hours. Blinks are
                    unavailable for controlled wallets. They cannot block
                    independent blockchain transactions or previously signed
                    transactions.
                  </p>
                  <div className="account-divided">
                    <h3>Cooling-off period</h3>
                    {cooling ? (
                      <div className="account-feedback">
                        Funding paused until {dateTime(details.coolingUntil!)}.
                        Existing settlements and payouts continue.
                      </div>
                    ) : (
                      <>
                        <p className="muted small">
                          Pause new pool stakes and ticket contributions for 24
                          hours or 7 days. The pause cannot be ended early.
                        </p>
                        <div className="account-inline">
                          <button
                            className="button"
                            onClick={() => setConfirmPause(1)}
                          >
                            Pause for 24 hours
                          </button>
                          <button
                            className="button"
                            onClick={() => setConfirmPause(7)}
                          >
                            Pause for 7 days
                          </button>
                        </div>
                      </>
                    )}
                    {confirmPause && (
                      <div className="account-feedback">
                        <span>
                          Confirm a {confirmPause === 1 ? "24-hour" : "7-day"}{" "}
                          pause? It cannot be reversed.
                        </span>
                        <button
                          className="button small"
                          onClick={() => setConfirmPause(null)}
                        >
                          Cancel
                        </button>
                        <button
                          className="button small danger"
                          disabled={saving}
                          onClick={() => {
                            void saveSettings(
                              { coolingDays: confirmPause },
                              "Cooling-off period started.",
                            );
                            setConfirmPause(null);
                          }}
                        >
                          Confirm pause
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </Section>
          )}
          {chosen === "performance" && (
            <Section
              title="Performance"
              description="Based on confirmed settled pool picks and funded parlay legs."
              action={
                <button
                  className="button small"
                  disabled={portfolioLoading}
                  onClick={() => void refreshPortfolio()}
                >
                  Refresh
                </button>
              }
            >
              {waitPortfolio}
              {perf && (
                <>
                  <div className="account-stat-grid three">
                    <Stat
                      label="Prediction accuracy"
                      value={percent(perf.correct, perf.total)}
                      detail={perf.correct + " of " + perf.total + " correct"}
                    />
                    <Stat
                      label="Win rate"
                      value={percent(perf.wins, perf.decisions)}
                      detail={
                        perf.wins + " of " + perf.decisions + " settled entries"
                      }
                    />
                    <Stat
                      label="Current win streak"
                      value={perf.streak}
                      detail="Settled entries"
                    />
                  </div>
                  <div className="account-divided">
                    <h3>By category</h3>
                    {perf.categories.length ? (
                      perf.categories.map((c) => (
                        <div className="account-category" key={c.name}>
                          <div>
                            <strong>{c.name}</strong>
                            <span>
                              {c.correct}/{c.total} ·{" "}
                              {percent(c.correct, c.total)}
                            </span>
                          </div>
                          <div className="account-progress">
                            <i
                              style={{
                                width: c.total
                                  ? (c.correct / c.total) * 100 + "%"
                                  : "0%",
                              }}
                            />
                          </div>
                        </div>
                      ))
                    ) : (
                      <Empty>
                        Your performance will appear after your first settled
                        prediction.
                      </Empty>
                    )}
                  </div>
                  <p className="small muted">
                    Repeated stakes on the same side count once. Void picks and
                    refunded contests do not count as economic wins or losses.
                    Historic predictions follow your confirmed Sledge receipts.
                  </p>
                </>
              )}
            </Section>
          )}
          {chosen === "referrals" && (
            <Section
              title="Referrals"
              description="Invite friends to Sledge and see who joins through your link."
            >
              {waitDetails}
              {details && (
                <>
                  <div className="account-stat-grid two">
                    <Stat
                      label="Friends referred"
                      value={details.referrals.length}
                    />
                    <Stat
                      label="Earned badges"
                      value={
                        [1, 3, 5].filter((n) => details.referrals.length >= n)
                          .length
                      }
                    />
                  </div>
                  <div className="account-divided">
                    <h3>Your invite link</h3>
                    <div className="account-copy">
                      <input
                        readOnly
                        value={refLink}
                        aria-label="Referral link"
                        onFocus={(e) => e.target.select()}
                      />
                      <CopyButton value={refLink} label="Copy link" />
                    </div>
                    <p className="small muted">
                      New accounts can redeem one referral within 24 hours of
                      joining.
                    </p>
                  </div>
                  {!details.referred && (
                    <form
                      className="account-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(async () => {
                          await request("/account/referral", {
                            method: "POST",
                            body: JSON.stringify({
                              code: referral.trim().toLowerCase(),
                            }),
                          });
                          await refreshDetails();
                          setReferral("");
                        }, "Referral accepted.");
                      }}
                    >
                      <label className="field">
                        <span>Have a referral code?</span>
                        <input
                          value={referral}
                          onChange={(e) => setReferral(e.target.value)}
                          pattern="[a-fA-F0-9]{24}"
                          required
                        />
                      </label>
                      <button className="button primary" disabled={saving}>
                        Apply code
                      </button>
                    </form>
                  )}
                  {details.referred && (
                    <p className="account-pill">Referral credited</p>
                  )}
                  <div className="account-divided">
                    <h3>Rewards</h3>
                    <div className="account-badges">
                      {[
                        [1, "First friend"],
                        [3, "Crew builder"],
                        [5, "Squad founder"],
                      ].map(([n, b]) => (
                        <span
                          key={b}
                          className={
                            details.referrals.length < Number(n) ? "locked" : ""
                          }
                        >
                          {details.referrals.length >= Number(n) ? "✓" : "○"}{" "}
                          {b} · {n}
                        </span>
                      ))}
                    </div>
                    <p className="small muted">
                      These badges are recognition only. No cash or token
                      rewards are issued.
                    </p>
                  </div>
                  <div className="account-divided">
                    <h3>Referral history</h3>
                    {details.referrals.length ? (
                      details.referrals.map((r, i) => (
                        <div className="account-list-row" key={r.createdAt + i}>
                          <div>
                            <strong>Friend joined</strong>
                            <small>{dateTime(r.createdAt)}</small>
                          </div>
                          <span className="account-pill">Credited</span>
                        </div>
                      ))
                    ) : (
                      <Empty>No referrals yet.</Empty>
                    )}
                  </div>
                </>
              )}
            </Section>
          )}
          <CareAccount
            profile={profile}
            section={chosen}
            onOperatorChange={setOperator}
          />
        </div>
      </div>
    </div>
  );
}
