/**
 * Member 2 Evidence API (Revision 2) DTO definitions, runtime validators, and honest mappers.
 *
 * Confirmed against C:\Users\User\Downloads\truecircuit-member2-v2\TrustNexus-main:
 * - services/evidence/contracts.ts
 * - services/evidence/inspection.ts
 * - services/evidence/claim.ts
 * - src/server.ts
 * - src/evidence.ts
 *
 * Rules:
 * - Validate all backend responses at runtime before accepting them.
 * - Map NOT_VERIFIED -> "not_verified", DOCUMENTED -> "documented", NON_COMPLIANT -> "non_compliant_flagged".
 * - Never fabricate DOCUMENTED compliance, private notes, raw identifiers, or warranty state.
 * - Keep inspection verification status distinct from identity status, compliance, and physical authenticity.
 */

import type { VerifyEvidenceResult } from "@/lib/adapters/types";
import type {
  ComplianceStatus,
  DevicePassport,
  FindingStatus,
  IdentityStatus,
  InspectionEvidence,
  InspectionFinding,
} from "@/types/shared.temp";

export type PublicIdentityStatus =
  | "UNASSESSED"
  | "CONSISTENT"
  | "INCONCLUSIVE"
  | "CONFLICT";

export type PublicComplianceStatus =
  | "NOT_VERIFIED"
  | "DOCUMENTED"
  | "NON_COMPLIANT";

export type PublicVerificationStatus =
  | "VERIFIED"
  | "HASH_MISMATCH"
  | "INVALID_SIGNATURE"
  | "UNKNOWN_KEY"
  | "REVOKED_KEY";

export type LegacyVerificationStatus =
  | "VERIFIED"
  | "TAMPERED"
  | "REVOKED_ISSUER"
  | "UNKNOWN_ISSUER"
  | "DUPLICATE";

export type PublicWarning = "IDENTITY_CONFLICT" | "QR_LOOKUP_ONLY";

export type InspectionCheck = "MODEL_MATCH" | "IDENTIFIER_MATCH" | "POWER_ON";
export type InspectionLimitation =
  | "NO_IMPORT_REVIEW"
  | "NO_INTERNAL_EXAMINATION";
export type InspectionCondition = "GOOD" | "FAIR" | "POOR" | "NOT_ASSESSED";

export interface StructuredInspectionFindings {
  identity: Exclude<PublicIdentityStatus, "UNASSESSED">;
  condition: InspectionCondition;
  checks: readonly InspectionCheck[];
  limitations: readonly InspectionLimitation[];
}

export type PublicComplianceDto =
  | { status: "NOT_VERIFIED" }
  | {
      status: "DOCUMENTED" | "NON_COMPLIANT";
      sourceLabel: string;
      reviewedAtMs: number;
    };

export interface PublicPassportInspectionDto {
  evidenceId: string;
  issuerLabel: string;
  observedAtMs: number;
  findings: StructuredInspectionFindings;
  verificationStatus: PublicVerificationStatus;
}

export interface PublicPassportDto {
  passportId: string;
  model: string;
  identityStatus: PublicIdentityStatus;
  compliance: PublicComplianceDto;
  warnings: readonly PublicWarning[];
  inspections: readonly PublicPassportInspectionDto[];
  simulated: true;
}

export interface SignedInspectionPayloadDto {
  schemaVersion: 1;
  evidenceId: string;
  passportId: string;
  issuerId: string;
  keyId: string;
  observedAtMs: number;
  findings: StructuredInspectionFindings;
  simulated: true;
}

export interface SignedInspectionEnvelopeDto {
  payload: SignedInspectionPayloadDto;
  evidenceHash: string;
  signatureBase64: string;
}

export interface SubmitInspectionResponseDto {
  evidenceId: string;
  simulated: true;
}

export interface PublicIssuerDto {
  id: string;
  name: string;
  keyId: string;
  publicKey: string;
  status: "ACTIVE" | "REVOKED";
  simulated: boolean;
}

export interface EnrolledInspectorDto extends PublicIssuerDto {
  accessToken: string;
}

export type LegacyInspectionAuthenticity = "PASS" | "FAIL" | "INCONCLUSIVE";
export type LegacyInspectionCondition = "GOOD" | "FAIR" | "POOR";
export type LegacyInspectionIdentity =
  | "CONSISTENT"
  | "CONFLICT"
  | "INCONCLUSIVE";

