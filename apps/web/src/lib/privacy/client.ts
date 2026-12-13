/**
 * Browser-safe client helpers and policy constants for Midnight battery
 * threshold proof verification (`/api/privacy/battery/verify`).
 *
 * Contains no Node.js APIs, no private witnesses/salts, and no secrets.
 */

export const MIDNIGHT_BATTERY_POLICY_HASH =
  "498ea5d08b4993fba880dc5206d187ffa97817a57a608876d1b998c9a09959f9";

export const MIDNIGHT_BATTERY_THRESHOLD = "80%–100%";

export type MidnightVerificationOutcome = "verified" | "rejected" | "unavailable";

export interface MidnightBatteryVerificationResult {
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

export interface MidnightInfrastructureStatusDto {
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

export interface VerifyMidnightBatteryClientInput {
  deviceId?: string;
  evidenceId?: string;
  contractAddress: string;
  txId: string;
  policyHash?: string;
  expectedCommitment?: string;
}

export async function fetchMidnightBatteryStatus(
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<MidnightInfrastructureStatusDto> {
  const res = await fetchImpl("/api/privacy/battery/verify", {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      `Midnight status check failed (HTTP ${res.status}).`
    );
  }
  return (await res.json()) as MidnightInfrastructureStatusDto;
}

export async function verifyMidnightBatteryOnServer(
  input: VerifyMidnightBatteryClientInput,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<MidnightBatteryVerificationResult> {
  const payload: Record<string, string> = {
    contractAddress: input.contractAddress.trim(),
    txId: input.txId.trim(),
  };
  if (input.deviceId?.trim()) {
    payload.deviceId = input.deviceId.trim();
  }
  if (input.evidenceId?.trim()) {
    payload.evidenceId = input.evidenceId.trim();
  }
  if (input.policyHash?.trim()) {
    payload.policyHash = input.policyHash.trim();
  }
  if (input.expectedCommitment?.trim()) {
    payload.expectedCommitment = input.expectedCommitment.trim();
  }

  const res = await fetchImpl("/api/privacy/battery/verify", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    cache: "no-store",
    body: JSON.stringify(payload),
  });

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new Error(
      `Midnight verification endpoint returned invalid JSON (HTTP ${res.status}).`
    );
  }

  if (
    data &&
    typeof data === "object" &&
    "outcome" in data &&
    "verified" in data &&
    "message" in data
  ) {
    return data as MidnightBatteryVerificationResult;
  }

  throw new Error(
    `Midnight verification failed with HTTP ${res.status}.`
  );
}
