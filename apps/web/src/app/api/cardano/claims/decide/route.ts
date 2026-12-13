import {
  CARDANO_NO_STORE,
  cardanoErrorResponse,
  parseCardanoJsonBody,
} from "@/lib/cardano/api-helpers";
import { decideCardanoClaim } from "@/lib/cardano/server-service";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await parseCardanoJsonBody(request);
    const decision = body.decision === "APPROVE" ? "APPROVE" : body.decision === "REJECT" ? "REJECT" : null;
    if (!decision) {
      return Response.json(
        { error: "INVALID_REQUEST", message: "Decision must be APPROVE or REJECT." },
        { status: 400, headers: CARDANO_NO_STORE }
      );
    }
    const result = await decideCardanoClaim({
      claimId: String(body.claimId ?? ""),
      warrantyId: String(body.warrantyId ?? ""),
      actorPkh: String(body.actorPkh ?? ""),
      decision,
      decisionReason: String(body.decisionReason ?? ""),
      walletAddress:
        typeof body.walletAddress === "string" ? body.walletAddress : undefined,
      recipientAddress:
        typeof body.recipientAddress === "string"
          ? body.recipientAddress
          : undefined,
      evidenceId:
        typeof body.evidenceId === "string" ? body.evidenceId : undefined,
    });
    return Response.json(result, { status: 200, headers: CARDANO_NO_STORE });
  } catch (err) {
    return cardanoErrorResponse(err, 400);
  }
}
