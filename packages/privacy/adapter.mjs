import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { submitCallTx } from "@midnightntwrk/midnight-js-contracts";
import { Transaction } from "@midnightntwrk/midnight-js-protocol/v9";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import { ContractState } from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import { Contract, ledger, pureCircuits } from "./dist/battery/contract/index.js";

const circuitId = "proveEligibility";
const expectedVerifierKey = readFileSync(new URL("./dist/battery/keys/proveEligibility.verifier", import.meta.url));
export const batteryArtifactsPath = fileURLToPath(new URL("./dist/battery/", import.meta.url));
export const compiledBatteryContract = CompiledContract.make("BatteryEligibility", Contract).pipe(
  CompiledContract.withVacantWitnesses,
  CompiledContract.withCompiledFileAssets(batteryArtifactsPath),
);
export const BATTERY_POLICY_HASH = createHash("sha256")
  .update("trustnexus.midnight.battery.v1:80<=percentage<=100", "utf8")
  .digest("hex");

export const batteryCommitment = (batteryPercent, salt) => {
  if (!Number.isInteger(batteryPercent) || batteryPercent < 0 || batteryPercent > 100 ||
      !(salt instanceof Uint8Array) || salt.length !== 32) {
    throw new TypeError("Expected a battery percentage from 0 to 100 and a 32-byte salt");
  }
  return Buffer.from(pureCircuits.commitBattery(BigInt(batteryPercent), salt)).toString("hex");
};

const isDigest = (value) => typeof value === "string" && value.length === 64 && /^[0-9a-f]+$/.test(value);
const isTransactionId = (value) => typeof value === "string" && value.length === 66 && /^[0-9a-f]+$/.test(value);

export function createBatteryProofAdapter({ publicDataProvider, provingProviders, trustedReports }) {
  const trustedCommitments = new Map();
  for (const { contractAddress, commitment } of trustedReports) {
    if (!isDigest(contractAddress) || !isDigest(commitment) || trustedCommitments.has(contractAddress)) {
      throw new TypeError("Each trusted report requires a distinct contract address and a valid commitment");
    }
    trustedCommitments.set(contractAddress, commitment);
  }

  return {
    async proveEligibility({ contractAddress, batteryPercent, salt }, policyHash) {
      if (!provingProviders) throw new Error("Proving requires local wallet and proof server providers");
      if (policyHash !== BATTERY_POLICY_HASH || !trustedCommitments.has(contractAddress)) {
        throw new Error("Unsupported policy or untrusted Midnight report");
      }
      if (batteryCommitment(batteryPercent, salt) !== trustedCommitments.get(contractAddress)) {
        throw new Error("Battery report commitment mismatch");
      }
      const confirmed = await submitCallTx(provingProviders, {
        compiledContract: compiledBatteryContract,
        contractAddress,
        circuitId,
        args: [BigInt(batteryPercent), Uint8Array.from(salt)],
      });
      return { contractAddress, txId: confirmed.public.txId };
    },

    async verifyProof(proofRef, commitment, policyHash) {
      if (!isTransactionId(proofRef?.txId) || !isDigest(proofRef?.contractAddress) || !isDigest(commitment) ||
          policyHash !== BATTERY_POLICY_HASH || trustedCommitments.get(proofRef.contractAddress) !== commitment) {
        return false;
      }
      const { txId, contractAddress } = proofRef;
      const record = await publicDataProvider.watchForTxData(txId, { maxWaitMs: 10_000 });
      if (record.era !== "v9" || record.status !== "SucceedEntirely" || !record.identifiers.includes(txId)) {
        return false;
      }
      const transaction = record.tx.deserialize({ v9: Transaction });
      const isProofCall = [...(transaction.intents?.values() ?? [])].some((intent) =>
        intent.actions.some((action) => {
          const entryPoint = action.entryPoint;
          const name = entryPoint instanceof Uint8Array ? Buffer.from(entryPoint).toString("utf8") : entryPoint;
          return action.address === contractAddress && name === circuitId;
        })
      );
      if (!isProofCall) return false;

      const state = await publicDataProvider.queryContractState(contractAddress, {
        type: "blockHash", blockHash: record.blockHash,
      });
      if (!state) return false;
      const decoded = state.contractState.deserialize({ v9: ContractState });
      const onChainKey = decoded.operation(circuitId)?.verifierKey;
      if (!onChainKey || !expectedVerifierKey.equals(onChainKey)) return false;
      const report = ledger(decoded.data);
      return report.eligibilityProven && Buffer.from(report.reportCommitment).toString("hex") === commitment;
    },
  };
}
