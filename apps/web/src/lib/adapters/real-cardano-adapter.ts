/**
 * Real browser-safe ChainAdapter client connected to Member 1's `@trustnexus/cardano`
 * via server-side Next.js API routes (`/api/cardano/*`).
 *
 * Supports:
 * - Local Cardano Ledger Emulator (`NEXT_PUBLIC_CARDANO_PROVIDER=emulator`)
 * - Cardano Preview / Preprod testnets (`NEXT_PUBLIC_CARDANO_PROVIDER=preview|preprod`)
 *   with browser CIP-30 signing (`walletSignTx`) and confirmation polling.
 */

import type {
  ChainAdapter,
  DecideClaimInput,
  FundWarrantyInput,
  OpenClaimInput,
  RefundWarrantyInput,
  WarrantyDetailsResult,
} from "@/lib/adapters/types";
import type { Claim, TxResult, Warranty } from "@/types/shared.temp";

type ServerTxResponse =
  | {
      mode: "executed";
      tx: TxResult;
      warrantyId?: string;
      claimId?: string;
    }
  | {
      mode: "needs_signature";
      unsignedTxCborHex: string;
      warrantyId: string;
      claimId?: string;
      resultingState: string;
    };

async function readCardanoJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as
    | (T & { message?: string; error?: string })
    | null;
  if (!res.ok) {
    throw new Error(
      data?.message || `Cardano service request failed (HTTP ${res.status}).`
    );
  }
  if (!data) {
    throw new Error("Cardano service returned an empty response.");
  }
  return data;
}

async function completeWalletSignatureAndPoll(
  prep: Extract<ServerTxResponse, { mode: "needs_signature" }>,
  walletSignTx?: (txCborHex: string, partialSign?: boolean) => Promise<string>,
  onTxStateChange?: (tx: TxResult) => void
): Promise<TxResult> {
  if (!walletSignTx) {
    throw new Error(
      "Connected CIP-30 wallet does not support signTx(). Reconnect a compatible Cardano testnet wallet."
    );
  }
  const witnessSetCborHex = await walletSignTx(prep.unsignedTxCborHex, true);
  const submitted = await readCardanoJson<TxResult>("/api/cardano/tx/submit", {
    method: "POST",
    body: JSON.stringify({
      unsignedTxCborHex: prep.unsignedTxCborHex,
      witnessSetCborHex,
      warrantyId: prep.warrantyId,
      claimId: prep.claimId,
    }),
  });
  onTxStateChange?.(submitted);

  // Poll up to ~90s for on-chain confirmation
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((r) => setTimeout(r, 3_000));
    const status = await readCardanoJson<TxResult>("/api/cardano/tx/status", {
      method: "POST",
      body: JSON.stringify({
        txHash: submitted.txHash,
        warrantyId: prep.warrantyId,
        claimId: prep.claimId,
        resultingState: prep.resultingState,
      }),
    });
    if (status.state === "confirmed" || status.state === "failed") {
      onTxStateChange?.(status);
      return status;
    }
  }

  return submitted;
}

export class RealCardanoChainAdapter implements ChainAdapter {
  async listWarranties(): Promise<Warranty[]> {
    if (typeof window === "undefined") {
      return [];
    }
    const data = await readCardanoJson<{ warranties: Warranty[] }>(
      "/api/cardano/warranties"
    );
    return data.warranties;
  }

  async listClaims(): Promise<Claim[]> {
    if (typeof window === "undefined") {
      return [];
    }
    const data = await readCardanoJson<{ claims: Claim[] }>(
      "/api/cardano/warranties"
    );
    return data.claims;
  }

  async getWarrantyState(
    warrantyId: string
  ): Promise<WarrantyDetailsResult | null> {
    if (typeof window === "undefined") {
      return null;
    }
    const res = await fetch(
      `/api/cardano/warranties/${encodeURIComponent(warrantyId)}`,
      {
        headers: { Accept: "application/json" },
        cache: "no-store",
      }
    );
    if (res.status === 404) {
      return null;
    }
    const data = (await res.json().catch(() => null)) as
      | (WarrantyDetailsResult & { message?: string })
      | null;
    if (!res.ok) {
      throw new Error(
        data?.message || `Cardano warranty lookup failed (HTTP ${res.status}).`
      );
    }
    return data;
  }

  async fundWarranty(input: FundWarrantyInput): Promise<TxResult> {
    const res = await readCardanoJson<ServerTxResponse>(
      "/api/cardano/warranties/fund",
      {
        method: "POST",
        body: JSON.stringify({
          deviceId: input.deviceId,
          actorPkh: input.actorPkh,
          buyerPkh: input.buyerPkh,
          sellerPkh: input.sellerPkh,
          inspectorPkh: input.inspectorPkh,
          policyHash: input.policyHash,
          evidenceCommitment: input.evidenceCommitment,
          collateralLovelace: input.collateralLovelace,
          expiryMs: input.expiryMs,
          policySummary: input.policySummary,
          walletAddress: input.walletAddress,
        }),
      }
    );
    if (res.mode === "executed") {
      input.onTxStateChange?.(res.tx);
      return res.tx;
    }
    return completeWalletSignatureAndPoll(
      res,
      input.walletSignTx,
      input.onTxStateChange
    );
  }

  async openClaim(input: OpenClaimInput): Promise<TxResult> {
    const res = await readCardanoJson<ServerTxResponse>(
      "/api/cardano/claims/open",
      {
        method: "POST",
        body: JSON.stringify({
          warrantyId: input.warrantyId,
          actorPkh: input.actorPkh,
          baselineEvidenceId: input.evidenceId || undefined,
          faultCode: input.faultCode ?? "POWER_FAILURE",
          faultSummary:
            input.faultSummary ??
            "Buyer reported covered hardware fault for inspector review.",
          walletAddress: input.walletAddress,
        }),
      }
    );
    if (res.mode === "executed") {
      input.onTxStateChange?.(res.tx);
      return res.tx;
    }
    return completeWalletSignatureAndPoll(
      res,
      input.walletSignTx,
      input.onTxStateChange
    );
  }

  async decideClaim(input: DecideClaimInput): Promise<TxResult> {
    const res = await readCardanoJson<ServerTxResponse>(
      "/api/cardano/claims/decide",
      {
        method: "POST",
        body: JSON.stringify({
          claimId: input.claimId,
          warrantyId: input.warrantyId,
          actorPkh: input.actorPkh,
          decision: input.decision,
          decisionReason: input.decisionReason ?? "",
          evidenceId: input.evidenceId,
          recipientAddress: input.recipientAddress,
          walletAddress: input.walletAddress,
        }),
      }
    );
    if (res.mode === "executed") {
      input.onTxStateChange?.(res.tx);
      return res.tx;
    }
    return completeWalletSignatureAndPoll(
      res,
      input.walletSignTx,
      input.onTxStateChange
    );
  }

  async refundWarranty(input: RefundWarrantyInput): Promise<TxResult> {
    const res = await readCardanoJson<ServerTxResponse>(
      "/api/cardano/warranties/refund",
      {
        method: "POST",
        body: JSON.stringify({
          warrantyId: input.warrantyId,
          actorPkh: input.actorPkh,
          walletAddress: input.walletAddress,
        }),
      }
    );
    if (res.mode === "executed") {
      input.onTxStateChange?.(res.tx);
      return res.tx;
    }
    return completeWalletSignatureAndPoll(
      res,
      input.walletSignTx,
      input.onTxStateChange
    );
  }
}
