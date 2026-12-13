import {
  CARDANO_NO_STORE,
  cardanoErrorResponse,
  parseCardanoJsonBody,
} from "@/lib/cardano/api-helpers";
import { fundCardanoWarranty } from "@/lib/cardano/server-service";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await parseCardanoJsonBody(request);
    const result = await fundCardanoWarranty({
      deviceId: String(body.deviceId ?? ""),
      actorPkh: String(body.actorPkh ?? ""),
      buyerPkh: String(body.buyerPkh ?? ""),
      sellerPkh: String(body.sellerPkh ?? ""),
      inspectorPkh: String(body.inspectorPkh ?? ""),
      policyHash: String(body.policyHash ?? ""),
      evidenceCommitment: String(body.evidenceCommitment ?? ""),
      collateralLovelace: String(body.collateralLovelace ?? "25000000"),
      expiryMs: Number(body.expiryMs),
      resolutionWindowMs:
        body.resolutionWindowMs !== undefined
          ? Number(body.resolutionWindowMs)
          : undefined,
      policySummary:
        typeof body.policySummary === "string" ? body.policySummary : undefined,
      walletAddress:
        typeof body.walletAddress === "string" ? body.walletAddress : undefined,
    });
    return Response.json(result, { status: 200, headers: CARDANO_NO_STORE });
  } catch (err) {
    return cardanoErrorResponse(err, 400);
  }
}
