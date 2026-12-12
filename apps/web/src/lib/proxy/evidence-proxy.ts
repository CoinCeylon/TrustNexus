/**
 * Restricted server-side proxy helpers for Member 2's updated Evidence API (Revision 2).
 *
 * Security invariants:
 * - Only explicitly permitted public and role-authenticated routes are allowed.
 * - Inspector revocation (POST /v1/inspectors/:id/revoke) and unauthenticated
 *   admin/integration routes are strictly blocked.
 * - NEVER injects server-side role secrets into browser requests.
 * - Forwards ONLY strictly validated `Authorization: Bearer <64-hex>` headers on
 *   authenticated routes; public routes forward no Authorization header.
 * - Never forwards arbitrary cookies or custom browser headers.
 * - Dynamic UUID and evidence ID parameters are strictly validated.
 * - Path traversal, encoded slashes/dots, and arbitrary query params are rejected.
 * - Upstream URL is restricted to http(s)://localhost or http(s)://127.0.0.1.
 * - Unexpected redirects are rejected (`redirect: "error"`).
 * - Request body size is enforced on streamed bytes even without Content-Length.
 * - Sensitive data (tokens, identifiers, credentials, notes) is never logged.
 */

import { ConfigurationError, parseEvidenceUpstreamUrl } from "@/lib/config";
import type { FetchLike } from "@/lib/http-client";

export const MAX_PROXY_BODY_BYTES = 32 * 1024;
export const PROXY_TIMEOUT_MS = 10_000;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVIDENCE_ID_REGEX = /^[A-Za-z0-9_-]{1,100}$/;
const BEARER_64HEX_REGEX = /^Bearer ([0-9a-f]{64})$/;

export type ProxyRouteValidation =
  | {
      allowed: true;
      method: "GET" | "POST";
      upstreamPath: string;
      requiresAuth: boolean;
    }
  | {
      allowed: false;
      status: 400 | 403 | 404 | 405;
      errorCode: string;
      message: string;
    };

