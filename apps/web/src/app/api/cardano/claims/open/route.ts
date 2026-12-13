import {
  CARDANO_NO_STORE,
  cardanoErrorResponse,
  parseCardanoJsonBody,
} from "@/lib/cardano/api-helpers";
import { openCardanoClaim } from "@/lib/cardano/server-service";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await parseCardanoJsonBody(request);
    const faultCode =
      body.faultCode === "DISPLAY_FAILURE" ? "DISPLAY_FAILURE" : "POWER_FAILURE";
    const result = await openCardanoClaim({
      warrantyId: String(body.warrantyId ?? ""),
      actorPkh: String(body.actorPkh ?? ""),
      baselineEvidenceId:
        typeof body.baselineEvidenceId === "string" && body.baselineEvidenceId.trim()
          ? body.baselineEvidenceId.trim()
          : undefined,
      faultCode,
      faultSummary: String(body.faultSummary ?? ""),
      walletAddress:
        typeof body.walletAddress === "string" ? body.walletAddress : undefined,
    });
    return Response.json(result, { status: 200, headers: CARDANO_NO_STORE });
  } catch (err) {
    return cardanoErrorResponse(err, 400);
  }
}
