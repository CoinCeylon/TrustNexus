/**
 * Centralized frontend configuration and validation for TrueCircuit.
 *
 * Rules:
 * - Evidence mode (`NEXT_PUBLIC_EVIDENCE_MODE`): "mock" (default) or "http".
 * - Chain adapter mode (`NEXT_PUBLIC_ADAPTER_MODE`): "mock" (default) or "real".
 * - Evidence mode is independent of chain adapter mode.
 * - Supported Cardano testnets: "preprod" (default) or "preview".
 * - Cardano mainnet is strictly forbidden.
 * - Server-only upstream (`EVIDENCE_API_UPSTREAM`) MUST NOT be exposed to browser code.
 * - Never put API secrets, provider keys, wallet seeds, or private credentials
 *   in NEXT_PUBLIC_* environment variables (they are exposed to the browser).
 * - Changing environment values requires restarting `next dev` or rebuilding.
 */

export type AdapterMode = "mock" | "real";
export type EvidenceMode = "mock" | "http";
export type CardanoNetwork = "preprod" | "preview";
export type CardanoProviderMode = "none" | "emulator" | "preview" | "preprod";

export interface AppConfig {
  evidenceMode: EvidenceMode;
  adapterMode: AdapterMode;
  cardanoProvider: CardanoProviderMode;
  evidenceApiUrl: string;
  cardanoNetwork: CardanoNetwork;
  explorerBaseUrl: string;
  isEvidenceMockMode: boolean;
  isChainMockMode: boolean;
  isCardanoConfigured: boolean;
  isMockMode: boolean;
}

export class NotIntegratedError extends Error {
  constructor(message = "Real adapter not integrated yet.") {
    super(message);
    this.name = "NotIntegratedError";
  }
}

export class NotSupportedError extends NotIntegratedError {
  constructor(
    message = "This operation is not supported by the configured service."
  ) {
    super(message);
    this.name = "NotSupportedError";
  }
}

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}

const ALLOWED_ADAPTER_MODES: readonly AdapterMode[] = ["mock", "real"];
const ALLOWED_EVIDENCE_MODES: readonly EvidenceMode[] = ["mock", "http"];
const ALLOWED_NETWORKS: readonly CardanoNetwork[] = ["preprod", "preview"];
const ALLOWED_CARDANO_PROVIDERS: readonly CardanoProviderMode[] = [
  "none",
  "emulator",
  "preview",
  "preprod",
];

export function parseCardanoProviderMode(
  raw: string | undefined
): CardanoProviderMode {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (!normalized) {
    return "none";
  }
  if (normalized === "mainnet") {
    throw new ConfigurationError(
      'Invalid NEXT_PUBLIC_CARDANO_PROVIDER="mainnet". Cardano mainnet is strictly prohibited.'
    );
  }
  if (ALLOWED_CARDANO_PROVIDERS.includes(normalized as CardanoProviderMode)) {
    return normalized as CardanoProviderMode;
  }
  throw new ConfigurationError(
    `Invalid NEXT_PUBLIC_CARDANO_PROVIDER="${raw}". Expected "none", "emulator", "preview", or "preprod".`
  );
}

export function parseAdapterMode(raw: string | undefined): AdapterMode {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (!normalized) {
    return "mock";
  }
  if (ALLOWED_ADAPTER_MODES.includes(normalized as AdapterMode)) {
    return normalized as AdapterMode;
  }
  throw new ConfigurationError(
    `Invalid NEXT_PUBLIC_ADAPTER_MODE="${raw}". Expected "mock" or "real".`
  );
}

export function parseEvidenceMode(raw: string | undefined): EvidenceMode {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (!normalized) {
    return "mock";
  }
  if (ALLOWED_EVIDENCE_MODES.includes(normalized as EvidenceMode)) {
    return normalized as EvidenceMode;
  }
  throw new ConfigurationError(
    `Invalid NEXT_PUBLIC_EVIDENCE_MODE="${raw}". Expected "mock" or "http".`
  );
}

export function parseCardanoNetwork(raw: string | undefined): CardanoNetwork {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (!normalized) {
    return "preprod";
  }
  if (normalized === "mainnet") {
    throw new ConfigurationError(
      'Invalid NEXT_PUBLIC_CARDANO_NETWORK="mainnet". Cardano mainnet is strictly prohibited for this demo; use "preprod" or "preview".'
    );
  }
  if (ALLOWED_NETWORKS.includes(normalized as CardanoNetwork)) {
    return normalized as CardanoNetwork;
  }
  throw new ConfigurationError(
    `Invalid NEXT_PUBLIC_CARDANO_NETWORK="${raw}". Expected "preprod" or "preview".`
  );
}