export interface LegacyInspectionInput {
  authenticity: LegacyInspectionAuthenticity;
  condition: LegacyInspectionCondition;
  identity?: LegacyInspectionIdentity;
  notes: string;
}

export interface LegacyCredentialPayloadDto {
  credentialId: string;
  passportId: string;
  issuerId: string;
  keyId?: string;
  inspection: LegacyInspectionInput;
  issuedAt: string;
  simulated: true;
}

export interface LegacyCredentialDto {
  payload: LegacyCredentialPayloadDto;
  evidenceHash: string;
  signature: string;
}

export interface SignedInspectionVerifyResponseDto {
  verificationStatus: PublicVerificationStatus;
  simulated: boolean;
}

export interface LegacyCredentialVerifyResponseDto {
  verificationStatus: LegacyVerificationStatus;
  simulated: boolean;
  verifiedAt: string;
}

export interface ClaimEvidenceExportDto {
  commitmentVersion: 1;
  claimId: string;
  warrantyId: string;
  passportId: string;
  evidenceId: string;
  commitmentHex: string;
  verifiedAtMs: number;
  simulated: true;
}

export interface BackendHealthDto {
  status: "ok";
  environment: string;
}

const VALID_IDENTITY: readonly PublicIdentityStatus[] = [
  "UNASSESSED",
  "CONSISTENT",
  "INCONCLUSIVE",
  "CONFLICT",
];
const VALID_FINDING_IDENTITY: readonly StructuredInspectionFindings["identity"][] =
  ["CONSISTENT", "INCONCLUSIVE", "CONFLICT"];
