import { createHash } from "node:crypto";
import type { ClaimAssignment, ClaimReportV1, SubmitClaimEvidenceRequest } from "./contracts.js";
import { canonicalize, exactObject, isEd25519Signature, matches } from "./inspection.js";

const id = /^[A-Za-z0-9_-]{1,100}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const hex = /^[0-9a-f]{64}$/;

export function claimDigest(report: ClaimReportV1) {
  return createHash("sha256").update("trustnexus.claim-evidence.v1\0", "utf8")
    .update(canonicalize(report), "utf8").digest();
}

export function isClaimAssignment(value: unknown): value is ClaimAssignment {
  return exactObject(value, ["claimId", "warrantyId", "passportId", "issuerId"]) &&
    matches(value.claimId, id) && matches(value.warrantyId, id) &&
    matches(value.passportId, uuid) && matches(value.issuerId, uuid);
}

export function isClaimSubmission(value: unknown): value is SubmitClaimEvidenceRequest {
  if (!exactObject(value, ["report", "keyId", "signatureBase64"]) ||
    !matches(value.keyId, hex) || !isEd25519Signature(value.signatureBase64)) return false;
  const { report } = value;
  if (!exactObject(report, ["claimId", "warrantyId", "passportId", "evidenceId", "observedAtMs", "faultCode", "saltHex"])) return false;
  return matches(report.claimId, id) && matches(report.warrantyId, id) && matches(report.passportId, uuid) &&
    matches(report.evidenceId, id) && matches(report.saltHex, hex) &&
    typeof report.observedAtMs === "number" && Number.isSafeInteger(report.observedAtMs) && report.observedAtMs >= 0 &&
    (report.faultCode === "POWER_FAILURE" || report.faultCode === "DISPLAY_FAILURE");
}
