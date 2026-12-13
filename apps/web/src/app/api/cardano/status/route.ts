import { connection } from "next/server";
import { CARDANO_NO_STORE } from "@/lib/cardano/api-helpers";
import { getCardanoStatus } from "@/lib/cardano/server-service";

export async function GET(): Promise<Response> {
  await connection();
  const status = await getCardanoStatus();
  return Response.json(status, { status: 200, headers: CARDANO_NO_STORE });
}
