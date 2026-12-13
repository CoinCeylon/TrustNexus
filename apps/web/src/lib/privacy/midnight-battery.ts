/**
 * Server-side Midnight battery threshold proof verification integration.
 *
 * Follows Member 4's adapter contract (`packages/privacy/adapter.d.mts`) and
 * `packages/privacy/HANDOFF.md`:
 * - Policy: 80%–100% battery reading under `BATTERY_POLICY_HASH`.
 * - Resolves expected commitment and trusted inspector deployments strictly on
 *   the server (`MIDNIGHT_TRUSTED_REPORTS_JSON`).
 * - Never trusts arbitrary browser-provided commitments or contract addresses.
 * - Never accepts or exposes private battery readings, salts, witnesses, or
 *   wallet secrets.
 * - Never fabricates Midnight proof references, txIds, or verified results.
 * - Reports `unavailable` clearly when compiled Compact artifacts, trusted
 *   deployment config, or the Midnight public indexer are unavailable.
 */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export interface BatteryProofRef {
  contractAddress: string;
  txId: string;
}

export interface TrustedBatteryReport {
  contractAddress: string;
  commitment: string;
  deviceId?: string;
  evidenceId?: string;
  inspectorLabel?: string;
}

export interface MidnightVerifierDeps {
  createBatteryProofAdapter: (config: {
    publicDataProvider: unknown;
    trustedReports: readonly { contractAddress: string; commitment: string }[];
  }) => {
    verifyProof(
      proofRef: BatteryProofRef,
      commitment: string,
      policyHash: string
    ): Promise<boolean>;
  };
  publicDataProvider: unknown;
  policyHash?: string;
}

export type MidnightVerificationOutcome = "verified" | "rejected" | "unavailable";

export interface MidnightBatteryVerificationResponse {
  outcome: MidnightVerificationOutcome;
  verified: boolean;
  code: string;
  label: string;
  message: string;
  policyHash: string;
  threshold: string;
  checkedAtMs: number;
  contractAddress?: string;
  txId?: string;
  deviceId?: string;
  evidenceId?: string;
  inspectorLabel?: string;
  simulated: false;
}

export interface MidnightInfrastructureStatus {
  status: "ready" | "unavailable";
  policyHash: string;
  threshold: string;
  artifactsAvailable: boolean;
  indexerConfigured: boolean;
  indexerSummary: string;
  trustedDeploymentsCount: number;
  trustedDeployments: Array<{
    contractAddress: string;
    deviceId?: string;
    evidenceId?: string;
    inspectorLabel?: string;
  }>;
  reason: string;
}

export interface VerifyMidnightBatteryInput {
  deviceId?: unknown;
  evidenceId?: unknown;
  contractAddress?: unknown;
  txId?: unknown;
  policyHash?: unknown;
  expectedCommitment?: unknown;
  /** Optional raw payload check for rejecting private witness fields. */
  rawBody?: Record<string, unknown>;
}

export const MIDNIGHT_BATTERY_POLICY_ID =
  "trustnexus.midnight.battery.v1:80<=percentage<=100";

export const BATTERY_POLICY_HASH = createHash("sha256")
  .update(MIDNIGHT_BATTERY_POLICY_ID, "utf8")
  .digest("hex");

export const BATTERY_POLICY_THRESHOLD = "80%–100%";
export const VERIFIED_DEVNET_LABEL =
  "Battery threshold proof verified on Midnight devnet";

const DIGEST_64_HEX = /^[0-9a-f]{64}$/;
const TX_ID_66_HEX = /^[0-9a-f]{66}$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVIDENCE_ID_REGEX = /^[A-Za-z0-9_-]{1,100}$/;

const FORBIDDEN_PRIVATE_KEYS = new Set([
  "batterypercent",
  "batteryreading",
  "reading",
  "salt",
  "salthex",
  "witness",
  "witnesses",
  "privatestate",
  "seed",
  "mnemonic",
  "privatekey",
  "walletsecret",
]);

export function isDigest64Hex(value: unknown): value is string {
  return typeof value === "string" && DIGEST_64_HEX.test(value);
}

