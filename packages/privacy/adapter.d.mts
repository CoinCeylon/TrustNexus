import type { submitCallTx } from "@midnightntwrk/midnight-js-contracts";
import type { indexerPublicDataProvider } from "@midnightntwrk/midnight-js-indexer-public-data-provider";

export interface BatteryProofRef {
  contractAddress: string;
  txId: string;
}

export interface TrustedBatteryReport {
  contractAddress: string;
  commitment: string;
}

export interface PrivateBatteryEvidence {
  contractAddress: string;
  batteryPercent: number;
  salt: Uint8Array;
}

export const BATTERY_POLICY_HASH: string;
export const batteryArtifactsPath: string;
export function batteryCommitment(batteryPercent: number, salt: Uint8Array): string;

export function createBatteryProofAdapter(config: {
  publicDataProvider: Pick<ReturnType<typeof indexerPublicDataProvider>, "watchForTxData" | "queryContractState">;
  provingProviders?: Parameters<typeof submitCallTx>[0];
  trustedReports: readonly TrustedBatteryReport[];
}): {
  proveEligibility(evidence: PrivateBatteryEvidence, policyHash: string): Promise<BatteryProofRef>;
  verifyProof(proofRef: BatteryProofRef, commitment: string, policyHash: string): Promise<boolean>;
};
