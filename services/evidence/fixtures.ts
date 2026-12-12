import type { ClaimEvidenceExport, ClaimReportV1, PublicPassport, SubmitClaimEvidenceRequest } from "./contracts.js";

const observedAtMs = 1797076800000;

const inspection = {
  evidenceId: "evidence-demo-001",
  issuerLabel: "Synthetic Inspection Lab",
  observedAtMs,
  verificationStatus: "VERIFIED",
  findings: {
    identity: "CONSISTENT",
    condition: "GOOD",
    checks: ["MODEL_MATCH", "POWER_ON"],
    limitations: ["NO_IMPORT_REVIEW", "NO_INTERNAL_EXAMINATION"],
  },
} as const;

export const passportFixtures = {
  documented: {
    passportId: "00000000-0000-4000-8000-000000000001",
    model: "Fictional Atlas One",
    identityStatus: "CONSISTENT",
    compliance: { status: "DOCUMENTED", sourceLabel: "Fictional document review", reviewedAtMs: observedAtMs },
    warnings: ["QR_LOOKUP_ONLY"],
    inspections: [inspection],
    simulated: true,
  },
  unknownOrigin: {
    passportId: "00000000-0000-4000-8000-000000000002",
    model: "Fictional Atlas Two",
    identityStatus: "CONSISTENT",
    compliance: { status: "NOT_VERIFIED" },
    warnings: ["QR_LOOKUP_ONLY"],
    inspections: [{ ...inspection, evidenceId: "evidence-demo-002" }],
    simulated: true,
  },
  conflictingIdentity: {
    passportId: "00000000-0000-4000-8000-000000000003",
    model: "Fictional Atlas Three",
    identityStatus: "CONFLICT",
    compliance: { status: "NOT_VERIFIED" },
    warnings: ["QR_LOOKUP_ONLY", "IDENTITY_CONFLICT"],
    inspections: [{
      ...inspection,
      evidenceId: "evidence-demo-003",
      findings: { ...inspection.findings, identity: "CONFLICT", checks: ["IDENTIFIER_MATCH"] },
    }],
    simulated: true,
  },
} as const satisfies Record<string, PublicPassport>;

export const coveredFaultReport = {
  claimId: "claim-demo-001",
  evidenceId: "evidence-demo-004",
  faultCode: "POWER_FAILURE",
  observedAtMs,
  passportId: "00000000-0000-4000-8000-000000000004",
  saltHex: "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f",
  warrantyId: "warranty-demo-001",
} as const satisfies ClaimReportV1;

export const coveredFaultExport = {
  commitmentVersion: 1,
  claimId: coveredFaultReport.claimId,
  warrantyId: coveredFaultReport.warrantyId,
  passportId: coveredFaultReport.passportId,
  evidenceId: coveredFaultReport.evidenceId,
  commitmentHex: "a67ea98d1a1af27c1511fe1b0f8ebb45d2c024cca90d6aaf05ca2b39b193c4b0",
  verifiedAtMs: observedAtMs + 1_000,
  simulated: true,
} as const satisfies ClaimEvidenceExport;

// Synthetic verification vector. The fixture signing key is not distributed.
export const coveredFaultPublicKey = "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAfWWE7eV3KUEALYC0upgMWM6KAcxURVDdgQ4h8ZUaU5o=\n-----END PUBLIC KEY-----\n";
export const coveredFaultSubmission = {
  report: coveredFaultReport,
  keyId: "8622aa6bcdbe6cf7bbea38ef2a0bbc874d0381ab37ae428a5882dd089ef1dba2",
  signatureBase64: "CJUdUov1UB8TO8xU/ZPkk0D4fgmTIYXeGNHPunmqF38qCF8muD+i1nd3bvva4IOvn19q2VBuyjmZgf1v1ITlBA==",
} as const satisfies SubmitClaimEvidenceRequest;
