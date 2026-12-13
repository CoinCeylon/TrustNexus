import {
  MAX_PROXY_BODY_BYTES,
  ProxyBodyError,
  readLimitedJsonBody,
} from "@/lib/proxy/evidence-proxy";

export const CARDANO_NO_STORE = { "Cache-Control": "no-store" } as const;

export async function parseCardanoJsonBody(
  request: Request
): Promise<Record<string, unknown>> {
  const text = await readLimitedJsonBody(request, MAX_PROXY_BODY_BYTES);
  return JSON.parse(text) as Record<string, unknown>;
}

export function cardanoErrorResponse(err: unknown, fallbackStatus = 400): Response {
  if (err instanceof ProxyBodyError) {
    return Response.json(
      { error: err.errorCode, message: err.message },
      { status: err.status, headers: CARDANO_NO_STORE }
    );
  }
  const message =
    err instanceof Error ? err.message : "Cardano operation failed.";
  const status = /forbidden|only the named/i.test(message)
    ? 403
    : /not found/i.test(message)
      ? 404
      : /not enabled|configure|unavailable/i.test(message)
        ? 503
        : fallbackStatus;
  return Response.json(
    { error: "CARDANO_ERROR", message },
    { status, headers: CARDANO_NO_STORE }
  );
}