export function isMidnightTxId(value: unknown): value is string {
  return typeof value === "string" && TX_ID_66_HEX.test(value);
}

export function containsForbiddenPrivateFields(
  value: unknown,
  depth = 0
): string | null {
  if (depth > 16 || value === null || typeof value !== "object") {
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = containsForbiddenPrivateFields(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const obj = value as Record<string, unknown>;
  for (const [key, nested] of Object.entries(obj)) {
    if (FORBIDDEN_PRIVATE_KEYS.has(key.toLowerCase())) {
      return key;
    }
    const found = containsForbiddenPrivateFields(nested, depth + 1);
    if (found) return found;
  }
  return null;
}

export function resolvePrivacyPackageRoot(startDir = process.cwd()): string | null {
  const candidates = [
    path.resolve(startDir, "packages", "privacy"),
    path.resolve(startDir, "..", "..", "packages", "privacy"),
    path.resolve(startDir, "..", "packages", "privacy"),
  ];
  for (const candidate of candidates) {
    if (existsSync(path.join(candidate, "adapter.mjs"))) {
      return candidate;
    }
  }
  return null;
}

export function hasCompiledBatteryArtifacts(privacyRoot: string | null): boolean {
  if (!privacyRoot) return false;
  return (
    existsSync(path.join(privacyRoot, "dist", "battery", "contract", "index.js")) &&
    existsSync(
      path.join(privacyRoot, "dist", "battery", "keys", "proveEligibility.verifier")
    )
  );
}

export function parseMidnightIndexerConfig(
  env: Record<string, string | undefined> = process.env
): {
  valid: boolean;
  httpUrl: string;
  wsUrl: string;
  summary: string;
  error?: string;
} {
  const rawHttp = (env.MIDNIGHT_INDEXER_URL ?? "").trim() || "http://127.0.0.1:8088/api/v4/graphql";
  const rawWs = (env.MIDNIGHT_INDEXER_WS_URL ?? "").trim() || "ws://127.0.0.1:8088/api/v4/graphql/ws";

  try {
    const httpParsed = new URL(rawHttp);
    if (httpParsed.protocol !== "http:" && httpParsed.protocol !== "https:") {
      return {
        valid: false,
        httpUrl: rawHttp,
        wsUrl: rawWs,
        summary: "Invalid MIDNIGHT_INDEXER_URL protocol",
        error: "MIDNIGHT_INDEXER_URL must use http: or https:.",
      };
    }
    if (httpParsed.username || httpParsed.password) {
      return {
        valid: false,
        httpUrl: rawHttp,
        wsUrl: rawWs,
        summary: "Credentials disallowed in MIDNIGHT_INDEXER_URL",
        error: "MIDNIGHT_INDEXER_URL must not embed credentials.",
      };
    }
    const wsParsed = new URL(rawWs);
    if (wsParsed.protocol !== "ws:" && wsParsed.protocol !== "wss:") {
      return {
        valid: false,
        httpUrl: rawHttp,
        wsUrl: rawWs,
        summary: "Invalid MIDNIGHT_INDEXER_WS_URL protocol",
        error: "MIDNIGHT_INDEXER_WS_URL must use ws: or wss:.",
      };
    }
    if (wsParsed.username || wsParsed.password) {
      return {
        valid: false,
        httpUrl: rawHttp,
        wsUrl: rawWs,
        summary: "Credentials disallowed in MIDNIGHT_INDEXER_WS_URL",
        error: "MIDNIGHT_INDEXER_WS_URL must not embed credentials.",
      };
    }
    return {
      valid: true,
      httpUrl: rawHttp,
      wsUrl: rawWs,
      summary: `${httpParsed.origin}${httpParsed.pathname}`,
    };
  } catch {
    return {
      valid: false,
      httpUrl: rawHttp,
      wsUrl: rawWs,
      summary: "Invalid Midnight indexer URL",
      error: "Invalid MIDNIGHT_INDEXER_URL or MIDNIGHT_INDEXER_WS_URL.",
    };
  }
}

/**
 * Parses server-configured trusted inspector deployments from
 * `MIDNIGHT_TRUSTED_REPORTS_JSON`.
 * Never reads browser-supplied allowlists or NEXT_PUBLIC_* variables.
 */
export function parseTrustedBatteryReports(
  rawJson: string | undefined
): { reports: TrustedBatteryReport[]; error?: string } {
  const trimmed = (rawJson ?? "").trim();
  if (!trimmed) {
    return { reports: [] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      reports: [],
      error: "MIDNIGHT_TRUSTED_REPORTS_JSON is not valid JSON.",
    };
  }

  if (!Array.isArray(parsed)) {
    return {
      reports: [],
      error: "MIDNIGHT_TRUSTED_REPORTS_JSON must be a JSON array.",
    };
  }

  const seen = new Set<string>();
  const reports: TrustedBatteryReport[] = [];

  for (const item of parsed) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return {
        reports: [],
        error: "Each MIDNIGHT_TRUSTED_REPORTS_JSON entry must be an object.",
      };
    }
    const rec = item as Record<string, unknown>;
    if (!isDigest64Hex(rec.contractAddress) || !isDigest64Hex(rec.commitment)) {
      return {
        reports: [],
        error:
          "Each trusted Midnight report requires 64-char lowercase hex contractAddress and commitment.",
      };
    }
    if (seen.has(rec.contractAddress)) {
      return {
        reports: [],
        error:
          "MIDNIGHT_TRUSTED_REPORTS_JSON contains duplicate contractAddress entries.",
      };
    }
    if (
      rec.deviceId !== undefined &&
      (typeof rec.deviceId !== "string" || !UUID_REGEX.test(rec.deviceId))
    ) {
      return {
        reports: [],
        error: "Trusted Midnight report deviceId must be a valid UUID.",
      };
    }
    if (
      rec.evidenceId !== undefined &&
      (typeof rec.evidenceId !== "string" ||
        !EVIDENCE_ID_REGEX.test(rec.evidenceId))
    ) {
      return {
        reports: [],
        error:
          "Trusted Midnight report evidenceId must be 1–100 ASCII letters, digits, hyphens, or underscores.",
      };
    }
    if (
      rec.inspectorLabel !== undefined &&
      (typeof rec.inspectorLabel !== "string" ||
        rec.inspectorLabel.trim().length === 0 ||
        rec.inspectorLabel.length > 100)
    ) {
      return {
        reports: [],
        error: "Trusted Midnight report inspectorLabel must be 1–100 characters.",
      };
    }
    seen.add(rec.contractAddress);
    reports.push({
      contractAddress: rec.contractAddress,
      commitment: rec.commitment,
      ...(typeof rec.deviceId === "string" ? { deviceId: rec.deviceId } : {}),
      ...(typeof rec.evidenceId === "string"
        ? { evidenceId: rec.evidenceId }
        : {}),
      ...(typeof rec.inspectorLabel === "string"
        ? { inspectorLabel: rec.inspectorLabel.trim() }
        : {}),
    });
  }

  return { reports };
}

