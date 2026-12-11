"use client";
// Engineer A: Solana wallet layer. Wallet Standard (Phantom, Solflare, Backpack, ...) for real
// use; a burner keypair only on localnet, for development and automated browser checks.
import { ed25519 } from "@noble/curves/ed25519";
import { SolanaSignIn, SolanaSignMessage, SolanaSignTransaction } from "@solana/wallet-standard-features";
import type {
  SolanaSignInFeature,
  SolanaSignInInput,
  SolanaSignInOutput,
  SolanaSignMessageFeature,
  SolanaSignTransactionFeature,
} from "@solana/wallet-standard-features";
import { Connection, Keypair, Transaction } from "@solana/web3.js";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { StandardConnect, type StandardConnectFeature } from "@wallet-standard/features";
import { request, type WalletLink } from "@vertigo/consumer-contracts";
import type { SolanaWallet } from "@supabase/supabase-js";
import { browserAuth } from "./auth-browser";

export const solanaCluster = (process.env.NEXT_PUBLIC_SOLANA_CLUSTER ?? "devnet") as "devnet" | "localnet";
export const solanaRpc = process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
export const solanaConfigured = !!(process.env.NEXT_PUBLIC_SLEDGE_PROGRAM_ID && process.env.NEXT_PUBLIC_SLEDGE_MINT);
const chainId = solanaCluster === "localnet" ? "solana:localnet" : "solana:devnet";

export type SolanaSigner = {
  name: string;
  icon?: string;
  /** silent: reconnect only if the wallet already trusts this site; never shows a prompt. */
  connect(opts?: { silent?: boolean }): Promise<string>;
  signMessage(message: Uint8Array): Promise<Uint8Array>;
  signTransaction(tx: Uint8Array): Promise<Uint8Array>;
  /** Sign In With Solana, when the wallet builds and shows the message itself (Phantom, Solflare). */
  signIn?(input: SolanaSignInInput): Promise<SolanaSignInOutput>;
};

function standardSigner(wallet: Wallet): SolanaSigner {
  let account: WalletAccount | undefined;
  const need = () => account ?? wallet.accounts[0] ?? (() => { throw new Error("Connect your wallet first."); })();
  return {
    name: wallet.name,
    icon: wallet.icon,
    async connect(opts) {
      const { accounts } = await (wallet.features[StandardConnect] as StandardConnectFeature[typeof StandardConnect]).connect(opts?.silent ? { silent: true } : undefined);
      account = accounts.find((a) => a.chains.some((c) => c.startsWith("solana:"))) ?? accounts[0];
      if (!account) throw new Error("Unlock your wallet and choose an account.");
      return account.address;
    },
    async signMessage(message) {
      const f = wallet.features[SolanaSignMessage] as SolanaSignMessageFeature[typeof SolanaSignMessage];
      const [out] = await f.signMessage({ account: need(), message });
      if (!out) throw new Error("The wallet did not sign.");
      return out.signature;
    },
    async signTransaction(transaction) {
      const f = wallet.features[SolanaSignTransaction] as SolanaSignTransactionFeature[typeof SolanaSignTransaction];
      const [out] = await f.signTransaction({ account: need(), transaction, chain: chainId });
      if (!out) throw new Error("The wallet did not sign.");
      return out.signedTransaction;
    },
    signIn:
      SolanaSignIn in wallet.features
        ? async (input) => {
            const f = wallet.features[SolanaSignIn] as SolanaSignInFeature[typeof SolanaSignIn];
            const [out] = await f.signIn(input);
            if (!out) throw new Error("The wallet did not sign.");
            account = out.account;
            return out;
          }
        : undefined,
  };
}

/** Localnet-only throwaway wallet kept in this browser tab. Never available on devnet. */
function burnerSigner(): SolanaSigner {
  if (solanaCluster !== "localnet") throw new Error("Burner wallets exist only on localnet.");
  const stored = sessionStorage.getItem("sledge-burner");
  const kp = stored ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(stored))) : Keypair.generate();
  sessionStorage.setItem("sledge-burner", JSON.stringify(Array.from(kp.secretKey)));
  return {
    name: "Local burner",
    async connect() {
      return kp.publicKey.toBase58();
    },
    async signMessage(message) {
      return ed25519.sign(message, kp.secretKey.slice(0, 32));
    },
    async signTransaction(bytes) {
      const tx = Transaction.from(bytes);
      tx.partialSign(kp);
      return tx.serialize({ requireAllSignatures: false, verifySignatures: false });
    },
  };
}

// The wallet last used here, so a reload or a shared link reconnects it without a prompt.
const rememberKey = "sledge-solana-wallet";
const remember = (name: string | null) => {
  try {
    if (name) localStorage.setItem(rememberKey, name);
    else localStorage.removeItem(rememberKey);
  } catch {
    /* storage blocked: the user reconnects by hand */
  }
};
let restoring = false;
async function restore(signers: SolanaSigner[]) {
  if (active || restoring) return;
  let name: string | null = null;
  try {
    name = localStorage.getItem(rememberKey);
  } catch {
    return;
  }
  const signer = name ? signers.find((s) => s.name === name) : undefined;
  if (!signer) return;
  restoring = true;
  try {
    const address = await signer.connect({ silent: true });
    if (address && !active) setSolanaConnection(signer, address);
  } catch {
    /* not trusted any more: leave it to the user */
  } finally {
    restoring = false;
  }
}

