/**
 * Validated Cardano testnet explorer URL builder for TrueCircuit.
 *
 * Security rules:
 * - Requires HTTPS.
 * - Uses an explicit allowlist of trusted explorer hostnames matching the
 *   configured Cardano testnet (never substring matching).
 * - Rejects embedded credentials, unexpected ports, query strings, and fragments.
 * - Requires a valid 64-character lowercase hex Cardano transaction hash.
 * - NEVER produces explorer links for mock transactions or in mock mode.
 */

import type { CardanoNetwork } from "@/lib/config";

const TX_HASH_64_HEX = /^[0-9a-f]{64}$/;

/**
 * Explicit allowlist of trusted explorer hostnames per Cardano testnet.
 * Confirm final explorer host with Member 1 before setting NEXT_PUBLIC_EXPLORER_BASE_URL.
 */
export const TRUSTED_EXPLORER_HOSTS: Record<CardanoNetwork, readonly string[]> =
  {
    preprod: ["preprod.cardanoscan.io", "preprod.cexplorer.io"],
    preview: ["preview.cardanoscan.io", "preview.cexplorer.io"],
  };

export interface ExplorerValidationResult {
  valid: boolean;
  cleanBaseUrl: string | null;
  reason?: string;
}

export interface ExplorerLinkResult {
  available: boolean;
  url: string | null;
  reason?: string;
}

export function isValidCardanoTxHash(txHash: string): boolean {
  return TX_HASH_64_HEX.test(txHash);
}

export function validateExplorerBaseUrl(
  rawBaseUrl: string | undefined,
  network: CardanoNetwork
): ExplorerValidationResult {
  const trimmed = (rawBaseUrl ?? "").trim();
  if (!trimmed) {
    return {
      valid: false,
      cleanBaseUrl: null,
      reason: "Explorer base URL is not configured.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      cleanBaseUrl: null,
      reason: "Explorer base URL is not a valid URL.",
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      valid: false,
      cleanBaseUrl: null,
      reason: "Explorer base URL must use HTTPS.",
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      cleanBaseUrl: null,
      reason: "Explorer URL must not contain embedded credentials.",
    };
  }

  if (parsed.port !== "") {
    return {
      valid: false,
      cleanBaseUrl: null,
      reason: "Explorer URL must not specify an unexpected port.",
    };
  }

  if (parsed.search !== "" || parsed.hash !== "") {
    return {
      valid: false,
      cleanBaseUrl: null,
      reason: "Explorer URL must not contain query strings or fragments.",
    };
  }

  const allowedHosts = TRUSTED_EXPLORER_HOSTS[network];
  if (!allowedHosts.includes(parsed.hostname.toLowerCase())) {
    return {
      valid: false,
      cleanBaseUrl: null,
      reason: `Explorer hostname "${parsed.hostname}" is not in the trusted allowlist for Cardano ${network}.`,
    };
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  return {
    valid: true,
    cleanBaseUrl: `${parsed.origin}${cleanPath}`,
  };
}

export function buildRealTxExplorerUrl(params: {
  txHash: string;
  isMockRecord: boolean;
  isMockMode: boolean;
  isEmulator?: boolean;
  network: CardanoNetwork;
  explorerBaseUrl: string | undefined;
}): ExplorerLinkResult {
  if (params.isMockMode || params.isMockRecord) {
    return {
      available: false,
      url: null,
      reason:
        "Explorer links are disabled for simulated mock transactions.",
    };
  }

  if (params.isEmulator) {
    return {
      available: false,
      url: null,
      reason:
        "Explorer links are disabled for local Cardano emulator transactions.",
    };
  }

  if (!isValidCardanoTxHash(params.txHash)) {
    return {
      available: false,
      url: null,
      reason:
        "Transaction hash is invalid (expected 64 lowercase hexadecimal characters).",
    };
  }

  const baseCheck = validateExplorerBaseUrl(
    params.explorerBaseUrl,
    params.network
  );
  if (!baseCheck.valid || !baseCheck.cleanBaseUrl) {
    return {
      available: false,
      url: null,
      reason: baseCheck.reason ?? "Explorer URL unavailable.",
    };
  }

  return {
    available: true,
    url: `${baseCheck.cleanBaseUrl}/transaction/${params.txHash}`,
  };
}