export function getMidnightInfrastructureStatus(
  env: Record<string, string | undefined> = process.env,
  privacyRootOverride?: string | null
): MidnightInfrastructureStatus {
  const privacyRoot =
    privacyRootOverride === undefined
      ? resolvePrivacyPackageRoot()
      : privacyRootOverride;
  const artifactsAvailable = hasCompiledBatteryArtifacts(privacyRoot);
  const indexer = parseMidnightIndexerConfig(env);
  const trusted = parseTrustedBatteryReports(env.MIDNIGHT_TRUSTED_REPORTS_JSON);

  const reasons: string[] = [];
  if (!artifactsAvailable) {
    reasons.push(
      "Compiled Compact contract artifacts (packages/privacy/dist/battery) are not present."
    );
  }
  if (!indexer.valid) {
    reasons.push(indexer.error ?? "Midnight indexer configuration is invalid.");
  }
  if (trusted.error) {
    reasons.push(trusted.error);
  } else if (trusted.reports.length === 0) {
    reasons.push(
      "No server-configured trusted inspector deployments (MIDNIGHT_TRUSTED_REPORTS_JSON) are loaded."
    );
  }

  const ready =
    artifactsAvailable &&
    indexer.valid &&
    !trusted.error &&
    trusted.reports.length > 0;

  return {
    status: ready ? "ready" : "unavailable",
    policyHash: BATTERY_POLICY_HASH,
    threshold: BATTERY_POLICY_THRESHOLD,
    artifactsAvailable,
    indexerConfigured: indexer.valid,
    indexerSummary: indexer.summary,
    trustedDeploymentsCount: trusted.reports.length,
    trustedDeployments: trusted.reports.map((r) => ({
      contractAddress: r.contractAddress,
      ...(r.deviceId ? { deviceId: r.deviceId } : {}),
      ...(r.evidenceId ? { evidenceId: r.evidenceId } : {}),
      ...(r.inspectorLabel ? { inspectorLabel: r.inspectorLabel } : {}),
    })),
    reason: ready
      ? "Compiled Compact artifacts, server allowlist, and indexer URL are configured."
      : reasons.join(" "),
  };
}

