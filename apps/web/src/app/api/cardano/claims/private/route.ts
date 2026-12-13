import {
  CARDANO_NO_STORE,
  cardanoErrorResponse,
  parseCardanoJsonBody,
} from "@/lib/cardano/api-helpers";
import { getPrivateClaimForInspector } from "@/lib/cardano/server-service";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await parseCardanoJsonBody(request);
    const claim = await getPrivateClaimForInspector(
      String(body.claimId ?? ""),
      String(body.actorPkh ?? "")
    );
    if (!claim) {
      return Response.json(
        { error: "NOT_FOUND", message: "Private claim evidence not found." },
        { status: 404, headers: CARDANO_NO_STORE }
      );
    }
    return Response.json(claim, { status: 200, headers: CARDANO_NO_STORE });
  } catch (err) {
    return cardanoErrorResponse(err, 400);
  }
}
