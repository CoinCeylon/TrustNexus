/**
 * ChainAdapter boundary implementations when real Cardano settlement is not yet integrated.
 *
 * Member 1 owns contracts/cardano/ and packages/cardano/.
 * - RealChainAdapterBoundary: used when NEXT_PUBLIC_ADAPTER_MODE=real (awaits Phase 4B.2).
 * - HttpModeBlockedChainBoundary: used when NEXT_PUBLIC_EVIDENCE_MODE=http and
 *   NEXT_PUBLIC_ADAPTER_MODE=mock so mock warranty/claim mutations are blocked and
 *   backend passport IDs never enter mock transactions.
 */

import type {
  ChainAdapter,
  DecideClaimInput,
  FundWarrantyInput,
  OpenClaimInput,
  RefundWarrantyInput,
  WarrantyDetailsResult,
} from "@/lib/adapters/types";
import { NotIntegratedError, NotSupportedError } from "@/lib/config";
import type { Claim, TxResult, Warranty } from "@/types/shared.temp";

const CARDANO_NOT_INTEGRATED_MSG =
  "Cardano adapter not integrated yet. Blockchain settlement is not connected yet.";

const HTTP_CHAIN_BLOCKED_MSG =
  "Blockchain settlement is not connected yet. Mock warranty and claim operations are blocked while HTTP evidence mode is active.";

export class RealChainAdapterBoundary implements ChainAdapter {
  async listWarranties(): Promise<Warranty[]> {
    throw new NotIntegratedError(CARDANO_NOT_INTEGRATED_MSG);
  }

  async listClaims(): Promise<Claim[]> {
    throw new NotIntegratedError(CARDANO_NOT_INTEGRATED_MSG);
  }

  async fundWarranty(_input: FundWarrantyInput): Promise<TxResult> {
    void _input;
    throw new NotIntegratedError(CARDANO_NOT_INTEGRATED_MSG);
  }

  async openClaim(_input: OpenClaimInput): Promise<TxResult> {
    void _input;
    throw new NotIntegratedError(CARDANO_NOT_INTEGRATED_MSG);
  }

  async decideClaim(_input: DecideClaimInput): Promise<TxResult> {
    void _input;
    throw new NotIntegratedError(CARDANO_NOT_INTEGRATED_MSG);
  }

  async refundWarranty(_input: RefundWarrantyInput): Promise<TxResult> {
    void _input;
    throw new NotIntegratedError(CARDANO_NOT_INTEGRATED_MSG);
  }

  async getWarrantyState(
    _warrantyId: string
  ): Promise<WarrantyDetailsResult | null> {
    void _warrantyId;
    throw new NotIntegratedError(CARDANO_NOT_INTEGRATED_MSG);
  }
}

export class HttpModeBlockedChainBoundary implements ChainAdapter {
  async listWarranties(): Promise<Warranty[]> {
    throw new NotSupportedError(HTTP_CHAIN_BLOCKED_MSG);
  }

  async listClaims(): Promise<Claim[]> {
    throw new NotSupportedError(HTTP_CHAIN_BLOCKED_MSG);
  }

  async fundWarranty(_input: FundWarrantyInput): Promise<TxResult> {
    void _input;
    throw new NotSupportedError(HTTP_CHAIN_BLOCKED_MSG);
  }

  async openClaim(_input: OpenClaimInput): Promise<TxResult> {
    void _input;
    throw new NotSupportedError(HTTP_CHAIN_BLOCKED_MSG);
  }

  async decideClaim(_input: DecideClaimInput): Promise<TxResult> {
    void _input;
    throw new NotSupportedError(HTTP_CHAIN_BLOCKED_MSG);
  }

  async refundWarranty(_input: RefundWarrantyInput): Promise<TxResult> {
    void _input;
    throw new NotSupportedError(HTTP_CHAIN_BLOCKED_MSG);
  }

  async getWarrantyState(
    _warrantyId: string
  ): Promise<WarrantyDetailsResult | null> {
    void _warrantyId;
    throw new NotSupportedError(HTTP_CHAIN_BLOCKED_MSG);
  }
}
