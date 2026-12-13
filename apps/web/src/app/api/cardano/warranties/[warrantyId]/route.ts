import {
  CARDANO_NO_STORE,
  cardanoErrorResponse,
} from "@/lib/cardano/api-helpers";
import { getCardanoWarrantyDetails } from "@/lib/cardano/server-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ warrantyId: string }> }
): Promise<Response> {
  try {
    const { warrantyId } = await context.params;
    const details = await getCardanoWarrantyDetails(warrantyId);
    if (!details) {
      return Response.json(
        { error: "NOT_FOUND", message: "Warranty not found." },
        { status: 404, headers: CARDANO_NO_STORE }
      );
    }
    return Response.json(details, { status: 200, headers: CARDANO_NO_STORE });
  } catch (err) {
    return cardanoErrorResponse(err, 502);
  }
}
