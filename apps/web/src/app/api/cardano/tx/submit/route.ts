import {
  CARDANO_NO_STORE,
  cardanoErrorResponse,
  parseCardanoJsonBody,
} from "@/lib/cardano/api-helpers";
import { submitSignedCardanoTx } from "@/lib/cardano/server-service";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await parseCardanoJsonBody(request);
    const tx = await submitSignedCardanoTx({
      unsignedTxCborHex: String(body.unsignedTxCborHex ?? ""),
      witnessSetCborHex: String(body.witnessSetCborHex ?? ""),
      warrantyId: String(body.warrantyId ?? ""),
      claimId: typeof body.claimId === "string" ? body.claimId : undefined,
    });
    return Response.json(tx, { status: 200, headers: CARDANO_NO_STORE });
  } catch (err) {
    return cardanoErrorResponse(err, 400);
  }
}
