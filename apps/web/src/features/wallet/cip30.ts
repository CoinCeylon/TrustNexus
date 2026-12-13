/**
 * Lightweight browser CIP-30 Cardano wallet connector (Phase 4A).
 *
 * Security & Correctness Rules:
 * - Never accesses window during SSR (returns empty/disconnected cleanly).
 * - Never calls enable() automatically on page load.
 * - Never requests signatures or seed phrases during connection.
 * - Does NOT invent address decoding or slice payment key hashes from raw hex.
 * - CIP-30 getNetworkId() distinguishes mainnet (1) from testnet (0),
 *   but does NOT verify Preprod vs Preview by itself.
 */

import type { CardanoNetwork } from "@/lib/config";

export interface Cip30WalletApi {
  getNetworkId: () => Promise<number>;
  getUsedAddresses?: () => Promise<string[]>;
  getUnusedAddresses?: () => Promise<string[]>;
  getChangeAddress?: () => Promise<string>;
  getUtxos?: () => Promise<string[]>;
  getCollateral?: () => Promise<string[]>;
  signTx?: (txCborHex: string, partialSign?: boolean) => Promise<string>;
  submitTx?: (signedTxCborHex: string) => Promise<string>;
  experimental?: {
    on?: (eventName: string, callback: (...args: unknown[]) => void) => void;
    off?: (eventName: string, callback: (...args: unknown[]) => void) => void;
  };
}

export interface Cip30Provider {
  name?: string;
  icon?: string;
  apiVersion?: string;
  enable: () => Promise<Cip30WalletApi>;
  isEnabled?: () => Promise<boolean>;
}

export interface DetectedWalletProvider {
  key: string;
  name: string;
  icon?: string;
  apiVersion?: string;
}

export type WalletReportedNetwork = "mainnet" | "testnet" | "unknown";

export interface WalletSession {
  status: "disconnected" | "connecting" | "connected" | "error";
  providerKey: string | null;
  providerName: string | null;
  walletNetwork: WalletReportedNetwork;
  networkId: number | null;
  /** Raw CIP-30 encoded hex address bytes (not decoded Bech32 or PKH). */
  encodedAddressHex: string | null;
  /** Bech32 address decoded on the server via Lucid getAddressDetails. */
  walletAddressBech32?: string | null;
  /** 56-hex payment key hash decoded on the server via Lucid getAddressDetails. */
  walletPkh?: string | null;
  isMainnetBlocked: boolean;
  error: string | null;
  /** Held strictly in memory; never persisted to localStorage. */
  api: Cip30WalletApi | null;
}

export const INITIAL_WALLET_SESSION: WalletSession = {
  status: "disconnected",
  providerKey: null,
  providerName: null,
  walletNetwork: "unknown",
  networkId: null,
  encodedAddressHex: null,
  walletAddressBech32: null,
  walletPkh: null,
  isMainnetBlocked: false,
  error: null,
  api: null,
};

export const MAINNET_BLOCKED_MESSAGE =
  "Mainnet is not supported for this competition demo. Switch your wallet to the configured testnet.";

function getCardanoNamespace(
  override?: Record<string, unknown> | null
): Record<string, unknown> | null {
  if (override !== undefined) {
    return override;
  }
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as unknown as { cardano?: unknown };
  if (typeof win.cardano === "object" && win.cardano !== null) {
    return win.cardano as Record<string, unknown>;
  }
  return null;
}

function isCip30Provider(value: unknown): value is Cip30Provider {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Partial<Cip30Provider>).enable === "function"
  );
}

export function detectCip30Wallets(
  cardanoOverride?: Record<string, unknown> | null
): DetectedWalletProvider[] {
  const ns = getCardanoNamespace(cardanoOverride);
  if (!ns) {
    return [];
  }

  const detected: DetectedWalletProvider[] = [];
  for (const [key, candidate] of Object.entries(ns)) {
    if (!isCip30Provider(candidate)) {
      continue;
    }
    const displayName =
      typeof candidate.name === "string" && candidate.name.trim()
        ? candidate.name.trim()
        : key;

    detected.push({
      key,
      name: displayName,
      icon: typeof candidate.icon === "string" ? candidate.icon : undefined,
      apiVersion:
        typeof candidate.apiVersion === "string"
          ? candidate.apiVersion
          : undefined,
    });
  }
  return detected;
}