export function validateProxyTarget(
  methodRaw: string,
  slugSegments: readonly string[],
  rawPathname?: string,
  rawSearch?: string
): ProxyRouteValidation {
  const method = methodRaw.toUpperCase();

  if (rawSearch && rawSearch.length > 0) {
    return {
      allowed: false,
      status: 400,
      errorCode: "INVALID_QUERY",
      message: "Unexpected query parameters are not allowed.",
    };
  }

  if (rawPathname) {
    const lowerPath = rawPathname.toLowerCase();
    if (
      lowerPath.includes("..") ||
      lowerPath.includes("\\") ||
      lowerPath.includes("%2e") ||
      lowerPath.includes("%2f") ||
      lowerPath.includes("%5c")
    ) {
      return {
        allowed: false,
        status: 400,
        errorCode: "INVALID_PATH",
        message: "Invalid path syntax.",
      };
    }
  }

  for (const seg of slugSegments) {
    if (
      !seg ||
      seg === "." ||
      seg === ".." ||
      seg.includes("/") ||
      seg.includes("\\")
    ) {
      return {
        allowed: false,
        status: 400,
        errorCode: "INVALID_PATH",
        message: "Invalid path segment.",
      };
    }
  }

  if (method !== "GET" && method !== "POST") {
    return {
      allowed: false,
      status: 405,
      errorCode: "METHOD_NOT_ALLOWED",
      message: "Unsupported HTTP method for Evidence API proxy.",
    };
  }

  // Explicitly block inspector revocation endpoint
  if (
    slugSegments.length === 4 &&
    slugSegments[0] === "v1" &&
    slugSegments[1] === "inspectors" &&
    slugSegments[3] === "revoke"
  ) {
    return {
      allowed: false,
      status: 403,
      errorCode: "ENDPOINT_BLOCKED",
      message: "Inspector revocation is not exposed through the frontend proxy.",
    };
  }

  // Explicitly block claim assignment / claim integration endpoints from browser proxy
  if (slugSegments[0] === "v1" && slugSegments[1] === "claims") {
    return {
      allowed: false,
      status: 403,
      errorCode: "ENDPOINT_BLOCKED",
      message:
        "Claim assignment and private claim integration endpoints are not exposed through the browser proxy.",
    };
  }

  // 1. GET /health
  if (slugSegments.length === 1 && slugSegments[0] === "health") {
    if (method !== "GET") {
      return {
        allowed: false,
        status: 405,
        errorCode: "METHOD_NOT_ALLOWED",
        message: "Method not allowed for /health.",
      };
    }
    return {
      allowed: true,
      method: "GET",
      upstreamPath: "/health",
      requiresAuth: false,
    };
  }

  if (slugSegments[0] !== "v1") {
    return {
      allowed: false,
      status: 404,
      errorCode: "ENDPOINT_NOT_ALLOWED",
      message: "Unsupported Evidence API route.",
    };
  }

  // 2. POST /v1/devices (requires retailer or inspector bearer token)
  if (slugSegments.length === 2 && slugSegments[1] === "devices") {
    if (method !== "POST") {
      return {
        allowed: false,
        status: 405,
        errorCode: "METHOD_NOT_ALLOWED",
        message: "Method not allowed for /v1/devices.",
      };
    }
    return {
      allowed: true,
      method: "POST",
      upstreamPath: "/v1/devices",
      requiresAuth: true,
    };
  }

  // 3. GET /v1/devices/:passportId (public)
  if (slugSegments.length === 3 && slugSegments[1] === "devices") {
    if (method !== "GET") {
      return {
        allowed: false,
        status: 405,
        errorCode: "METHOD_NOT_ALLOWED",
        message: "Method not allowed for /v1/devices/:passportId.",
      };
    }
    const id = slugSegments[2];
    if (!UUID_REGEX.test(id)) {
      return {
        allowed: false,
        status: 400,
        errorCode: "INVALID_UUID",
        message: "Passport ID must be a valid UUID.",
      };
    }
    return {
      allowed: true,
      method: "GET",
      upstreamPath: `/v1/devices/${id}`,
      requiresAuth: false,
    };
  }

  // 4. POST /v1/inspectors (requires explicit user-provided admin token)
  if (slugSegments.length === 2 && slugSegments[1] === "inspectors") {
    if (method !== "POST") {
      return {
        allowed: false,
        status: 405,
        errorCode: "METHOD_NOT_ALLOWED",
        message: "Method not allowed for /v1/inspectors.",
      };
    }
    return {
      allowed: true,
      method: "POST",
      upstreamPath: "/v1/inspectors",
      requiresAuth: true,
    };
  }

  // 5. GET /v1/inspectors/:id (public key/status only, never returns token)
  if (slugSegments.length === 3 && slugSegments[1] === "inspectors") {
    if (method !== "GET") {
      return {
        allowed: false,
        status: 405,
        errorCode: "METHOD_NOT_ALLOWED",
        message: "Method not allowed for /v1/inspectors/:id.",
      };
    }
    const id = slugSegments[2];
    if (!UUID_REGEX.test(id)) {
      return {
        allowed: false,
        status: 400,
        errorCode: "INVALID_UUID",
        message: "Inspector ID must be a valid UUID.",
      };
    }
    return {
      allowed: true,
      method: "GET",
      upstreamPath: `/v1/inspectors/${id}`,
      requiresAuth: false,
    };
  }

  // 6. POST /v1/inspection-credentials (requires active inspector bearer token)
  if (
    slugSegments.length === 2 &&
    slugSegments[1] === "inspection-credentials"
  ) {
    if (method !== "POST") {
      return {
        allowed: false,
        status: 405,
        errorCode: "METHOD_NOT_ALLOWED",
        message: "Method not allowed for /v1/inspection-credentials.",
      };
    }
    return {
      allowed: true,
      method: "POST",
      upstreamPath: "/v1/inspection-credentials",
      requiresAuth: true,
    };
  }

  // 7. POST /v1/inspections (requires active inspector bearer token)
  if (slugSegments.length === 2 && slugSegments[1] === "inspections") {
    if (method !== "POST") {
      return {
        allowed: false,
        status: 405,
        errorCode: "METHOD_NOT_ALLOWED",
        message: "Method not allowed for /v1/inspections.",
      };
    }
    return {
      allowed: true,
      method: "POST",
      upstreamPath: "/v1/inspections",
      requiresAuth: true,
    };
  }

  // 8. GET /v1/inspections/:evidenceId (public signed envelope)
  if (slugSegments.length === 3 && slugSegments[1] === "inspections") {
    if (method !== "GET") {
      return {
        allowed: false,
        status: 405,
        errorCode: "METHOD_NOT_ALLOWED",
        message: "Method not allowed for /v1/inspections/:evidenceId.",
      };
    }
    const evidenceId = slugSegments[2];
    if (!EVIDENCE_ID_REGEX.test(evidenceId)) {
      return {
        allowed: false,
        status: 400,
        errorCode: "INVALID_EVIDENCE_ID",
        message:
          "Evidence ID must contain 1–100 ASCII letters, digits, hyphens, or underscores.",
      };
    }
    return {
      allowed: true,
      method: "GET",
      upstreamPath: `/v1/inspections/${evidenceId}`,
      requiresAuth: false,
    };
  }

  // 9. POST /v1/evidence/verify (public verifier)
  if (
    slugSegments.length === 3 &&
    slugSegments[1] === "evidence" &&
    slugSegments[2] === "verify"
  ) {
    if (method !== "POST") {
      return {
        allowed: false,
        status: 405,
        errorCode: "METHOD_NOT_ALLOWED",
        message: "Method not allowed for /v1/evidence/verify.",
      };
    }
    return {
      allowed: true,
      method: "POST",
      upstreamPath: "/v1/evidence/verify",
      requiresAuth: false,
    };
  }

  return {
    allowed: false,
    status: 404,
    errorCode: "ENDPOINT_NOT_ALLOWED",
    message: "Unsupported Evidence API route.",
  };
}

export class ProxyBodyError extends Error {
  readonly status: 400 | 413;
  readonly errorCode: string;

  constructor(status: 400 | 413, errorCode: string, message: string) {
    super(message);
    this.status = status;
    this.errorCode = errorCode;
  }
}

