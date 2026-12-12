/**
 * Deterministic mock implementation of ChainAdapter for Phases 1–3.
 *
 * Enforces state transitions, PKH actor checks (temporary mock-only assumption
 * pending Member 1 confirmation), expiry/refund rules, and atomic-style mock
 * failure preservation without touching wallets, smart contracts, or Cardano.
 */

import type {
  ChainAdapter,
  DecideClaimInput,
  FundWarrantyInput,
  OpenClaimInput,
  RefundWarrantyInput,
  WarrantyDetailsResult,
} from "@/lib/adapters/types";
import {
  DEMO_WARRANTY_POLICY,
  SIMULATED_HASHES,
} from "@/lib/mock/fixtures";
import {
  appendMockClaim,
  appendMockWarranty,
  getAllMockClaims,
  getAllMockDevices,
  getAllMockEvidences,
  getAllMockWarranties,
  getAllPrivateClaimEvidences,
  getMockClockNowMs,
  updateMockClaim,
  updateMockWarranty,
} from "@/lib/mock/mock-store";
import type { Claim, TxResult, Warranty } from "@/types/shared.temp";

const SUBMITTED_STEP_MS = 80;
const CONFIRM_STEP_MS = 120;
const PKH_HEX_56 = /^[0-9a-f]{56}$/;
const HEX_64 = /^[0-9a-f]{64}$/;

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildDeterministicTxHash(seed: string, sequence: number): string {
  let acc = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    acc ^= seed.charCodeAt(i);
    acc = Math.imul(acc, 0x01000193);
  }
  const partA = (acc >>> 0).toString(16).padStart(8, "0");
  const partB = sequence.toString(16).padStart(8, "0");
  return `${partA}${partB}`.repeat(4).slice(0, 64).toLowerCase();
}

function failTx(error: string): TxResult {
  return {
    txHash: SIMULATED_HASHES.TX_SIM_FAILED,
    state: "failed",
    error,
  };
}

export class MockChainAdapter implements ChainAdapter {
  async listWarranties(): Promise<Warranty[]> {
    return getAllMockWarranties();
  }

  async listClaims(): Promise<Claim[]> {
    return getAllMockClaims();
  }

  async fundWarranty(input: FundWarrantyInput): Promise<TxResult> {
    await pause(SUBMITTED_STEP_MS);

    if (!PKH_HEX_56.test(input.actorPkh)) {
      return failTx(
        "SIMULATED REJECTION (fundWarranty): actorPkh must be a 56-character lowercase hex public-key hash."
      );
    }
    if (
      !PKH_HEX_56.test(input.buyerPkh) ||
      !PKH_HEX_56.test(input.sellerPkh) ||
      !PKH_HEX_56.test(input.inspectorPkh)
    ) {
      return failTx(
        "SIMULATED REJECTION (fundWarranty): Buyer, seller, and inspector PKHs must be 56-character lowercase hex."
      );
    }
    // Addendum I: enforce actorPkh === sellerPkh inside MockChainAdapter
    if (input.actorPkh !== input.sellerPkh) {
      return failTx(
        "SIMULATED UNAUTHORIZED SELLER (fundWarranty): Simulated actorPkh does not match warranty sellerPkh."
      );
    }
    if (
      !HEX_64.test(input.policyHash) ||
      !HEX_64.test(input.evidenceCommitment)
    ) {
      return failTx(
        "SIMULATED REJECTION (fundWarranty): Policy hash and evidence commitment must be 64-character lowercase hex."
      );
    }
    if (input.collateralLovelace !== DEMO_WARRANTY_POLICY.COLLATERAL_LOVELACE) {
      return failTx(
        `SIMULATED REJECTION (fundWarranty): Fixed demo collateral must be "${DEMO_WARRANTY_POLICY.COLLATERAL_LOVELACE}" lovelace (25 simulated test ADA).`
      );
    }

    const nowMs = getMockClockNowMs();
    if (!Number.isFinite(input.expiryMs) || input.expiryMs <= nowMs) {
      return failTx(
        "SIMULATED REJECTION (fundWarranty): Warranty expiry timestamp must be in the future relative to the demo clock."
      );
    }

    const deviceExists = getAllMockDevices().some(
      (d) => d.deviceId === input.deviceId
    );
    if (!deviceExists) {
      return failTx(
        `SIMULATED REJECTION (fundWarranty): Device passport "${input.deviceId}" not found.`
      );
    }

    // Phase 4A correction: MVP enforces ONE WARRANTY PER DEVICE across ALL states
    // (ACTIVE, CLAIM_OPEN, PAID, REFUNDED).
    const existingWarranty = getAllMockWarranties().find(
      (w) => w.deviceId === input.deviceId
    );
    if (existingWarranty) {
      return failTx(
        `SIMULATED DUPLICATE BLOCKED (fundWarranty): Device already has a warranty (${existingWarranty.warrantyId} in state ${existingWarranty.state}). MVP allows one warranty per device.`
      );
    }

    const seq = getAllMockWarranties().length + 1;
    const txHash =
      input.simulateTxState === "submitted"
        ? SIMULATED_HASHES.TX_SIM_SUBMITTED
        : buildDeterministicTxHash(`fund:${input.deviceId}`, seq);

    input.onTxStateChange?.({ txHash, state: "submitted" });

    if (input.simulateTxState === "submitted") {
      return { txHash, state: "submitted" };
    }

    await pause(CONFIRM_STEP_MS);

    if (input.simulateTxState === "failed") {
      const failed = failTx(
        "SIMULATED TX FAILURE (fundWarranty): Mock adapter simulated transaction rejection. No warranty was created."
      );
      input.onTxStateChange?.(failed);
      return failed;
    }

    const warrantyId = `warr-sim-${String(seq).padStart(4, "0")}-funded`;
    const newWarranty: Warranty = {
      warrantyId,
      deviceId: input.deviceId,
      buyerPkh: input.buyerPkh,
      sellerPkh: input.sellerPkh,
      inspectorPkh: input.inspectorPkh,
      policyHash: input.policyHash,
      evidenceCommitment: input.evidenceCommitment,
      collateralLovelace: input.collateralLovelace,
      expiryMs: input.expiryMs,
      state: "ACTIVE",
      utxoRef: `${txHash}#0`,
      txHash,
      policySummary:
        input.policySummary?.trim() ||
        DEMO_WARRANTY_POLICY.DEFAULT_POLICY_SUMMARY,
      simulated: true,
    };

    appendMockWarranty(newWarranty);

    const confirmed: TxResult = { txHash, state: "confirmed" };
    input.onTxStateChange?.(confirmed);
    return confirmed;
  }

