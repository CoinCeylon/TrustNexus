/**
 * Adapter interfaces and proposed DTOs for TrueCircuit frontend.
 *
 * All data access from UI/feature components MUST pass through EvidenceApiClient
 * or ChainAdapter rather than importing mock fixtures directly.
 *
 * PROPOSED INTERFACES — To be confirmed with M1/M2/M5 during integration.
 */

import type {
  LegacyCredentialDto,
  PublicPassportDto,
  SignedInspectionEnvelopeDto,
} from "@/lib/adapters/evidence-dto";
import type { PrivateClaimEvidenceRecord } from "@/lib/mock/fixtures";
import type {
  Claim,
  ComplianceStatus,
  DevicePassport,
  IdentityStatus,
  InspectionEvidence,
  InspectionFinding,
  TxResult,
  TxState,
  Warranty,
} from "@/types/shared.temp";

/**
 * PROPOSED — To be confirmed with M1/M2/M5 during integration.
 */
export interface CreateDeviceInput {
  model: string;
  identityStatus: IdentityStatus;
  complianceStatus: ComplianceStatus;
  provenanceNote?: string;
  /** Non-PII synthetic device identifier sent to M2 backend for server hashing. */
  deviceIdentifier?: string;
  identifierType?: "SERIAL" | "IMEI";
  /** Role bearer token (retailer or inspector) when calling M2 v2 HTTP endpoint. */
  bearerToken?: string;
  /** PROPOSED mock-only testing flag for Phase 2 failure simulation. */
  simulateError?: boolean;
}

/**
 * PROPOSED — To be confirmed with M1/M2/M5 during integration.
 */
export interface CreateInspectionInput {
  deviceId: string;
  issuerId: string;
  findings: InspectionFinding[];
  scope?: string;
  limitations?: string[];
  /** PROPOSED mock-only testing flag for Phase 2 failure simulation. */
  simulateError?: boolean;
}

/**
 * PROPOSED — To be confirmed with M1/M2/M5 during integration.
 */
export interface VerifyEvidenceInput {
  evidenceId: string;
  expectedCommitment?: string;
  /** Signed inspection envelope for POST /v1/evidence/verify. */
  signedInspection?: SignedInspectionEnvelopeDto;
  /** Legacy signed credential wrapper for POST /v1/evidence/verify. */
  credential?: LegacyCredentialDto;
  /** PROPOSED mock-only testing flag for Phase 2 verification outcome simulation. */
  simulateOutcome?: "pass" | "fail" | "unavailable";
}

/**
 * PROPOSED — To be confirmed with M1/M2/M5 during integration.
 */
export interface VerifyEvidenceResult {
  evidenceId: string;
  verified: boolean;
  /** PROPOSED: Explicit three-way outcome for UI display. */
  outcome: "passed" | "failed" | "unavailable";
  simulated: boolean;
  reason: string;
  checkedAtMs: number;
}

/**
 * PROPOSED — To be confirmed with M1/M2/M5 during integration.
 */
export interface SubmitClaimEvidenceInput {
  warrantyId: string;
  deviceId: string;
  faultSummary: string;
  findings: InspectionFinding[];
  /** PROPOSED: Optional baseline inspection evidence ID referenced by the buyer. */
  supportingBaselineEvidenceId?: string;
  /** PROPOSED mock-only testing flag for Phase 3 failure simulation. */
  simulateError?: boolean;
}

/**
 * PROPOSED — Private off-chain claim evidence viewable only by the named adjudicator.
 * Never placed on chain-side Claim/Warranty objects or public passport views.
 */
export type PrivateClaimEvidence = PrivateClaimEvidenceRecord;

/**
 * PROPOSED — To be confirmed with M1/M2/M5 during integration.
 */
export interface DeviceDetailsResult {
  passport: DevicePassport;
  evidences: InspectionEvidence[];
  warranties: Warranty[];
  /** Preserved M2 v2 PublicPassport payload in HTTP evidence mode. */
  publicPassport?: PublicPassportDto;
  /** False when chain settlement is disconnected / unsupported. */
  warrantiesSupported?: boolean;
}

