/**
 * Pure warranty and claim eligibility helpers shared across UI views.
 *
 * PROPOSED frontend assumptions pending Member 1 smart-contract confirmation.
 */

import type { Claim, Warranty } from "@/types/shared.temp";

export interface RefundEligibility {
  eligible: boolean;
  reason: string;
}

export function evaluateRefundEligibility(
  warranty: Warranty,
  claims: readonly Claim[],
  nowMs: number
): RefundEligibility {
  if (warranty.state === "PAID") {
    return {
      eligible: false,
      reason:
        "Refund blocked: collateral was paid out to the buyer on an approved claim.",
    };
  }
  if (warranty.state === "REFUNDED") {
    return {
      eligible: false,
      reason: "Refund blocked: collateral has already been refunded.",
    };
  }

  const openClaim = claims.find((c) => c.status === "OPEN");
  if (warranty.state === "CLAIM_OPEN" || openClaim) {
    const overdueNote =
      openClaim && nowMs > openClaim.resolutionDeadlineMs
        ? " (resolution deadline has passed, but unresolved claims still block seller refund)"
        : "";
    return {
      eligible: false,
      reason: `Refund blocked: an OPEN claim locks collateral until adjudicated${overdueNote}.`,
    };
  }

  if (nowMs < warranty.expiryMs) {
    return {
      eligible: false,
      reason:
        "Refund unavailable before warranty expiry. Wait until after expiry (or use the mock demo clock on Warranty Details to simulate post-expiry).",
    };
  }

  return {
    eligible: true,
    reason:
      "Eligible (SIMULATED): warranty is ACTIVE, past expiry, and has no open claims.",
  };
}

export function isClaimOverdue(claim: Claim, nowMs: number): boolean {
  return claim.status === "OPEN" && nowMs > claim.resolutionDeadlineMs;
}
