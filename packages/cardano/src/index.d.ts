import type { LucidEvolution, TransactionConfirmation, TxSignBuilder } from "@lucid-evolution/lucid";

export interface WarrantyBlueprint {
  validators: { title: string; compiledCode: string; hash: string }[];
}

export interface FundingTerms {
  deviceId: string;
  sellerPkh: string;
  buyerPkh: string;
  inspectorPkh: string;
  policyHash: string;
  evidenceCommitment: string;
  expiryMs: number;
  resolutionWindowMs: number;
  collateralLovelace: "25000000";
  complianceStatus: "DOCUMENTED";
}

export interface LiveWarranty extends Omit<FundingTerms, "complianceStatus"> {
  warrantyId: string;
  txHash: string;
  utxoRef: string;
  state: "ACTIVE" | "CLAIM_OPEN";
}

export interface OpenClaim {
  warrantyId: string;
  claimId: string;
  openedAt: number;
  resolutionDeadlineMs: number;
  overdue: boolean;
  status: "OPEN";
}

export interface ClaimEvidenceExport {
  commitmentVersion: 1;
  claimId: string;
  warrantyId: string;
  passportId: string;
  evidenceId: string;
  commitmentHex: string;
  verifiedAtMs: number;
  simulated: true;
}

interface TransactionDetails {
  warrantyId: string;
  claimId?: string;
  resultingState: "ACTIVE" | "CLAIM_OPEN" | "PAID" | "REFUNDED";
}

export interface PreparedTransaction extends TransactionDetails {
  transaction: TxSignBuilder;
}

export interface SubmittedTransaction extends TransactionDetails {
  txHash: string;
  state: "submitted";
}

export type TransactionResult = SubmittedTransaction |
  (Omit<SubmittedTransaction, "state"> & {
    state: "confirmed";
    confirmation: TransactionConfirmation;
  }) |
  (Omit<SubmittedTransaction, "state"> & { state: "failed"; error: string });

export interface WarrantyAdapter {
  policyId: string;
  scriptAddress: string;
  fundWarranty(input: FundingTerms): Promise<PreparedTransaction>;
  openClaim(input: { warrantyId: string }): Promise<PreparedTransaction>;
  decideClaim(input: {
    warrantyId: string;
    claimId: string;
    decision: "APPROVE" | "REJECT";
    evidence: ClaimEvidenceExport;
    recipientAddress?: string;
  }): Promise<PreparedTransaction>;
  refundWarranty(input: {
    warrantyId: string;
    recipientAddress?: string;
  }): Promise<PreparedTransaction>;
  getWarrantyState(warrantyId: string): Promise<{ warranty: LiveWarranty; claims: OpenClaim[] } | null>;
  listWarranties(): Promise<LiveWarranty[]>;
  listClaims(): Promise<OpenClaim[]>;
}

export function createWarrantyAdapter(config: {
  lucid: LucidEvolution;
  blueprint: WarrantyBlueprint;
}): WarrantyAdapter;

export function signAndSubmit(prepared: PreparedTransaction): Promise<SubmittedTransaction>;

export function getTransactionStatus(
  lucid: LucidEvolution, submission: SubmittedTransaction,
): Promise<TransactionResult>;

export function getClaimEvidence(config: {
  baseUrl: string;
  token: string;
  claimId: string;
  evidenceId: string;
  signal?: AbortSignal;
}): Promise<ClaimEvidenceExport>;