  async openClaim(input: OpenClaimInput): Promise<TxResult> {
    await pause(SUBMITTED_STEP_MS);

    if (!PKH_HEX_56.test(input.actorPkh)) {
      return failTx(
        "SIMULATED REJECTION (openClaim): actorPkh must be a 56-character lowercase hex public-key hash."
      );
    }

    const warranty = getAllMockWarranties().find(
      (w) => w.warrantyId === input.warrantyId
    );
    if (!warranty) {
      return failTx(
        `SIMULATED REJECTION (openClaim): Warranty "${input.warrantyId}" not found.`
      );
    }

    if (input.actorPkh !== warranty.buyerPkh) {
      return failTx(
        "SIMULATED UNAUTHORIZED BUYER (openClaim): Simulated actorPkh does not match warranty buyerPkh."
      );
    }

    if (warranty.state !== "ACTIVE") {
      return failTx(
        `SIMULATED INVALID STATE (openClaim): Claims can only be opened on ACTIVE warranties (current state: ${warranty.state}).`
      );
    }

    const nowMs = getMockClockNowMs();
    if (nowMs >= warranty.expiryMs) {
      return failTx(
        "SIMULATED EXPIRED WARRANTY (openClaim): Cannot open a claim at or after warranty expiry."
      );
    }

    const existingOpenClaim = getAllMockClaims().find(
      (c) => c.warrantyId === warranty.warrantyId && c.status === "OPEN"
    );
    if (existingOpenClaim) {
      return failTx(
        `SIMULATED DUPLICATE CLAIM (openClaim): Warranty already has an OPEN claim (${existingOpenClaim.claimId}).`
      );
    }

    const publicEv = getAllMockEvidences().find(
      (ev) => ev.evidenceId === input.evidenceId
    );
    const privateEv = getAllPrivateClaimEvidences().find(
      (ev) => ev.evidenceId === input.evidenceId
    );
    const evidenceDeviceId = publicEv?.deviceId ?? privateEv?.deviceId;

    if (!evidenceDeviceId) {
      return failTx(
        `SIMULATED MISSING EVIDENCE (openClaim): Evidence "${input.evidenceId}" was not found.`
      );
    }
    if (evidenceDeviceId !== warranty.deviceId) {
      return failTx(
        `SIMULATED EVIDENCE MISMATCH (openClaim): Evidence "${input.evidenceId}" belongs to device "${evidenceDeviceId}", not warranty device "${warranty.deviceId}".`
      );
    }

    if (
      !Number.isFinite(input.resolutionDeadlineMs) ||
      input.resolutionDeadlineMs <= nowMs
    ) {
      return failTx(
        "SIMULATED REJECTION (openClaim): Resolution deadline must be after current demo time."
      );
    }

    const seq = getAllMockClaims().length + 1;
    const txHash =
      input.simulateTxState === "submitted"
        ? SIMULATED_HASHES.TX_SIM_SUBMITTED
        : buildDeterministicTxHash(`openClaim:${warranty.warrantyId}`, seq);

    input.onTxStateChange?.({ txHash, state: "submitted" });

    if (input.simulateTxState === "submitted") {
      return { txHash, state: "submitted" };
    }

    await pause(CONFIRM_STEP_MS);

    if (input.simulateTxState === "failed") {
      const failed = failTx(
        "SIMULATED TX FAILURE (openClaim): Mock adapter rejected openClaim transaction. Warranty remains ACTIVE and no OPEN claim was created."
      );
      input.onTxStateChange?.(failed);
      return failed;
    }

    const claimId = `claim-sim-${String(seq).padStart(4, "0")}`;
    // Addendum J: never place private fault descriptions on chain-side Claim records.
    const newClaim: Claim = {
      claimId,
      warrantyId: warranty.warrantyId,
      evidenceId: input.evidenceId,
      status: "OPEN",
      openedAt: nowMs,
      resolutionDeadlineMs: input.resolutionDeadlineMs,
      decisionTxHash: null,
      simulated: true,
    };

    appendMockClaim(newClaim);
    updateMockWarranty(warranty.warrantyId, {
      state: "CLAIM_OPEN",
      txHash,
      utxoRef: `${txHash}#0`,
    });

    const confirmed: TxResult = { txHash, state: "confirmed" };
    input.onTxStateChange?.(confirmed);
    return confirmed;
  }

