import {
  CARDANO_NO_STORE,
  cardanoErrorResponse,
  parseCardanoJsonBody,
} from "@/lib/cardano/api-helpers";
import { refundCardanoWarranty } from "@/lib/cardano/server-service";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await parseCardanoJsonBody(request);
    const result = await refundCardanoWarranty({
      warrantyId: String(body.warrantyId ?? ""),
      actorPkh: String(body.actorPkh ?? ""),
      walletAddress:
        typeof body.walletAddress === "string" ? body.walletAddress : undefined,
    });
    return Response.json(result, { status: 200, headers: CARDANO_NO_STORE });
  } catch (err) {
    return cardanoErrorResponse(err, 400);
  }
}