const VALID_CONDITIONS: readonly InspectionCondition[] = [
  "GOOD",
  "FAIR",
  "POOR",
  "NOT_ASSESSED",
];
const VALID_CHECKS: readonly InspectionCheck[] = [
  "MODEL_MATCH",
  "IDENTIFIER_MATCH",
  "POWER_ON",
];
const VALID_LIMITATIONS: readonly InspectionLimitation[] = [
  "NO_IMPORT_REVIEW",
  "NO_INTERNAL_EXAMINATION",
];
const VALID_PUBLIC_VERIFICATION: readonly PublicVerificationStatus[] = [
  "VERIFIED",
  "HASH_MISMATCH",
  "INVALID_SIGNATURE",
  "UNKNOWN_KEY",
  "REVOKED_KEY",
];
const VALID_LEGACY_VERIFICATION: readonly LegacyVerificationStatus[] = [
  "VERIFIED",
  "TAMPERED",
  "REVOKED_ISSUER",
  "UNKNOWN_ISSUER",
  "DUPLICATE",
];
const VALID_WARNINGS: readonly PublicWarning[] = [
  "IDENTITY_CONFLICT",
  "QR_LOOKUP_ONLY",
];
const VALID_LEGACY_AUTH: readonly LegacyInspectionAuthenticity[] = [
  "PASS",
  "FAIL",
  "INCONCLUSIVE",
];
const VALID_LEGACY_COND: readonly LegacyInspectionCondition[] = [
  "GOOD",
  "FAIR",
  "POOR",
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVIDENCE_ID_REGEX = /^[A-Za-z0-9_-]{1,100}$/;
const HEX_64_REGEX = /^[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isSafeNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isValidIsoTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function isBackendHealthDto(value: unknown): value is BackendHealthDto {
  return (
    isRecord(value) &&
    value.status === "ok" &&
    isNonEmptyString(value.environment)
  );
}

export function isStructuredInspectionFindings(
  value: unknown
): value is StructuredInspectionFindings {
  if (!isRecord(value)) return false;
  if (
    typeof value.identity !== "string" ||
    !VALID_FINDING_IDENTITY.includes(
      value.identity as StructuredInspectionFindings["identity"]
    )
  ) {
    return false;
  }
  if (
    typeof value.condition !== "string" ||
    !VALID_CONDITIONS.includes(value.condition as InspectionCondition)
  ) {
    return false;
  }
  if (!Array.isArray(value.checks) || !Array.isArray(value.limitations)) {
    return false;
  }
  return (
    value.checks.every(
      (c) =>
        typeof c === "string" && VALID_CHECKS.includes(c as InspectionCheck)
    ) &&
    value.limitations.every(
      (l) =>
        typeof l === "string" &&
        VALID_LIMITATIONS.includes(l as InspectionLimitation)
    )
  );
}

export function isPublicPassportDto(value: unknown): value is PublicPassportDto {
  if (!isRecord(value)) return false;
  if (
    !isNonEmptyString(value.passportId) ||
    !UUID_REGEX.test(value.passportId) ||
    !isNonEmptyString(value.model) ||
    value.simulated !== true
  ) {
    return false;
  }
  if (
    typeof value.identityStatus !== "string" ||
    !VALID_IDENTITY.includes(value.identityStatus as PublicIdentityStatus)
  ) {
    return false;
  }
  if (!isRecord(value.compliance)) return false;
  const c = value.compliance;
  if (c.status === "NOT_VERIFIED") {
    // ok
  } else if (c.status === "DOCUMENTED" || c.status === "NON_COMPLIANT") {
    if (!isNonEmptyString(c.sourceLabel) || !isSafeNonNegativeInt(c.reviewedAtMs)) {
      return false;
    }
  } else {
    return false;
  }
  if (
    !Array.isArray(value.warnings) ||
    !value.warnings.every(
      (w) => typeof w === "string" && VALID_WARNINGS.includes(w as PublicWarning)
    )
  ) {
    return false;
  }
  if (!Array.isArray(value.inspections)) return false;
  return value.inspections.every(
    (entry) =>
      isRecord(entry) &&
      typeof entry.evidenceId === "string" &&
      EVIDENCE_ID_REGEX.test(entry.evidenceId) &&
      isNonEmptyString(entry.issuerLabel) &&
      isSafeNonNegativeInt(entry.observedAtMs) &&
      isStructuredInspectionFindings(entry.findings) &&
      typeof entry.verificationStatus === "string" &&
      VALID_PUBLIC_VERIFICATION.includes(
        entry.verificationStatus as PublicVerificationStatus
      )
  );
}

export function isSignedInspectionEnvelopeDto(
  value: unknown
): value is SignedInspectionEnvelopeDto {
  if (!isRecord(value)) return false;
  if (
    typeof value.evidenceHash !== "string" ||
    !HEX_64_REGEX.test(value.evidenceHash) ||
    !isNonEmptyString(value.signatureBase64)
  ) {
    return false;
  }
  if (!isRecord(value.payload)) return false;
  const p = value.payload;
  return (
    p.schemaVersion === 1 &&
    p.simulated === true &&
    typeof p.evidenceId === "string" &&
    EVIDENCE_ID_REGEX.test(p.evidenceId) &&
    typeof p.passportId === "string" &&
    UUID_REGEX.test(p.passportId) &&
    typeof p.issuerId === "string" &&
    UUID_REGEX.test(p.issuerId) &&
    typeof p.keyId === "string" &&
    HEX_64_REGEX.test(p.keyId) &&
    isSafeNonNegativeInt(p.observedAtMs) &&
    isStructuredInspectionFindings(p.findings)
  );
}

export function isSubmitInspectionResponseDto(
  value: unknown
): value is SubmitInspectionResponseDto {
  return (
    isRecord(value) &&
    typeof value.evidenceId === "string" &&
    EVIDENCE_ID_REGEX.test(value.evidenceId) &&
    value.simulated === true
  );
}

export function isPublicIssuerDto(value: unknown): value is PublicIssuerDto {
  return (
    isRecord(value) &&
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.name) &&
    typeof value.keyId === "string" &&
    HEX_64_REGEX.test(value.keyId) &&
    isNonEmptyString(value.publicKey) &&
    (value.status === "ACTIVE" || value.status === "REVOKED") &&
    typeof value.simulated === "boolean"
  );
}

export function isEnrolledInspectorDto(
  value: unknown
): value is EnrolledInspectorDto {
  if (!isPublicIssuerDto(value) || !isRecord(value)) {
    return false;
  }
  const token = (value as unknown as Record<string, unknown>).accessToken;
  return typeof token === "string" && HEX_64_REGEX.test(token);
}

export function isLegacyCredentialDto(
  value: unknown
): value is LegacyCredentialDto {
  if (!isRecord(value)) return false;
  if (!isNonEmptyString(value.evidenceHash) || !isNonEmptyString(value.signature)) {
    return false;
  }
  if (!isRecord(value.payload)) return false;
  const p = value.payload;
  if (
    !isNonEmptyString(p.credentialId) ||
    !isNonEmptyString(p.passportId) ||
    !isNonEmptyString(p.issuerId) ||
    !isValidIsoTimestamp(p.issuedAt) ||
    p.simulated !== true
  ) {
    return false;
  }
  if (p.keyId !== undefined && (typeof p.keyId !== "string" || !HEX_64_REGEX.test(p.keyId))) {
    return false;
  }
  if (!isRecord(p.inspection)) return false;
  const insp = p.inspection;
  if (
    insp.identity !== undefined &&
    (typeof insp.identity !== "string" ||
      !VALID_FINDING_IDENTITY.includes(insp.identity as LegacyInspectionIdentity))
  ) {
    return false;
  }
  return (
    typeof insp.authenticity === "string" &&
    VALID_LEGACY_AUTH.includes(insp.authenticity as LegacyInspectionAuthenticity) &&
    typeof insp.condition === "string" &&
    VALID_LEGACY_COND.includes(insp.condition as LegacyInspectionCondition) &&
    typeof insp.notes === "string"
  );
}

export function isSignedInspectionVerifyResponseDto(
  value: unknown
): value is SignedInspectionVerifyResponseDto {
  return (
    isRecord(value) &&
    typeof value.verificationStatus === "string" &&
    VALID_PUBLIC_VERIFICATION.includes(
      value.verificationStatus as PublicVerificationStatus
    ) &&
    typeof value.simulated === "boolean"
  );
}

export function isLegacyCredentialVerifyResponseDto(
  value: unknown
): value is LegacyCredentialVerifyResponseDto {
  return (
    isRecord(value) &&
    typeof value.verificationStatus === "string" &&
    VALID_LEGACY_VERIFICATION.includes(
      value.verificationStatus as LegacyVerificationStatus
    ) &&
    typeof value.simulated === "boolean" &&
    isValidIsoTimestamp(value.verifiedAt)
  );
}

export function isClaimEvidenceExportDto(
  value: unknown
): value is ClaimEvidenceExportDto {
  return (
    isRecord(value) &&
    value.commitmentVersion === 1 &&
    typeof value.claimId === "string" &&
    EVIDENCE_ID_REGEX.test(value.claimId) &&
    typeof value.warrantyId === "string" &&
    EVIDENCE_ID_REGEX.test(value.warrantyId) &&
    typeof value.passportId === "string" &&
    UUID_REGEX.test(value.passportId) &&
    typeof value.evidenceId === "string" &&
    EVIDENCE_ID_REGEX.test(value.evidenceId) &&
    typeof value.commitmentHex === "string" &&
    HEX_64_REGEX.test(value.commitmentHex) &&
    isSafeNonNegativeInt(value.verifiedAtMs) &&
    value.simulated === true
  );
}

export function mapPublicIdentityStatus(
  status: PublicIdentityStatus
): IdentityStatus {
  switch (status) {
    case "CONSISTENT":
      return "consistent";
    case "CONFLICT":
      return "conflict";
    case "INCONCLUSIVE":
    case "UNASSESSED":
      return "unknown";
  }
}

export function mapPublicComplianceStatus(
  status: PublicComplianceStatus
): ComplianceStatus {
  switch (status) {
    case "DOCUMENTED":
      return "documented";
    case "NON_COMPLIANT":
      return "non_compliant_flagged";
    case "NOT_VERIFIED":
      return "not_verified";
  }
}

function mapIdentityToFindingStatus(
  identity: StructuredInspectionFindings["identity"]
): FindingStatus {
  switch (identity) {
    case "CONSISTENT":
      return "supported";
    case "CONFLICT":
      return "disputed";
    case "INCONCLUSIVE":
      return "unknown";
  }
}

export function formatCheckLabel(check: InspectionCheck): string {
  switch (check) {
    case "MODEL_MATCH":
      return "Model match check";
    case "IDENTIFIER_MATCH":
      return "Identifier match check";
    case "POWER_ON":
      return "Power-on test";
  }
}

export function formatLimitationLabel(limitation: InspectionLimitation): string {
  switch (limitation) {
    case "NO_IMPORT_REVIEW":
      return "No import documentation review included";
    case "NO_INTERNAL_EXAMINATION":
      return "No internal hardware teardown performed";
  }
}

export function mapPublicInspectionToEvidence(
  passportId: string,
  entry: PublicPassportInspectionDto
): InspectionEvidence {
  const { findings } = entry;
  const mappedFindings: InspectionFinding[] = [
    {
      claimKey: "observed_identity",
      label: "Observed Identity Check",
      status: mapIdentityToFindingStatus(findings.identity),
      detail: `Observed identity status: ${findings.identity}`,
    },
    {
      claimKey: "physical_condition",
      label: "Reported Condition",
      status:
        findings.condition === "NOT_ASSESSED" ? "unknown" : "supported",
      detail: `Observed condition rating: ${findings.condition}`,
    },
  ];

  for (const chk of findings.checks) {
    mappedFindings.push({
      claimKey: `check_${chk.toLowerCase()}`,
      label: formatCheckLabel(chk),
      status: "supported",
      detail: `Recorded inspection check: ${chk}`,
    });
  }

  return {
    evidenceId: entry.evidenceId,
    deviceId: passportId,
    issuerId: entry.issuerLabel,
    issuerLabel: entry.issuerLabel,
    issuedAt: entry.observedAtMs,
    findings: mappedFindings,
    salt: "",
    commitment: "",
    signature: "",
    keyId: "ed25519-backend",
    schemaVersion: "v1",
    scope: "Public projection from simulated evidence service",
    limitations: findings.limitations.map(formatLimitationLabel),
    simulated: true,
  };
}

export function mapPublicPassportToFrontend(
  dto: PublicPassportDto
): DevicePassport {
  return {
    deviceId: dto.passportId,
    model: dto.model,
    identityStatus: mapPublicIdentityStatus(dto.identityStatus),
    complianceStatus: mapPublicComplianceStatus(dto.compliance.status),
    evidenceIds: dto.inspections.map((entry) => entry.evidenceId),
    provenanceNote:
      dto.compliance.status === "DOCUMENTED"
        ? `Compliance documentation source: ${dto.compliance.sourceLabel}`
        : undefined,
    simulated: dto.simulated,
  };
}

export function mapPublicVerificationStatusToMessage(
  status: PublicVerificationStatus
): string {
  switch (status) {
    case "VERIFIED":
      return "Signature and content digest verified against an active approved inspector key (simulated).";
    case "HASH_MISMATCH":
      return "Report content does not match the recorded digest (hash mismatch).";
    case "INVALID_SIGNATURE":
      return "Digital signature failed verification against the recorded inspector public key.";
    case "UNKNOWN_KEY":
      return "The inspector key recorded on this report is unknown or does not match.";
    case "REVOKED_KEY":
      return "This inspector's signing key has been revoked.";
  }
}

export function mapLegacyVerificationStatusToMessage(
  status: LegacyVerificationStatus
): string {
  switch (status) {
    case "VERIFIED":
      return "The simulated evidence service verified the credential signature and integrity.";
    case "TAMPERED":
      return "The credential failed integrity verification.";
    case "REVOKED_ISSUER":
      return "The issuing inspector has been revoked.";
    case "UNKNOWN_ISSUER":
      return "The issuing inspector is not recognized by the current backend.";
    case "DUPLICATE":
      return "The evidence was identified as duplicate.";
  }
}

export function mapSignedVerifyToResult(
  evidenceId: string,
  dto: SignedInspectionVerifyResponseDto
): VerifyEvidenceResult & {
  verificationStatus: PublicVerificationStatus;
} {
  const verified = dto.verificationStatus === "VERIFIED";
  return {
    evidenceId,
    verified,
    outcome: verified ? "passed" : "failed",
    simulated: dto.simulated,
    reason: mapPublicVerificationStatusToMessage(dto.verificationStatus),
    checkedAtMs: Date.now(),
    verificationStatus: dto.verificationStatus,
  };
}

export function mapLegacyVerifyToResult(
  credentialId: string,
  dto: LegacyCredentialVerifyResponseDto
): VerifyEvidenceResult & {
  verificationStatus: LegacyVerificationStatus;
  verifiedAt: string;
} {
  const verified = dto.verificationStatus === "VERIFIED";
  return {
    evidenceId: credentialId,
    verified,
    outcome: verified ? "passed" : "failed",
    simulated: dto.simulated,
    reason: mapLegacyVerificationStatusToMessage(dto.verificationStatus),
    checkedAtMs: Date.parse(dto.verifiedAt),
    verificationStatus: dto.verificationStatus,
    verifiedAt: dto.verifiedAt,
  };
}