/**
 * Interface corresponding to Member 2's Evidence HTTP API:
 * - POST /v1/devices
 * - GET  /v1/devices/:passportId
 * - POST /v1/inspectors
 * - GET  /v1/inspectors/:id
 * - POST /v1/inspection-credentials
 * - POST /v1/inspections
 * - GET  /v1/inspections/:evidenceId
 * - POST /v1/evidence/verify
 *
 * Note: listDevices() and getPrivateClaimEvidence() are proposed frontend helpers
 * to be confirmed with M2/M5 during integration.
 */
export interface EvidenceApiClient {
  listDevices(): Promise<DevicePassport[]>;
  createDevice(input: CreateDeviceInput): Promise<DevicePassport>;
  createInspection(input: CreateInspectionInput): Promise<InspectionEvidence>;
  getDevice(deviceId: string): Promise<DeviceDetailsResult | null>;
  verifyEvidence(input: VerifyEvidenceInput): Promise<VerifyEvidenceResult>;
  submitClaimEvidence(
    input: SubmitClaimEvidenceInput
  ): Promise<InspectionEvidence>;
  getPrivateClaimEvidence?(
    evidenceId: string
  ): Promise<PrivateClaimEvidence | null>;
}

/**
 * PROPOSED — To be confirmed with M1/M5 during integration.
 */
export interface FundWarrantyInput {
  deviceId: string;
  actorPkh: string;
  buyerPkh: string;
  sellerPkh: string;
  inspectorPkh: string;
  policyHash: string;
  evidenceCommitment: string;
  collateralLovelace: string;
  expiryMs: number;
  policySummary?: string;
  walletAddress?: string;
  walletSignTx?: (txCborHex: string, partialSign?: boolean) => Promise<string>;
  simulateTxState?: TxState;
  onTxStateChange?: (tx: TxResult) => void;
}

/**
 * PROPOSED — To be confirmed with M1/M5 during integration.
 */
export interface OpenClaimInput {
  warrantyId: string;
  evidenceId: string;
  actorPkh: string;
  resolutionDeadlineMs: number;
  faultCode?: "POWER_FAILURE" | "DISPLAY_FAILURE";
  faultSummary?: string;
  walletAddress?: string;
  walletSignTx?: (txCborHex: string, partialSign?: boolean) => Promise<string>;
  simulateTxState?: TxState;
  onTxStateChange?: (tx: TxResult) => void;
}

/**
 * PROPOSED — To be confirmed with M1/M5 during integration.
 */
export interface DecideClaimInput {
  claimId: string;
  warrantyId: string;
  actorPkh: string;
  decision: "APPROVE" | "REJECT";
  decisionReason?: string;
  evidenceId?: string;
  recipientAddress?: string;
  walletAddress?: string;
  walletSignTx?: (txCborHex: string, partialSign?: boolean) => Promise<string>;
  simulateTxState?: TxState;
  onTxStateChange?: (tx: TxResult) => void;
}

/**
 * PROPOSED — To be confirmed with M1/M5 during integration.
 */
export interface RefundWarrantyInput {
  warrantyId: string;
  actorPkh: string;
  walletAddress?: string;
  walletSignTx?: (txCborHex: string, partialSign?: boolean) => Promise<string>;
  simulateTxState?: TxState;
  onTxStateChange?: (tx: TxResult) => void;
}

/**
 * PROPOSED — To be confirmed with M1/M2/M5 during integration.
 */
export interface WarrantyDetailsResult {
  warranty: Warranty;
  claims: Claim[];
}

/**
 * Interface corresponding to Member 1's Cardano Chain Adapter.
 */
export interface ChainAdapter {
  listWarranties(): Promise<Warranty[]>;
  listClaims(): Promise<Claim[]>;
  fundWarranty(input: FundWarrantyInput): Promise<TxResult>;
  openClaim(input: OpenClaimInput): Promise<TxResult>;
  decideClaim(input: DecideClaimInput): Promise<TxResult>;
  refundWarranty(input: RefundWarrantyInput): Promise<TxResult>;
  getWarrantyState(warrantyId: string): Promise<WarrantyDetailsResult | null>;
}
