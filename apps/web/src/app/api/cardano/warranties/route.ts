import {
  CARDANO_NO_STORE,
  cardanoErrorResponse,
} from "@/lib/cardano/api-helpers";
import { listCardanoWarrantiesAndClaims } from "@/lib/cardano/server-service";

export async function GET(): Promise<Response> {
  try {
    const data = await listCardanoWarrantiesAndClaims();
    return Response.json(data, { status: 200, headers: CARDANO_NO_STORE });
  } catch (err) {
    return cardanoErrorResponse(err, 502);
  }
}