export function mapCip30NetworkId(networkId: number): WalletReportedNetwork {
  if (networkId === 1) return "mainnet";
  if (networkId === 0) return "testnet";
  return "unknown";
}

export function formatEncodedHexPreview(encodedHex: string | null): string | null {
  if (!encodedHex) return null;
  if (encodedHex.length <= 18) return encodedHex;
  return `${encodedHex.slice(0, 10)}...${encodedHex.slice(-8)}`;
}

async function readEncodedAddressHex(api: Cip30WalletApi): Promise<string | null> {
  if (typeof api.getUsedAddresses === "function") {
    const used = await api.getUsedAddresses();
    if (Array.isArray(used) && typeof used[0] === "string" && used[0]) {
      return used[0];
    }
  }
  if (typeof api.getUnusedAddresses === "function") {
    const unused = await api.getUnusedAddresses();
    if (Array.isArray(unused) && typeof unused[0] === "string" && unused[0]) {
      return unused[0];
    }
  }
  if (typeof api.getChangeAddress === "function") {
    const change = await api.getChangeAddress();
    if (typeof change === "string" && change) {
      return change;
    }
  }
  return null;
}

function classifyWalletError(err: unknown): string {
  if (typeof err === "object" && err !== null) {
    const maybe = err as { code?: unknown; info?: unknown; message?: unknown };
    if (maybe.code === -3) {
      return "Wallet connection request was rejected by the user.";
    }
    const text =
      typeof maybe.info === "string"
        ? maybe.info
        : typeof maybe.message === "string"
          ? maybe.message
          : "";
    if (/reject|declin|cancel|denied/i.test(text)) {
      return "Wallet connection request was rejected by the user.";
    }
    if (text) {
      return `Wallet connection failed: ${text}`;
    }
  }
  return "Wallet connection failed. Check your browser wallet extension.";
}

export async function connectCip30Wallet(
  providerKey: string,
  targetNetwork: CardanoNetwork,
  cardanoOverride?: Record<string, unknown> | null
): Promise<WalletSession> {
  const ns = getCardanoNamespace(cardanoOverride);
  if (!ns || !isCip30Provider(ns[providerKey])) {
    return {
      ...INITIAL_WALLET_SESSION,
      status: "error",
      error: `Selected wallet provider "${providerKey}" is not available.`,
    };
  }

  const provider = ns[providerKey] as Cip30Provider;
  const providerName =
    typeof provider.name === "string" && provider.name.trim()
      ? provider.name.trim()
      : providerKey;

  try {
    const api = await provider.enable();
    const networkId = await api.getNetworkId();
    const walletNetwork = mapCip30NetworkId(networkId);
    const encodedAddressHex = await readEncodedAddressHex(api);
    const isMainnetBlocked = walletNetwork === "mainnet";

    return {
      status: "connected",
      providerKey,
      providerName,
      walletNetwork,
      networkId,
      encodedAddressHex,
      isMainnetBlocked,
      error: isMainnetBlocked ? MAINNET_BLOCKED_MESSAGE : null,
      api,
    };
  } catch (err) {
    return {
      ...INITIAL_WALLET_SESSION,
      status: "error",
      providerKey,
      providerName,
      error: `${classifyWalletError(err)} (Configured target network: ${targetNetwork}.)`,
    };
  }
}

export async function revalidateCip30Session(
  session: WalletSession
): Promise<WalletSession> {
  if (session.status !== "connected" || !session.api) {
    return INITIAL_WALLET_SESSION;
  }

  try {
    const networkId = await session.api.getNetworkId();
    const walletNetwork = mapCip30NetworkId(networkId);
    const encodedAddressHex = await readEncodedAddressHex(session.api);
    const isMainnetBlocked = walletNetwork === "mainnet";

    return {
      ...session,
      networkId,
      walletNetwork,
      encodedAddressHex,
      isMainnetBlocked,
      error: isMainnetBlocked ? MAINNET_BLOCKED_MESSAGE : null,
    };
  } catch {
    return {
      ...INITIAL_WALLET_SESSION,
      status: "error",
      error: "Wallet session could not be revalidated; reconnect your wallet.",
    };
  }
}