/**
 * Reads and size-limits a JSON request body from a ReadableStream without
 * trusting or requiring a Content-Length header.
 */
export async function readLimitedJsonBody(
  request: Request,
  maxBytes = MAX_PROXY_BODY_BYTES
): Promise<string> {
  const declaredLen = request.headers.get("content-length");
  if (declaredLen !== null) {
    const parsedLen = Number(declaredLen);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      throw new ProxyBodyError(
        413,
        "PAYLOAD_TOO_LARGE",
        `Request body exceeds ${maxBytes} bytes.`
      );
    }
  }

  if (!request.body) {
    throw new ProxyBodyError(
      400,
      "EMPTY_BODY",
      "Expected a JSON request body."
    );
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new ProxyBodyError(
            413,
            "PAYLOAD_TOO_LARGE",
            `Request body exceeds ${maxBytes} bytes.`
          );
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    throw new ProxyBodyError(
      400,
      "EMPTY_BODY",
      "Expected a JSON request body."
    );
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const text = new TextDecoder("utf-8", { fatal: true }).decode(merged);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ProxyBodyError(400, "INVALID_JSON", "Malformed JSON request body.");
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new ProxyBodyError(
      400,
      "INVALID_JSON_OBJECT",
      "Request body must be a JSON object."
    );
  }

  return JSON.stringify(parsed);
}

export async function forwardEvidenceProxyRequest(options: {
  method: string;
  slugSegments: readonly string[];
  rawPathname?: string;
  rawSearch?: string;
  request: Request;
  upstreamEnv?: string;
  fetchImpl?: FetchLike;
  maxBodyBytes?: number;
  timeoutMs?: number;
}): Promise<Response> {
  const routeCheck = validateProxyTarget(
    options.method,
    options.slugSegments,
    options.rawPathname,
    options.rawSearch
  );
  if (!routeCheck.allowed) {
    return Response.json(
      { error: routeCheck.errorCode, message: routeCheck.message },
      { status: routeCheck.status, headers: { "Cache-Control": "no-store" } }
    );
  }

  let validatedBearer: string | undefined;
  if (routeCheck.requiresAuth) {
    const authHeader = options.request.headers.get("authorization")?.trim() ?? "";
    if (!BEARER_64HEX_REGEX.test(authHeader)) {
      return Response.json(
        {
          error: {
            code: "UNAUTHENTICATED",
            message: "Valid role bearer token required.",
          },
          simulated: true,
        },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }
    validatedBearer = authHeader;
  }

  let upstreamBase: string;
  try {
    upstreamBase = parseEvidenceUpstreamUrl(
      options.upstreamEnv ?? process.env.EVIDENCE_API_UPSTREAM
    );
  } catch (err) {
    const message =
      err instanceof ConfigurationError
        ? err.message
        : "Evidence upstream configuration is invalid.";
    return Response.json(
      { error: "UPSTREAM_CONFIG_ERROR", message },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  let serializedBody: string | undefined;
  if (routeCheck.method === "POST") {
    try {
      serializedBody = await readLimitedJsonBody(
        options.request,
        options.maxBodyBytes ?? MAX_PROXY_BODY_BYTES
      );
    } catch (err) {
      if (err instanceof ProxyBodyError) {
        return Response.json(
          { error: err.errorCode, message: err.message },
          { status: err.status, headers: { "Cache-Control": "no-store" } }
        );
      }
      return Response.json(
        { error: "INVALID_BODY", message: "Invalid request body." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  const targetUrl = `${upstreamBase}${routeCheck.upstreamPath}`;
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? PROXY_TIMEOUT_MS;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardHeaders: Record<string, string> = {
    Accept: "application/json",
  };
  if (routeCheck.method === "POST") {
    forwardHeaders["Content-Type"] = "application/json";
  }
  if (validatedBearer) {
    forwardHeaders.Authorization = validatedBearer;
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetchFn(targetUrl, {
      method: routeCheck.method,
      headers: forwardHeaders,
      body: serializedBody,
      redirect: "error",
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (timedOut || (err instanceof Error && err.name === "AbortError")) {
      return Response.json(
        {
          error: "UPSTREAM_TIMEOUT",
          message: "Evidence API upstream request timed out.",
        },
        { status: 504, headers: { "Cache-Control": "no-store" } }
      );
    }
    return Response.json(
      {
        error: "UPSTREAM_UNAVAILABLE",
        message: "Evidence API upstream service is unavailable.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  } finally {
    clearTimeout(timer);
  }

  if (upstreamResponse.status >= 300 && upstreamResponse.status < 400) {
    return Response.json(
      {
        error: "UNEXPECTED_REDIRECT",
        message: "Evidence API proxy rejected an unexpected upstream redirect.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  let upstreamJson: unknown;
  try {
    upstreamJson = await upstreamResponse.json();
  } catch {
    return Response.json(
      {
        error: "INVALID_UPSTREAM_JSON",
        message: "Evidence API upstream returned an invalid JSON response.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  return Response.json(upstreamJson, {
    status: upstreamResponse.status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