export function parseEvidenceApiUrl(raw: string | undefined): string {
  const value = (raw ?? "").trim() || "/api/evidence";
  if (value.startsWith("/") && !value.startsWith("//")) {
    if (value.includes("..") || value.includes("\\")) {
      throw new ConfigurationError(
        `Invalid NEXT_PUBLIC_EVIDENCE_API_URL="${raw}". Path traversal is not allowed.`
      );
    }
    return value.replace(/\/+$/, "") || "/api/evidence";
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("Unsupported protocol");
    }
    if (parsed.username || parsed.password) {
      throw new Error("Embedded credentials are not allowed in public API URL");
    }
    return value.replace(/\/+$/, "");
  } catch (err) {
    if (err instanceof ConfigurationError) throw err;
    throw new ConfigurationError(
      `Invalid NEXT_PUBLIC_EVIDENCE_API_URL="${raw}". Expected a local proxy path (/api/evidence) or http:// / https:// URL without credentials.`
    );
  }
}

/**
 * Validates the server-only upstream Evidence API URL for the restricted proxy.
 * Restricted strictly to HTTP or HTTPS on localhost or 127.0.0.1 for local demo safety.
 */
export function parseEvidenceUpstreamUrl(raw: string | undefined): string {
  const value = (raw ?? "").trim() || "http://127.0.0.1:3002";
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new ConfigurationError(
        `Invalid EVIDENCE_API_UPSTREAM protocol "${parsed.protocol}". Expected http: or https:.`
      );
    }
    if (parsed.username || parsed.password) {
      throw new ConfigurationError(
        "EVIDENCE_API_UPSTREAM must not contain embedded credentials."
      );
    }
    if (parsed.search || parsed.hash) {
      throw new ConfigurationError(
        "EVIDENCE_API_UPSTREAM must not contain query strings or fragments."
      );
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== "127.0.0.1" && host !== "localhost") {
      throw new ConfigurationError(
        `Invalid EVIDENCE_API_UPSTREAM host "${parsed.hostname}". Restricted to localhost or 127.0.0.1 for this local demo.`
      );
    }
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch (err) {
    if (err instanceof ConfigurationError) throw err;
    throw new ConfigurationError(
      `Invalid EVIDENCE_API_UPSTREAM="${raw}". Expected http://127.0.0.1:3002 or http://localhost:<port>.`
    );
  }
}

export function getAppConfig(): AppConfig {
  const adapterMode = parseAdapterMode(process.env.NEXT_PUBLIC_ADAPTER_MODE);
  const evidenceMode = parseEvidenceMode(process.env.NEXT_PUBLIC_EVIDENCE_MODE);
  const cardanoProvider = parseCardanoProviderMode(
    process.env.NEXT_PUBLIC_CARDANO_PROVIDER ?? process.env.CARDANO_PROVIDER_MODE
  );
  const evidenceApiUrl = parseEvidenceApiUrl(
    process.env.NEXT_PUBLIC_EVIDENCE_API_URL
  );
  const rawNetwork = process.env.NEXT_PUBLIC_CARDANO_NETWORK;
  const cardanoNetwork =
    !rawNetwork?.trim() &&
    (cardanoProvider === "preview" || cardanoProvider === "preprod")
      ? cardanoProvider
      : parseCardanoNetwork(rawNetwork);

  if (
    (cardanoProvider === "preview" || cardanoProvider === "preprod") &&
    cardanoProvider !== cardanoNetwork
  ) {
    throw new ConfigurationError(
      `Cardano provider "${cardanoProvider}" does not match NEXT_PUBLIC_CARDANO_NETWORK="${cardanoNetwork}". Do not mix Preview and Preprod.`
    );
  }

  const explorerBaseUrl = (process.env.NEXT_PUBLIC_EXPLORER_BASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");

  const isEvidenceMockMode = evidenceMode === "mock";
  const isChainMockMode = adapterMode === "mock";
  const isCardanoConfigured =
    adapterMode === "real" && cardanoProvider !== "none";

  return {
    evidenceMode,
    adapterMode,
    cardanoProvider,
    evidenceApiUrl,
    cardanoNetwork,
    explorerBaseUrl,
    isEvidenceMockMode,
    isChainMockMode,
    isCardanoConfigured,
    isMockMode: isEvidenceMockMode && isChainMockMode,
  };
}

export function assertMockModeOnly(actionName = "This mock action"): AppConfig {
  const config = getAppConfig();
  if (!config.isMockMode) {
    throw new NotIntegratedError(
      `${actionName} is available only in mock mode.`
    );
  }
  return config;
}
