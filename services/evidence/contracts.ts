export type Demo<T> = Readonly<T & { simulated: true }>;
export type IdentityStatus = "UNASSESSED" | "CONSISTENT" | "INCONCLUSIVE" | "CONFLICT";
export type ComplianceStatus = "NOT_VERIFIED" | "DOCUMENTED" | "NON_COMPLIANT";
export type VerificationStatus =
  | "VERIFIED"
  | "HASH_MISMATCH"
  | "INVALID_SIGNATURE"
  | "UNKNOWN_KEY"
  | "REVOKED_KEY";

export interface CreateDeviceRequest {
  model: string;
  identifier: { type: "IMEI" | "SERIAL"; value: string };
}

export type Compliance = Readonly<
  | { status: "NOT_VERIFIED" }
  | { status: Exclude<ComplianceStatus, "NOT_VERIFIED">; sourceLabel: string; reviewedAtMs: number }
>;

export type InspectionPayload = Demo<{
  schemaVersion: 1;
  evidenceId: string;
  passportId: string;
  issuerId: string;
  keyId: string;
  observedAtMs: number;
  findings: {
    identity: Exclude<IdentityStatus, "UNASSESSED">;
    condition: "GOOD" | "FAIR" | "POOR" | "NOT_ASSESSED";
    checks: readonly ("MODEL_MATCH" | "IDENTIFIER_MATCH" | "POWER_ON")[];
    limitations: readonly ("NO_IMPORT_REVIEW" | "NO_INTERNAL_EXAMINATION")[];
  };
}>;

export interface SignedInspection {
  payload: InspectionPayload;
  evidenceHash: string;
  signatureBase64: string;
}

export type PublicPassport = Demo<{
  passportId: string;
  model: string;
  identityStatus: IdentityStatus;
  compliance: Compliance;
  warnings: readonly ("IDENTITY_CONFLICT" | "QR_LOOKUP_ONLY")[];
  inspections: readonly {
    evidenceId: string;
    issuerLabel: string;
    observedAtMs: number;
    findings: InspectionPayload["findings"];
    verificationStatus: VerificationStatus;
  }[];
}>;

export interface ClaimReportV1 {
  claimId: string;
  warrantyId: string;
  passportId: string;
  evidenceId: string;
  observedAtMs: number;
  faultCode: "POWER_FAILURE" | "DISPLAY_FAILURE";
  saltHex: string;
}

export interface SubmitClaimEvidenceRequest {
  report: ClaimReportV1;
  keyId: string;
  signatureBase64: string;
}

export interface ClaimAssignment {
  claimId: string;
  warrantyId: string;
  passportId: string;
  issuerId: string;
}

export type ClaimEvidenceExport = Demo<{
  commitmentVersion: 1;
  claimId: string;
  warrantyId: string;
  passportId: string;
  evidenceId: string;
  commitmentHex: string;
  verifiedAtMs: number;
}>;

export type ApiError = Demo<{
  error: {
    code: "INVALID_REQUEST" | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" |
      "DUPLICATE_DEVICE" | "DUPLICATE_EVIDENCE" | "UNVERIFIED_EVIDENCE" | "CLAIM_BINDING_MISMATCH" | "CLAIM_ALREADY_ASSIGNED";
    message: string;
  };
}>;

export type PublicIssuer = Demo<{
  id: string;
  keyId: string;
  name: string;
  publicKey: string;
  status: "ACTIVE" | "REVOKED";
}>;

export interface EvidenceApiDraft {
  "POST /v1/devices": { request: CreateDeviceRequest; response: PublicPassport };
  "GET /v1/devices/:passportId": { response: PublicPassport };
  "POST /v1/inspectors": {
    request: { name: string; publicKey?: string };
    response: PublicIssuer & { accessToken: string };
  };
  "GET /v1/inspectors/:id": { response: PublicIssuer };
  "POST /v1/inspectors/:id/revoke": { response: PublicIssuer };
  "POST /v1/inspections": { request: SignedInspection; response: Demo<{ evidenceId: string }> };
  "GET /v1/inspections/:evidenceId": { response: SignedInspection };
  "POST /v1/evidence/verify": {
    request: SignedInspection;
    response: Demo<{ verificationStatus: VerificationStatus }>;
  };
  "POST /v1/claims/evidence": { request: SubmitClaimEvidenceRequest; response: ClaimEvidenceExport };
  "POST /v1/claims/assignments": { request: ClaimAssignment; response: Demo<ClaimAssignment> };
  "GET /v1/claims/:claimId/evidence/:evidenceId": { response: ClaimEvidenceExport };
}
