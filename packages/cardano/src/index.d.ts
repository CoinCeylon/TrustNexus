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

export interface ApprovedClaim extends Omit<OpenClaim, "status" | "overdue"> {
  status: "APPROVED";
  decisionTxHash: string;
}

interface SettlementPayment {
  warrantyId: string;
  txHash: string;
  outputIndex: number;
  recipientAddress: string;
  collateralLovelace: "25000000";
}

export type SettlementReceipt = SettlementPayment & (
  { state: "PAID"; claimId: string; claimEvidenceCommitment: string } |
  { state: "REFUNDED" }
);

export type WarrantyDetails =
  { warranty: LiveWarranty; claims: OpenClaim[]; settlement?: never } |
  {
    warranty: Omit<LiveWarranty, "state"> & { state: SettlementReceipt["state"] };
    claims: ApprovedClaim[];
    settlement: SettlementReceipt;
  };

export interface SettlementOutput {
  txHash: string;
  outputIndex: number;
  address: string;
  assets: Record<string, bigint>;
  datum?: string | null;
  scriptRef?: unknown;
}

export interface SettlementHistory {
  network: "Preview" | "Preprod" | "Custom";
  /** Resolve a confirmed, valid burn of exactly one unit and its ordinary inputs and outputs. */
  getBurn(unit: string): Promise<{
    txHash: string;
    inputs: SettlementOutput[];
    outputs: SettlementOutput[];
  } | null>;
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
  getWarrantyState(warrantyId: string): Promise<WarrantyDetails | null>;
  getSettlementReceipt(warrantyId: string): Promise<SettlementReceipt | null>;
  listWarranties(): Promise<LiveWarranty[]>;
  listClaims(): Promise<OpenClaim[]>;
}

export function createWarrantyAdapter(config: {
  lucid: LucidEvolution;
  blueprint: WarrantyBlueprint;
  settlementHistory?: SettlementHistory;
}): WarrantyAdapter;

export function createBlockfrostSettlementHistory(config: {
  network: "Preview" | "Preprod";
  projectId: string;
}): SettlementHistory;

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
