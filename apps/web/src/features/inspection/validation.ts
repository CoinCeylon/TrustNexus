/**
 * Pure validation helpers for Inspector device registration and inspection forms.
 *
 * Note: Frontend validation improves UX only and never replaces future
 * backend validation in Member 2's Evidence API.
 */

import type {
  ComplianceStatus,
  FindingStatus,
  IdentityStatus,
  InspectionFinding,
} from "@/types/shared.temp";

const VALID_FINDING_STATUSES: readonly FindingStatus[] = [
  "supported",
  "disputed",
  "unknown",
];

const VALID_IDENTITY_STATUSES: readonly IdentityStatus[] = [
  "consistent",
  "conflict",
  "unknown",
];

const VALID_COMPLIANCE_STATUSES: readonly ComplianceStatus[] = [
  "not_verified",
  "documented",
  "non_compliant_flagged",
];

const RAW_IMEI_PATTERN = /\b\d{15}\b/;

export interface DeviceRegistrationFormValues {
  model: string;
  identityStatus: IdentityStatus;
  complianceStatus: ComplianceStatus;
  provenanceNote: string;
}

export interface DeviceRegistrationErrors {
  model?: string;
  identityStatus?: string;
  complianceStatus?: string;
  provenanceNote?: string;
}

export function validateDeviceRegistration(
  values: DeviceRegistrationFormValues
): DeviceRegistrationErrors {
  const errors: DeviceRegistrationErrors = {};
  const model = values.model.trim();
  const note = values.provenanceNote.trim();

  if (!model || model.length < 3 || model.length > 100) {
    errors.model = "Device model must be 3–100 characters.";
  } else if (RAW_IMEI_PATTERN.test(model)) {
    errors.model = "Do not include raw IMEI numbers in the device model.";
  }

  if (!VALID_IDENTITY_STATUSES.includes(values.identityStatus)) {
    errors.identityStatus = "Select a valid identity status.";
  }

  if (!VALID_COMPLIANCE_STATUSES.includes(values.complianceStatus)) {
    errors.complianceStatus = "Select a valid compliance status.";
  }

  if (note.length > 240) {
    errors.provenanceNote = "Provenance note must be 240 characters or fewer.";
  } else if (RAW_IMEI_PATTERN.test(note)) {
    errors.provenanceNote = "Do not include raw IMEI numbers in notes.";
  }

  return errors;
}

export interface FindingDraft {
  id: string;
  claimKey: string;
  label: string;
  status: FindingStatus;
  detail: string;
  limitations: string;
}

export interface InspectionFormValues {
  deviceId: string;
  issuerId: string;
  scope: string;
  findings: FindingDraft[];
  limitationsText: string;
}

export interface FindingFieldErrors {
  claimKey?: string;
  label?: string;
  status?: string;
  detail?: string;
  limitations?: string;
}

export interface InspectionFormErrors {
  deviceId?: string;
  issuerId?: string;
  scope?: string;
  findingsRoot?: string;
  findingsByIndex: Record<number, FindingFieldErrors>;
  limitationsText?: string;
}

export function validateInspectionForm(
  values: InspectionFormValues
): { valid: boolean; errors: InspectionFormErrors } {
  const errors: InspectionFormErrors = {
    findingsByIndex: {},
  };

  const deviceId = values.deviceId.trim();
  const issuerId = values.issuerId.trim();
  const scope = values.scope.trim();
  const limitationsText = values.limitationsText.trim();

  if (!deviceId) {
    errors.deviceId = "Select a target device passport UUID.";
  }

  if (!issuerId || issuerId.length < 3 || issuerId.length > 80) {
    errors.issuerId =
      "Simulated issuer identifier must be 3–80 characters (no whitespace-only values).";
  }

  if (!scope || scope.length < 10 || scope.length > 400) {
    errors.scope = "Inspection scope must be 10–400 characters.";
  } else if (RAW_IMEI_PATTERN.test(scope)) {
    errors.scope = "Do not include raw IMEI numbers in inspection scope.";
  }

  if (limitationsText.length > 400) {
    errors.limitationsText =
      "Limitations & notes must be 400 characters or fewer.";
  }

  if (!values.findings || values.findings.length === 0) {
    errors.findingsRoot = "Add at least one inspection finding.";
  } else {
    values.findings.forEach((finding, index) => {
      const fErr: FindingFieldErrors = {};
      const key = finding.claimKey.trim();
      const label = finding.label.trim();
      const detail = finding.detail.trim();
      const lim = finding.limitations.trim();

      if (!key || key.length < 2 || key.length > 60) {
        fErr.claimKey = "Category key must be 2–60 characters.";
      }
      if (!label || label.length < 3 || label.length > 120) {
        fErr.label = "Finding label must be 3–120 characters.";
      }
      if (!VALID_FINDING_STATUSES.includes(finding.status)) {
        fErr.status = "Select SUPPORTED, DISPUTED, or UNKNOWN.";
      }
      if (!detail || detail.length < 5 || detail.length > 500) {
        fErr.detail = "Finding details must be 5–500 characters.";
      } else if (RAW_IMEI_PATTERN.test(detail)) {
        fErr.detail = "Do not enter raw IMEI numbers in finding details.";
      }
      if (lim.length > 250) {
        fErr.limitations = "Finding limitation must be 250 characters or fewer.";
      }

      if (Object.keys(fErr).length > 0) {
        errors.findingsByIndex[index] = fErr;
      }
    });
  }

  const hasFindingErrors = Object.keys(errors.findingsByIndex).length > 0;
  const valid =
    !errors.deviceId &&
    !errors.issuerId &&
    !errors.scope &&
    !errors.findingsRoot &&
    !errors.limitationsText &&
    !hasFindingErrors;

  return { valid, errors };
}

export function toInspectionFindings(
  drafts: FindingDraft[]
): InspectionFinding[] {
  return drafts.map((d) => ({
    claimKey: d.claimKey.trim(),
    label: d.label.trim(),
    status: d.status,
    detail: d.detail.trim(),
    limitations: d.limitations.trim() || undefined,
  }));
}
