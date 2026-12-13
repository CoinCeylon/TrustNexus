import {
  CARDANO_NO_STORE,
  cardanoErrorResponse,
  parseCardanoJsonBody,
} from "@/lib/cardano/api-helpers";
import { pollCardanoTxStatus } from "@/lib/cardano/server-service";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await parseCardanoJsonBody(request);
    const status = await pollCardanoTxStatus({
      txHash: String(body.txHash ?? ""),
      warrantyId: String(body.warrantyId ?? ""),
      claimId: typeof body.claimId === "string" ? body.claimId : undefined,
      resultingState: String(body.resultingState ?? "ACTIVE"),
    });
    return Response.json(status, { status: 200, headers: CARDANO_NO_STORE });
  } catch (err) {
    return cardanoErrorResponse(err, 502);
  }
}