  async decideClaim(input: DecideClaimInput): Promise<TxResult> {
    await pause(SUBMITTED_STEP_MS);

    if (!PKH_HEX_56.test(input.actorPkh)) {
      return failTx(
        "SIMULATED REJECTION (decideClaim): actorPkh must be a 56-character lowercase hex public-key hash."
      );
    }

    const claim = getAllMockClaims().find((c) => c.claimId === input.claimId);
    if (!claim) {
      return failTx(
        `SIMULATED REJECTION (decideClaim): Claim "${input.claimId}" not found.`
      );
    }

    const warranty = getAllMockWarranties().find(
      (w) => w.warrantyId === input.warrantyId && w.warrantyId === claim.warrantyId
    );
    if (!warranty) {
      return failTx(
        `SIMULATED REJECTION (decideClaim): Linked warranty "${input.warrantyId}" not found.`
      );
    }

    if (input.actorPkh !== warranty.inspectorPkh) {
      return failTx(
        "SIMULATED UNAUTHORIZED INSPECTOR (decideClaim): Only the named warranty inspector PKH may adjudicate this claim."
      );
    }

    if (warranty.state === "PAID" || warranty.state === "REFUNDED") {
      return failTx(
        `SIMULATED TERMINAL STATE (decideClaim): Warranty is already in terminal state ${warranty.state}; further mutations are rejected.`
      );
    }

    if (claim.status !== "OPEN" || warranty.state !== "CLAIM_OPEN") {
      return failTx(
        `SIMULATED DUPLICATE ADJUDICATION BLOCKED (decideClaim): Claim status is ${claim.status} and warranty state is ${warranty.state}.`
      );
    }

    const reason = (input.decisionReason ?? "").trim();
    if (reason.length < 5) {
      return failTx(
        "SIMULATED REJECTION (decideClaim): Inspector decision explanation (at least 5 characters) is required."
      );
    }

    const seq = getAllMockClaims().length + 10;
    const txHash =
      input.simulateTxState === "submitted"
        ? SIMULATED_HASHES.TX_SIM_SUBMITTED
        : buildDeterministicTxHash(
            `decide:${claim.claimId}:${input.decision}`,
            seq
          );

    input.onTxStateChange?.({ txHash, state: "submitted" });

    if (input.simulateTxState === "submitted") {
      return { txHash, state: "submitted" };
    }

    await pause(CONFIRM_STEP_MS);

    if (input.simulateTxState === "failed") {
      const failed = failTx(
        `SIMULATED TX FAILURE (decideClaim:${input.decision}): Mock adapter simulated rejection. Claim remains OPEN and warranty remains CLAIM_OPEN.`
      );
      input.onTxStateChange?.(failed);
      return failed;
    }

    if (input.decision === "APPROVE") {
      updateMockClaim(claim.claimId, {
        status: "APPROVED",
        decisionTxHash: txHash,
        decisionNote: `SIMULATED APPROVED — ${reason}`,
      });
      updateMockWarranty(warranty.warrantyId, {
        state: "PAID",
        txHash,
      });
    } else {
      // Follows Project Plan Section 05 (CLAIM_OPEN -> ACTIVE preserving collateral until expiry).
      // Exact post-rejection refund semantics remain a proposed mock behavior pending M1 confirmation.
      updateMockClaim(claim.claimId, {
        status: "REJECTED",
        decisionTxHash: txHash,
        decisionNote: `SIMULATED REJECTED — ${reason}`,
      });
      updateMockWarranty(warranty.warrantyId, {
        state: "ACTIVE",
        txHash,
        utxoRef: `${txHash}#0`,
      });
    }

    const confirmed: TxResult = { txHash, state: "confirmed" };
    input.onTxStateChange?.(confirmed);
    return confirmed;
  }

