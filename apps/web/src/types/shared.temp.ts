/**
 * TEMPORARY: Replace these local definitions with the official packages/shared
 * types when Member 5 publishes the agreed shared interfaces.
 *
 * Derived from TrueCircuit Project Plan — Section 06 (Integration contract).
 * Fields or enum values marked "PROPOSED" are temporary assumptions subject to
 * confirmation by Members 1, 2, and 5 before Phase 4 integration.
 */

/**
 * Fixed inspection finding display statuses (Section 06 & Section 16).
 */
export type FindingStatus = "supported" | "disputed" | "unknown";

/**
 * Warranty contract state values (Section 05 & Section 06).
 */
export type WarrantyState = "ACTIVE" | "CLAIM_OPEN" | "PAID" | "REFUNDED";

/**
 * Transaction submission/confirmation lifecycle state (Section 06).
 */
export type TxState = "submitted" | "confirmed" | "failed";

/**
 * PROPOSED: Device identity consistency status.
 * Pending confirmation by Member 2 (Evidence API) and Member 5 (Shared Types).
 */
export type IdentityStatus = "consistent" | "conflict" | "unknown";

/**
 * PROPOSED: Device regulatory/import compliance status.
 * Kept strictly separate from identityStatus and physical authenticity.
 * Pending confirmation by Member 2 (Evidence API) and Member 5 (Shared Types).
 */
export type ComplianceStatus =
  | "not_verified"
  | "documented"
  | "non_compliant_flagged";

/**
 * PROPOSED: Claim lifecycle display status.
 * Pending confirmation by Member 1 (Cardano), Member 2 (Evidence API), and Member 5.
 */
export type ClaimStatus = "OPEN" | "APPROVED" | "REJECTED" | "OVERDUE";

/**
 * PROPOSED: Structured inspection claim finding attached to an InspectionEvidence record.
 * Pending confirmation by Member 2 and Member 5.
 */
export interface InspectionFinding {
  claimKey: string;
  label: string;
  status: FindingStatus;
  detail: string;
  limitations?: string;
}

/**
 * Digital Device Passport (Section 06 minimum fields + proposed display metadata).
 */
export interface DevicePassport {
  /** Opaque UUID — never a raw IMEI or hardware serial number. */
  deviceId: string;
  model: string;
  identityStatus: IdentityStatus;
  complianceStatus: ComplianceStatus;
  evidenceIds: string[];
  /** PROPOSED: Optional human-readable note on provenance/scope limitations. */
  provenanceNote?: string;
  /** PROPOSED: True for synthetic Phase 1–3 demo fixtures. */
  simulated?: boolean;
}

/**
 * Signed Inspection Evidence Record (Section 06 minimum fields + proposed metadata).
 */
export interface InspectionEvidence {
  evidenceId: string;
  deviceId: string;
  issuerId: string;
  /** UTC milliseconds */
  issuedAt: number;
  findings: InspectionFinding[];
  /** Hex-encoded commitment salt (simulated in mock mode). */
  salt: string;
  /** Lowercase 64-char hex SHA-256 commitment (simulated in mock mode). */
  commitment: string;
  /** Lowercase hex signature (simulated in mock mode; not cryptographically valid). */
  signature: string;
  keyId: string;
  schemaVersion: string;
  /** PROPOSED: Optional issuer display label (fictional in mock mode). */
  issuerLabel?: string;
  /** PROPOSED: Optional scope description for the inspection. */
  scope?: string;
  /** PROPOSED: Explicit limitations of what this report does and does not prove. */
  limitations?: string[];
  /** PROPOSED: True for synthetic Phase 1–3 demo fixtures. */
  simulated?: boolean;
}

/**
 * Funded Collateral-Backed Warranty (Section 06 minimum fields + proposed summary).
 */
export interface Warranty {
  warrantyId: string;
  deviceId: string;
  /** Fictional / testnet Cardano public-key hash (lowercase hex). */
  buyerPkh: string;
  /** Fictional / testnet Cardano public-key hash (lowercase hex). */
  sellerPkh: string;
  /** Fictional / testnet Cardano public-key hash (lowercase hex). */
  inspectorPkh: string;
  /** Lowercase 64-char hex SHA-256 policy digest. */
  policyHash: string;
  /** Lowercase 64-char hex SHA-256 commitment binding evidence to warranty. */
  evidenceCommitment: string;
  /** Decimal string in lovelace (e.g., "25000000" = 25 test ADA). */
  collateralLovelace: string;
  /** UTC milliseconds */
  expiryMs: number;
  state: WarrantyState;
  utxoRef: string;
  /** Lowercase 64-char hex transaction hash (simulated in mock mode). */
  txHash: string;
  /** PROPOSED: Human-readable summary of covered fault terms for UI display. */
  policySummary?: string;
  /** PROPOSED: True for synthetic Phase 1–3 demo fixtures. */
  simulated?: boolean;
  /** Cardano ledger source when backed by Member 1's adapter. */
  ledgerSource?: "mock" | "emulator" | "preview" | "preprod";
  /** True when executed on the local Lucid Cardano emulator rather than public testnet. */
  isEmulator?: boolean;
  /** Confirmed Cardano payout/refund settlement metadata if state token was burned. */
  settlementReceipt?: {
    state: "PAID" | "REFUNDED";
    txHash: string;
    outputIndex: number;
    recipientAddress: string;
    collateralLovelace: string;
    claimId?: string;
    claimEvidenceCommitment?: string;
  };
}

/**
 * Warranty Claim Record (Section 06 minimum fields).
 * Private fault descriptions MUST remain in the off-chain Evidence API layer
 * and MUST NOT be stored on chain-side Claim records or public views.
 */
export interface Claim {
  claimId: string;
  warrantyId: string;
  evidenceId: string;
  status: ClaimStatus;
  /** UTC milliseconds */
  openedAt: number;
  /** UTC milliseconds */
  resolutionDeadlineMs: number;
  /** Lowercase 64-char hex decision tx hash, or null while pending adjudication. */
  decisionTxHash: string | null;
  /** PROPOSED: Short non-PII adjudication outcome summary (not buyer private fault report). */
  decisionNote?: string;
  /** PROPOSED: True for synthetic Phase 1–3 demo fixtures. */
  simulated?: boolean;
  /** True when backed by the local Cardano emulator rather than public testnet. */
  isEmulator?: boolean;
}

/**
 * Transaction Execution Result (Section 06).
 */
export interface TxResult {
  txHash: string;
  state: TxState;
  error?: string;
  warrantyId?: string;
  claimId?: string;
  isEmulator?: boolean;
  ledgerSource?: "mock" | "emulator" | "preview" | "preprod";
}