async function loadRuntimeMidnightDeps(
  privacyRoot: string,
  indexerHttpUrl: string,
  indexerWsUrl: string
): Promise<MidnightVerifierDeps> {
  const adapterUrl = pathToFileURL(path.join(privacyRoot, "adapter.mjs")).href;
  const indexerProviderPath = path.join(
    privacyRoot,
    "node_modules",
    "@midnightntwrk",
    "midnight-js-indexer-public-data-provider",
    "dist",
    "index.js"
  );

  // Runtime dynamic import prevents Next.js/Turbopack from bundling optional devnet artifacts at build time.
  const dynamicImport = new Function("u", "return import(u)") as (
    url: string
  ) => Promise<Record<string, unknown>>;

  const adapterMod = await dynamicImport(adapterUrl);
  let indexerMod: Record<string, unknown>;
  if (existsSync(indexerProviderPath)) {
    indexerMod = await dynamicImport(pathToFileURL(indexerProviderPath).href);
  } else {
    indexerMod = await dynamicImport(
      "@midnightntwrk/midnight-js-indexer-public-data-provider"
    );
  }

  const createBatteryProofAdapter = adapterMod.createBatteryProofAdapter as
    | MidnightVerifierDeps["createBatteryProofAdapter"]
    | undefined;
  const adapterPolicyHash =
    typeof adapterMod.BATTERY_POLICY_HASH === "string"
      ? adapterMod.BATTERY_POLICY_HASH
      : BATTERY_POLICY_HASH;
  const indexerPublicDataProvider = indexerMod.indexerPublicDataProvider as
    | ((httpUrl: string, wsUrl: string) => unknown)
    | undefined;

  if (
    typeof createBatteryProofAdapter !== "function" ||
    typeof indexerPublicDataProvider !== "function"
  ) {
    throw new Error("Midnight privacy adapter exports are unavailable.");
  }

  return {
    createBatteryProofAdapter,
    publicDataProvider: indexerPublicDataProvider(indexerHttpUrl, indexerWsUrl),
    policyHash: adapterPolicyHash,
  };
}

function buildResult(
  partial: Omit<
    MidnightBatteryVerificationResponse,
    "policyHash" | "threshold" | "checkedAtMs" | "simulated"
  > & { policyHash?: string }
): MidnightBatteryVerificationResponse {
  return {
    policyHash: partial.policyHash ?? BATTERY_POLICY_HASH,
    threshold: BATTERY_POLICY_THRESHOLD,
    checkedAtMs: Date.now(),
    simulated: false,
    ...partial,
  };
}

