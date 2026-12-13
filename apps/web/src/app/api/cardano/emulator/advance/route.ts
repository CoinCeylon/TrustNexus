import {
  CARDANO_NO_STORE,
  cardanoErrorResponse,
  parseCardanoJsonBody,
} from "@/lib/cardano/api-helpers";
import { advanceEmulatorLedger } from "@/lib/cardano/server-service";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await parseCardanoJsonBody(request);
    const result = await advanceEmulatorLedger(Number(body.slots ?? 1));
    return Response.json(result, { status: 200, headers: CARDANO_NO_STORE });
  } catch (err) {
    return cardanoErrorResponse(err, 400);
  }
}
