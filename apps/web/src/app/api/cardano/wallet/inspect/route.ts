import {
  CARDANO_NO_STORE,
  cardanoErrorResponse,
  parseCardanoJsonBody,
} from "@/lib/cardano/api-helpers";
import { inspectWalletAddressHex } from "@/lib/cardano/server-service";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await parseCardanoJsonBody(request);
    const hex = typeof body.encodedAddressHex === "string" ? body.encodedAddressHex : "";
    const info = await inspectWalletAddressHex(hex);
    return Response.json(info, { status: 200, headers: CARDANO_NO_STORE });
  } catch (err) {
    return cardanoErrorResponse(err, 400);
  }
}
