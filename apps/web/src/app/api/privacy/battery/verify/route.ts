import {
  getMidnightInfrastructureStatus,
  verifyMidnightBatteryProof,
} from "@/lib/privacy/midnight-battery";
import {
  MAX_PROXY_BODY_BYTES,
  ProxyBodyError,
  readLimitedJsonBody,
} from "@/lib/proxy/evidence-proxy";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function GET(): Promise<Response> {
  const status = getMidnightInfrastructureStatus();
  return Response.json(status, {
    status: 200,
    headers: NO_STORE_HEADERS,
  });
}

export async function POST(request: Request): Promise<Response> {
  let rawText: string;
  try {
    rawText = await readLimitedJsonBody(request, MAX_PROXY_BODY_BYTES);
  } catch (err) {
    if (err instanceof ProxyBodyError) {
      return Response.json(
        {
          outcome: "rejected",
          verified: false,
          code: err.errorCode,
          label: "Invalid Midnight verification request",
          message: err.message,
          simulated: false,
        },
        { status: err.status, headers: NO_STORE_HEADERS }
      );
    }
    return Response.json(
      {
        outcome: "rejected",
        verified: false,
        code: "INVALID_BODY",
        label: "Invalid Midnight verification request",
        message: "Malformed request body.",
        simulated: false,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return Response.json(
      {
        outcome: "rejected",
        verified: false,
        code: "INVALID_JSON",
        label: "Invalid Midnight verification request",
        message: "Malformed JSON request body.",
        simulated: false,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const result = await verifyMidnightBatteryProof({
    deviceId: parsed.deviceId,
    evidenceId: parsed.evidenceId,
    contractAddress: parsed.contractAddress,
    txId: parsed.txId,
    policyHash: parsed.policyHash,
    expectedCommitment: parsed.expectedCommitment,
    rawBody: parsed,
  });

  return Response.json(result.body, {
    status: result.httpStatus,
    headers: NO_STORE_HEADERS,
  });
}