export async function verifyMidnightBatteryProof(
  input: VerifyMidnightBatteryInput,
  options?: {
    env?: Record<string, string | undefined>;
    trustedReportsOverride?: readonly TrustedBatteryReport[];
    depsOverride?: MidnightVerifierDeps;
    privacyRootOverride?: string | null;
  }
): Promise<{
  httpStatus: 200 | 400 | 503;
  body: MidnightBatteryVerificationResponse;
}> {
  const env = options?.env ?? process.env;

  if (input.rawBody) {
    const forbidden = containsForbiddenPrivateFields(input.rawBody);
    if (forbidden) {
      return {
        httpStatus: 400,
        body: buildResult({
          outcome: "rejected",
          verified: false,
          code: "PRIVATE_DATA_REJECTED",
          label: "Private battery witness data must not be sent",
          message:
            "Private battery readings, salts, witnesses, and wallet secrets must stay on the proving side and cannot be submitted to public verification.",
        }),
      };
    }
  }

  if (
    input.deviceId !== undefined &&
    input.deviceId !== "" &&
    (typeof input.deviceId !== "string" || !UUID_REGEX.test(input.deviceId))
  ) {
    return {
      httpStatus: 400,
      body: buildResult({
        outcome: "rejected",
        verified: false,
        code: "INVALID_DEVICE_ID",
        label: "Invalid device passport UUID",
        message: "Device passport ID must be a valid UUID.",
      }),
    };
  }

  const deviceId =
    typeof input.deviceId === "string" && input.deviceId.trim()
      ? input.deviceId.trim()
      : undefined;

  if (
    input.evidenceId !== undefined &&
    input.evidenceId !== "" &&
    (typeof input.evidenceId !== "string" ||
      !EVIDENCE_ID_REGEX.test(input.evidenceId.trim()))
  ) {
    return {
      httpStatus: 400,
      body: buildResult({
        outcome: "rejected",
        verified: false,
        code: "INVALID_EVIDENCE_ID",
        label: "Invalid inspection report ID",
        message:
          "Inspection report ID must contain 1–100 ASCII letters, digits, hyphens, or underscores.",
      }),
    };
  }

  const evidenceId =
    typeof input.evidenceId === "string" && input.evidenceId.trim()
      ? input.evidenceId.trim()
      : undefined;

  const contractAddress =
    typeof input.contractAddress === "string"
      ? input.contractAddress.trim()
      : "";
  const txId = typeof input.txId === "string" ? input.txId.trim() : "";

  if (!contractAddress || !txId) {
    return {
      httpStatus: 400,
      body: buildResult({
        outcome: "rejected",
        verified: false,
        code: "INVALID_REQUEST",
        label: "Incomplete Midnight proof reference",
        message:
          "Supply both a 64-character Midnight contract address and a 66-character Midnight transaction ID.",
      }),
    };
  }

  const submittedPolicyHash =
    input.policyHash === undefined || input.policyHash === ""
      ? BATTERY_POLICY_HASH
      : typeof input.policyHash === "string"
        ? input.policyHash.trim()
        : "";

  if (submittedPolicyHash !== BATTERY_POLICY_HASH) {
    return {
      httpStatus: 200,
      body: buildResult({
        outcome: "rejected",
        verified: false,
        code: "POLICY_HASH_MISMATCH",
        label: "Battery policy hash rejected",
        message: `Policy hash does not match the required TrueCircuit Midnight battery threshold policy (${BATTERY_POLICY_THRESHOLD}).`,
        contractAddress: isDigest64Hex(contractAddress)
          ? contractAddress
          : undefined,
        txId: isMidnightTxId(txId) ? txId : undefined,
      }),
    };
  }

  if (!isDigest64Hex(contractAddress) || !isMidnightTxId(txId)) {
    return {
      httpStatus: 200,
      body: buildResult({
        outcome: "rejected",
        verified: false,
        code: "INVALID_PROOF_REFERENCE",
        label: "Invalid Midnight proof reference",
        message:
          "Proof reference rejected: contractAddress must be 64 lowercase hex characters and txId must be 66 lowercase hex characters (including leading type byte).",
      }),
    };
  }

  const expectedCommitmentInput =
    input.expectedCommitment === undefined || input.expectedCommitment === ""
      ? undefined
      : typeof input.expectedCommitment === "string"
        ? input.expectedCommitment.trim()
        : "__INVALID__";

  if (
    expectedCommitmentInput !== undefined &&
    !isDigest64Hex(expectedCommitmentInput)
  ) {
    return {
      httpStatus: 200,
      body: buildResult({
        outcome: "rejected",
        verified: false,
        code: "INVALID_COMMITMENT",
        label: "Invalid battery commitment format",
        message:
          "Expected commitment must be a 64-character lowercase hexadecimal digest.",
        contractAddress,
        txId,
      }),
    };
  }

  const trustedParsed = options?.trustedReportsOverride
    ? { reports: [...options.trustedReportsOverride] }
    : parseTrustedBatteryReports(env.MIDNIGHT_TRUSTED_REPORTS_JSON);

  if ("error" in trustedParsed && trustedParsed.error) {
    return {
      httpStatus: 503,
      body: buildResult({
        outcome: "unavailable",
        verified: false,
        code: "ALLOWLIST_CONFIG_ERROR",
        label: "Midnight verification unavailable",
        message: trustedParsed.error,
        contractAddress,
        txId,
      }),
    };
  }

  const trustedReports = trustedParsed.reports;
  if (trustedReports.length === 0) {
    return {
      httpStatus: 503,
      body: buildResult({
        outcome: "unavailable",
        verified: false,
        code: "NO_TRUSTED_DEPLOYMENTS",
        label: "Midnight verification unavailable",
        message:
          "Midnight verification is unavailable: no server-configured trusted inspector deployments are loaded (MIDNIGHT_TRUSTED_REPORTS_JSON).",
        contractAddress,
        txId,
      }),
    };
  }

  const trustedEntry = trustedReports.find(
    (r) => r.contractAddress === contractAddress
  );
  if (!trustedEntry) {
    return {
      httpStatus: 200,
      body: buildResult({
        outcome: "rejected",
        verified: false,
        code: "UNTRUSTED_INSPECTOR_DEPLOYMENT",
        label: "Untrusted Midnight inspector deployment",
        message:
          "Verification rejected: this contract address is not in the server allowlist of trusted inspector deployments.",
        contractAddress,
        txId,
      }),
    };
  }

  if (trustedEntry.deviceId && trustedEntry.deviceId !== deviceId) {
    return {
      httpStatus: 200,
      body: buildResult({
        outcome: "rejected",
        verified: false,
        code: "DEVICE_DEPLOYMENT_MISMATCH",
        label: "Deployment bound to a different device passport",
        message:
          "Verification rejected: this trusted inspector deployment is bound to a specific device passport and does not match.",
        contractAddress,
        txId,
      }),
    };
  }

  if (trustedEntry.evidenceId && trustedEntry.evidenceId !== evidenceId) {
    return {
      httpStatus: 200,
      body: buildResult({
        outcome: "rejected",
        verified: false,
        code: "INSPECTION_REPORT_MISMATCH",
        label: "Deployment bound to a different inspection report",
        message:
          "Verification rejected: this trusted inspector deployment is bound to a specific inspection report and does not match.",
        contractAddress,
        txId,
        deviceId: trustedEntry.deviceId ?? deviceId,
      }),
    };
  }

  // Server resolves commitment from its trusted allowlist; browser input can only
  // fail a cross-check, never override the server's expected commitment.
  if (
    expectedCommitmentInput !== undefined &&
    expectedCommitmentInput !== trustedEntry.commitment
  ) {
    return {
      httpStatus: 200,
      body: buildResult({
        outcome: "rejected",
        verified: false,
        code: "COMMITMENT_MISMATCH",
        label: "Battery commitment mismatch",
        message:
          "Verification rejected: supplied commitment does not match the server-resolved commitment for this trusted deployment.",
        contractAddress,
        txId,
        deviceId: trustedEntry.deviceId ?? deviceId,
        evidenceId: trustedEntry.evidenceId ?? evidenceId,
        inspectorLabel: trustedEntry.inspectorLabel,
      }),
    };
  }

  let deps = options?.depsOverride;
  if (!deps) {
    const privacyRoot =
      options?.privacyRootOverride === undefined
        ? resolvePrivacyPackageRoot()
        : options.privacyRootOverride;

    if (!hasCompiledBatteryArtifacts(privacyRoot) || !privacyRoot) {
      return {
        httpStatus: 503,
        body: buildResult({
          outcome: "unavailable",
          verified: false,
          code: "ARTIFACTS_MISSING",
          label: "Midnight verification unavailable",
          message:
            "Midnight verification is unavailable: compiled Compact artifacts (packages/privacy/dist/battery) are missing. Compile contracts/midnight/battery.compact with Compact 0.37.0 and start Midnight devnet services.",
          contractAddress,
          txId,
          inspectorLabel: trustedEntry.inspectorLabel,
        }),
      };
    }

    const indexer = parseMidnightIndexerConfig(env);
    if (!indexer.valid) {
      return {
        httpStatus: 503,
        body: buildResult({
          outcome: "unavailable",
          verified: false,
          code: "INDEXER_CONFIG_ERROR",
          label: "Midnight verification unavailable",
          message:
            indexer.error ?? "Midnight indexer configuration is invalid.",
          contractAddress,
          txId,
          inspectorLabel: trustedEntry.inspectorLabel,
        }),
      };
    }

    try {
      deps = await loadRuntimeMidnightDeps(
        privacyRoot,
        indexer.httpUrl,
        indexer.wsUrl
      );
    } catch (err) {
      return {
        httpStatus: 503,
        body: buildResult({
          outcome: "unavailable",
          verified: false,
          code: "ADAPTER_UNAVAILABLE",
          label: "Midnight verification unavailable",
          message:
            err instanceof Error
              ? `Midnight privacy adapter unavailable: ${err.message}`
              : "Midnight privacy adapter unavailable.",
          contractAddress,
          txId,
          inspectorLabel: trustedEntry.inspectorLabel,
        }),
      };
    }
  }

  const effectivePolicyHash = deps.policyHash ?? BATTERY_POLICY_HASH;
  if (effectivePolicyHash !== BATTERY_POLICY_HASH) {
    return {
      httpStatus: 503,
      body: buildResult({
        outcome: "unavailable",
        verified: false,
        code: "POLICY_CONFIG_MISMATCH",
        label: "Midnight verification unavailable",
        message: "Adapter policy hash does not match configured policy.",
        contractAddress,
        txId,
      }),
    };
  }

  try {
    const adapter = deps.createBatteryProofAdapter({
      publicDataProvider: deps.publicDataProvider,
      trustedReports: trustedReports.map((r) => ({
        contractAddress: r.contractAddress,
        commitment: r.commitment,
      })),
    });

    const verified = await adapter.verifyProof(
      { contractAddress, txId },
      trustedEntry.commitment,
      BATTERY_POLICY_HASH
    );

    if (!verified) {
      return {
        httpStatus: 200,
        body: buildResult({
          outcome: "rejected",
          verified: false,
          code: "PROOF_VERIFICATION_FAILED",
          label: "Midnight proof verification rejected",
          message:
            "Midnight proof verification failed: the transaction did not confirm a valid proveEligibility call matching the circuit verifier key, sealed commitment, and 80%–100% eligibility threshold.",
          contractAddress,
          txId,
          inspectorLabel: trustedEntry.inspectorLabel,
        }),
      };
    }

    return {
      httpStatus: 200,
      body: buildResult({
        outcome: "verified",
        verified: true,
        code: "VERIFIED",
        label: VERIFIED_DEVNET_LABEL,
        message:
          "Verified on Midnight public indexer: the committed synthetic battery reading satisfied the 80%–100% threshold policy under a trusted inspector deployment.",
        contractAddress,
        txId,
        deviceId: trustedEntry.deviceId ?? deviceId,
        evidenceId: trustedEntry.evidenceId ?? evidenceId,
        inspectorLabel: trustedEntry.inspectorLabel,
      }),
    };
  } catch {
    return {
      httpStatus: 503,
      body: buildResult({
        outcome: "unavailable",
        verified: false,
        code: "INDEXER_UNAVAILABLE",
        label: "Midnight verification unavailable",
        message:
          "Midnight public indexer could not verify this transaction (service offline, unreachable, or lookup timed out).",
        contractAddress,
        txId,
        deviceId: trustedEntry.deviceId ?? deviceId,
        evidenceId: trustedEntry.evidenceId ?? evidenceId,
        inspectorLabel: trustedEntry.inspectorLabel,
      }),
    };
  }
}
