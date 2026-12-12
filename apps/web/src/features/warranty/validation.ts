/**
 * Pure validation helpers for Phase 3 warranty funding, buyer claim creation,
 * and inspector claim adjudication forms.
 */

const PKH_HEX_56 = /^[0-9a-f]{56}$/;
const HEX_64 = /^[0-9a-f]{64}$/;
const RAW_IMEI_PATTERN = /\b\d{15}\b/;

export interface WarrantyFundingFormValues {
  deviceId: string;
  actorPkh: string;
  buyerPkh: string;
  sellerPkh: string;
  inspectorPkh: string;
  policyHash: string;
  evidenceCommitment: string;
  collateralLovelace: string;
  expiryDateInput: string;
  policySummary: string;
}

export interface WarrantyFundingErrors {
  deviceId?: string;
  actorPkh?: string;
  buyerPkh?: string;
  sellerPkh?: string;
  inspectorPkh?: string;
  policyHash?: string;
  evidenceCommitment?: string;
  collateralLovelace?: string;
  expiryDateInput?: string;
  policySummary?: string;
}

export function parseExpiryDateToUtcMs(dateInput: string): number {
  const trimmed = dateInput.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return Number.NaN;
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return Date.UTC(year, month, day, 23, 59, 59);
}

export function validateWarrantyFundingForm(
  values: WarrantyFundingFormValues,
  nowMs: number
): { valid: boolean; errors: WarrantyFundingErrors; expiryMs: number } {
  const errors: WarrantyFundingErrors = {};

  if (!values.deviceId.trim()) {
    errors.deviceId = "Select a simulated device passport.";
  }
  if (!PKH_HEX_56.test(values.actorPkh.trim())) {
    errors.actorPkh = "Simulated seller actor PKH must be 56 lowercase hex characters.";
  }
  if (!PKH_HEX_56.test(values.buyerPkh.trim())) {
    errors.buyerPkh = "Buyer PKH must be 56 lowercase hex characters.";
  }
  if (!PKH_HEX_56.test(values.sellerPkh.trim())) {
    errors.sellerPkh = "Seller PKH must be 56 lowercase hex characters.";
  }
  if (!PKH_HEX_56.test(values.inspectorPkh.trim())) {
    errors.inspectorPkh = "Named inspector PKH must be 56 lowercase hex characters.";
  }
  if (!HEX_64.test(values.policyHash.trim())) {
    errors.policyHash = "Policy hash must be 64 lowercase hex characters.";
  }
  if (!HEX_64.test(values.evidenceCommitment.trim())) {
    errors.evidenceCommitment =
      "Evidence commitment must be 64 lowercase hex characters (attach or select inspection evidence).";
  }
  if (values.collateralLovelace.trim() !== "25000000") {
    errors.collateralLovelace =
      'Fixed demo collateral must be "25000000" lovelace (25 simulated test ADA).';
  }

  const expiryMs = parseExpiryDateToUtcMs(values.expiryDateInput);
  if (!Number.isFinite(expiryMs) || expiryMs <= nowMs) {
    errors.expiryDateInput =
      "Warranty expiry date must be valid and in the future relative to the demo clock.";
  }

  const summary = values.policySummary.trim();
  if (summary.length < 10 || summary.length > 300) {
    errors.policySummary = "Policy summary must be 10–300 characters.";
  }

  const valid = Object.keys(errors).length === 0;
  return { valid, errors, expiryMs };
}

export interface ClaimCreationFormValues {
  warrantyId: string;
  actorPkh: string;
  evidenceId: string;
  claimReason: string;
  faultDescription: string;
}

export interface ClaimCreationErrors {
  warrantyId?: string;
  actorPkh?: string;
  evidenceId?: string;
  claimReason?: string;
  faultDescription?: string;
}

export function validateClaimCreationForm(
  values: ClaimCreationFormValues
): { valid: boolean; errors: ClaimCreationErrors } {
  const errors: ClaimCreationErrors = {};

  if (!values.warrantyId.trim()) {
    errors.warrantyId = "Select an eligible ACTIVE warranty.";
  }
  if (!PKH_HEX_56.test(values.actorPkh.trim())) {
    errors.actorPkh =
      "Simulated buyer actor PKH must be 56 lowercase hex characters.";
  }
  if (!values.evidenceId.trim()) {
    errors.evidenceId = "Select supporting inspection evidence.";
  }
  const reason = values.claimReason.trim();
  if (reason.length < 5 || reason.length > 120) {
    errors.claimReason = "Claim reason must be 5–120 characters.";
  } else if (RAW_IMEI_PATTERN.test(reason)) {
    errors.claimReason = "Do not enter raw IMEI numbers.";
  }

  const desc = values.faultDescription.trim();
  if (desc.length < 10 || desc.length > 500) {
    errors.faultDescription =
      "Fault description must be 10–500 characters (stored privately in Evidence API only).";
  } else if (RAW_IMEI_PATTERN.test(desc)) {
    errors.faultDescription = "Do not enter raw IMEI numbers.";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateClaimDecisionInput(
  actorPkh: string,
  decisionReason: string
): { actorPkh?: string; decisionReason?: string } {
  const errors: { actorPkh?: string; decisionReason?: string } = {};
  if (!PKH_HEX_56.test(actorPkh.trim())) {
    errors.actorPkh =
      "Simulated inspector PKH must be 56 lowercase hex characters.";
  }
  const trimmedReason = decisionReason.trim();
  if (trimmedReason.length < 5 || trimmedReason.length > 400) {
    errors.decisionReason =
      "Decision explanation is required (5–400 characters).";
  }
  return errors;
}