export function discoverSolanaWallets(onChange: (signers: SolanaSigner[]) => void): () => void {
  const { get, on } = getWallets();
  const pick = () => {
    const found = get()
      .filter((w) => StandardConnect in w.features && SolanaSignTransaction in w.features && SolanaSignMessage in w.features)
      .map(standardSigner);
    const all = solanaCluster === "localnet" ? [...found, burnerSigner()] : found;
    onChange(all);
    void restore(all);
  };
  pick();
  const offRegister = on("register", pick);
  const offUnregister = on("unregister", pick);
  return () => {
    offRegister();
    offUnregister();
  };
}

let active: { signer: SolanaSigner; address: string } | null = null;
const listeners = new Set<(address: string | null) => void>();
export function onSolanaAccount(fn: (address: string | null) => void) {
  listeners.add(fn);
  fn(active?.address ?? null);
  return () => listeners.delete(fn);
}
export async function connectSolana(signer: SolanaSigner): Promise<string> {
  const address = await signer.connect();
  setSolanaConnection(signer, address);
  return address;
}
function setSolanaConnection(signer: SolanaSigner, address: string) {
  active = { signer, address };
  remember(signer.name);
  for (const fn of listeners) fn(address);
}
export function solanaAddress() {
  return active?.address ?? null;
}
export function clearSolanaConnection() {
  active = null;
  remember(null);
  for (const fn of listeners) fn(null);
}
const need = () => active ?? (() => { throw new Error("Connect a Solana wallet first."); })();

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function base58(bytes: Uint8Array): string {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = "";
  while (n > 0n) {
    out = B58[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = "1" + out;
  }
  return out;
}

/** Sign in with Solana (SIWS), verified by Supabase Auth. Not a payment approval. */
export async function loginSolana(signer: SolanaSigner) {
  const address = await signer.connect();
  const publicKey = { toBase58: () => address };
  // Wallets with Sign In With Solana build the message themselves. Phantom refuses a pre-built
  // sign-in message whose fields are not in spec order ("invalid formatting"), which is what
  // signMessage would send, so prefer signIn whenever the wallet offers it.
  const signIn = signer.signIn?.bind(signer);
  const wallet: SolanaWallet = signIn
    ? {
        publicKey,
        signIn: async (input) => {
          const out = await signIn({ ...input, address });
          // Plain copies: auth-js checks `instanceof Uint8Array` and reads only these fields.
          const { account } = out;
          return {
            account: { ...account, publicKey: Uint8Array.from(account.publicKey), chains: [...account.chains], features: [...account.features] },
            signedMessage: Uint8Array.from(out.signedMessage),
            signature: Uint8Array.from(out.signature),
          };
        },
      }
    : { publicKey, signMessage: (m: Uint8Array) => signer.signMessage(m) };
  const { error } = await browserAuth().auth.signInWithWeb3({
    chain: "solana",
    statement: "Sign in to Sledge. This does not authorize any transaction.",
    wallet,
  });
  if (error) throw new Error(error.message);
  setSolanaConnection(signer, address);
  return address;
}

export const solanaAccountRef = (address: string) => ({ namespace: "solana" as const, network: solanaCluster, address });

/** Prove the connected wallet belongs to this account so it can stake in group pools. */
export async function linkSolanaWallet() {
  const { signer, address } = need();
  const challenge = await request<{ id: string; message: string }>("/wallets/challenge", {
    method: "POST",
    body: JSON.stringify(solanaAccountRef(address)),
  });
  const signature = await signer.signMessage(new TextEncoder().encode(challenge.message));
  return request<WalletLink>("/wallets/verify", {
    method: "POST",
    body: JSON.stringify({ challengeId: challenge.id, signature: base58(signature) }),
  });
}

/** Broadcast a wallet-signed transaction. The operations API tracks confirmation by its prepared signature. */
export async function signAndBroadcast(base64: string): Promise<string> {
  const { signer } = need();
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const signed = await signer.signTransaction(bytes);
  return new Connection(solanaRpc, "confirmed").sendRawTransaction(signed);
}

/** The relayer already signed as fee payer; the wallet adds its signature and we submit. */
export async function signAndSend(base64: string, onBroadcast?: (signature: string) => void): Promise<string> {
  const signature = await signAndBroadcast(base64);
  const connection = new Connection(solanaRpc, "confirmed");
  onBroadcast?.(signature);
  const latest = await connection.getLatestBlockhash("confirmed");
  const result = await connection.confirmTransaction({ signature, ...latest }, "confirmed");
  if (result.value.err) throw new Error("The transaction failed on chain.");
  return signature;
}