  async refundWarranty(input: RefundWarrantyInput): Promise<TxResult> {
    await pause(SUBMITTED_STEP_MS);

    if (!PKH_HEX_56.test(input.actorPkh)) {
      return failTx(
        "SIMULATED REJECTION (refundWarranty): actorPkh must be a 56-character lowercase hex public-key hash."
      );
    }

    const warranty = getAllMockWarranties().find(
      (w) => w.warrantyId === input.warrantyId
    );
    if (!warranty) {
      return failTx(
        `SIMULATED REJECTION (refundWarranty): Warranty "${input.warrantyId}" not found.`
      );
    }

    if (input.actorPkh !== warranty.sellerPkh) {
      return failTx(
        "SIMULATED UNAUTHORIZED SELLER (refundWarranty): Simulated actorPkh does not match warranty sellerPkh."
      );
    }

    if (warranty.state === "PAID" || warranty.state === "REFUNDED") {
      return failTx(
        `SIMULATED TERMINAL STATE (refundWarranty): Warranty is already ${warranty.state}; further refunds are blocked.`
      );
    }

    const openClaim = getAllMockClaims().find(
      (c) => c.warrantyId === warranty.warrantyId && c.status === "OPEN"
    );
    if (warranty.state === "CLAIM_OPEN" || openClaim) {
      return failTx(
        "SIMULATED REFUND BLOCKED (refundWarranty): An OPEN claim locks collateral against unilateral seller refund, even if the resolution deadline has passed."
      );
    }

    const nowMs = getMockClockNowMs();
    if (nowMs < warranty.expiryMs) {
      return failTx(
        "SIMULATED REFUND UNAVAILABLE (refundWarranty): Seller refund is blocked prior to warranty expiry."
      );
    }

    const seq = getAllMockWarranties().length + 20;
    const txHash =
      input.simulateTxState === "submitted"
        ? SIMULATED_HASHES.TX_SIM_SUBMITTED
        : buildDeterministicTxHash(`refund:${warranty.warrantyId}`, seq);

    input.onTxStateChange?.({ txHash, state: "submitted" });

    if (input.simulateTxState === "submitted") {
      return { txHash, state: "submitted" };
    }

    await pause(CONFIRM_STEP_MS);

    if (input.simulateTxState === "failed") {
      const failed = failTx(
        "SIMULATED TX FAILURE (refundWarranty): Mock adapter simulated rejection. Warranty remains ACTIVE."
      );
      input.onTxStateChange?.(failed);
      return failed;
    }

    updateMockWarranty(warranty.warrantyId, {
      state: "REFUNDED",
      txHash,
    });

    const confirmed: TxResult = { txHash, state: "confirmed" };
    input.onTxStateChange?.(confirmed);
    return confirmed;
  }

  async getWarrantyState(
    warrantyId: string
  ): Promise<WarrantyDetailsResult | null> {
    const warranty = getAllMockWarranties().find(
      (w) => w.warrantyId === warrantyId
    );
    if (!warranty) {
      return null;
    }

    const claims = getAllMockClaims().filter(
      (c) => c.warrantyId === warrantyId
    );

    return {
      warranty,
      claims,
    };
  }
}
