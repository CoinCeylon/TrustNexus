/**
 * Reusable Fetch-based HTTP client for TrueCircuit Evidence API calls.
 *
 * Security & Reliability Rules:
 * - No automatic retries (especially for POST mutations) to avoid duplicate writes.
 * - Uses AbortController with configurable timeout.
 * - Safe URL construction without accepting arbitrary external destinations.
 * - Accepts optional in-memory bearerToken without logging or reflecting it in errors.
 * - Parses both structured `{ error: { code, message } }` and legacy `{ error: "CODE" }`
 *   backend responses safely into friendly EvidenceApiError messages.
 */

export type FetchLike = typeof fetch;

export class EvidenceApiError extends Error {
  readonly statusCode: number | null;
  readonly errorCode: string | null;
  readonly kind:
    | "http_error"
    | "timeout"
    | "network_or_cors"
    | "invalid_json"
    | "invalid_response"
    | "invalid_request"
    | "invalid_url";

  constructor(
    message: string,
    options: {
      statusCode?: number | null;
      errorCode?: string | null;
      kind: EvidenceApiError["kind"];
    }
  ) {
    super(message);
    this.name = "EvidenceApiError";
    this.statusCode = options.statusCode ?? null;
    this.errorCode = options.errorCode ?? null;
    this.kind = options.kind;
  }
}

export interface HttpRequestOptions<T> {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  baseUrl: string;
  path: string;
  body?: unknown;
  bearerToken?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
  allow404AsNull?: boolean;
  validateResponse: (raw: unknown) => raw is T;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const SAFE_ERROR_CODE_REGEX = /^[A-Z0-9_]{2,48}$/;

function mapBackendErrorCodeToMessage(
  status: number,
  errorCode: string | null
): string | null {
  switch (errorCode) {
    case "DUPLICATE_DEVICE":
      return "A passport already exists for this identifier.";
    case "DUPLICATE_EVIDENCE":
      return "Identical inspection evidence already exists.";
    case "DUPLICATE_ISSUER_KEY":
      return "An approved inspector already uses this public key.";
    case "UNKNOWN_PASSPORT":
      return "Device passport not found.";
    case "UNKNOWN_ISSUER":
      return "Inspector not recognized.";
    case "REVOKED_ISSUER":
      return "Inspector access has been revoked.";
    case "SIGNER_UNAVAILABLE":
      return "Demo signer unavailable after backend restart. Enroll a new demo inspector or submit an externally signed report.";
    case "CLAIM_ALREADY_ASSIGNED":
      return "This claim already has an assigned inspector.";
    case "CLAIM_BINDING_MISMATCH":
      return "Claim evidence does not match the assigned claim, warranty, or passport.";
    case "UNVERIFIED_EVIDENCE":
      return "Submitted evidence failed signature or integrity verification.";
    case "UNAUTHENTICATED":
      return "Authentication required for this operation (HTTP 401).";
    case "FORBIDDEN":
      return "Your current demo role token is not authorized for this action (HTTP 403).";
    case "INVALID_REQUEST":
      return "The evidence service rejected the request format (HTTP 400).";
    case "NOT_FOUND":
      return "Requested record not found.";
    case "ENDPOINT_BLOCKED":
      return "This endpoint is blocked by the frontend proxy.";
    case "UPSTREAM_UNAVAILABLE":
      return "Evidence service is unavailable. Verify the backend on port 3002 is running.";
    case "UPSTREAM_TIMEOUT":
      return "Evidence service timed out. Try again.";
    case "PAYLOAD_TOO_LARGE":
      return "Request payload exceeds allowed size limits.";
    default:
      if (status === 404 && errorCode === "NOT_FOUND") {
        return "Requested record not found.";
      }
      return null;
  }
}

function mapHttpStatusToFriendlyMessage(
  status: number,
  errorCode: string | null
): string {
  const codeMsg = mapBackendErrorCodeToMessage(status, errorCode);
  if (codeMsg) return codeMsg;

  switch (status) {
    case 400:
      return "Invalid request sent to the evidence service (HTTP 400).";
    case 401:
      return "Authentication required by the evidence service (HTTP 401).";
    case 403:
      return "Operation not authorized for this role (HTTP 403).";
    case 404:
      return "Requested record not found (HTTP 404).";
    case 409:
      return "Conflict or duplicate record reported by the evidence service (HTTP 409).";
    case 413:
      return "Request payload is too large (HTTP 413).";
    case 422:
      return "Validation or evidence verification failure reported by the evidence service (HTTP 422).";
    case 429:
      return "Too many requests to the evidence service (HTTP 429). Wait and try again.";
    case 502:
      return "Evidence service proxy could not reach the backend (HTTP 502).";
    case 504:
      return "Evidence service proxy timed out waiting for the backend (HTTP 504).";
    default:
      if (status >= 500 && status <= 599) {
        return `Evidence service backend error (HTTP ${status}).`;
      }
      return `Evidence service request failed (HTTP ${status}).`;
  }
}

async function extractSafeErrorCode(response: Response): Promise<string | null> {
  try {
    const raw = (await response.json()) as unknown;
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      return null;
    }
    const errField = (raw as Record<string, unknown>).error;
    // Legacy flat format: { error: "CODE" }
    if (typeof errField === "string" && SAFE_ERROR_CODE_REGEX.test(errField)) {
      return errField;
    }
    // Revision 2 structured format: { error: { code: "CODE", message: "..." }, simulated: true }
    if (
      typeof errField === "object" &&
      errField !== null &&
      !Array.isArray(errField)
    ) {
      const code = (errField as Record<string, unknown>).code;
      if (typeof code === "string" && SAFE_ERROR_CODE_REGEX.test(code)) {
        return code;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function buildSafeApiUrl(baseUrl: string, path: string): string {
  try {
    const normalizedBase = baseUrl.trim().replace(/\/+$/, "");
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    if (
      cleanPath.includes("..") ||
      cleanPath.includes("\\") ||
      normalizedBase.includes("..") ||
      normalizedBase.includes("\\")
    ) {
      throw new Error("Path traversal blocked");
    }

    if (normalizedBase.startsWith("/") && !normalizedBase.startsWith("//")) {
      return `${normalizedBase}${cleanPath}`;
    }

    const baseParsed = new URL(normalizedBase);
    if (baseParsed.protocol !== "http:" && baseParsed.protocol !== "https:") {
      throw new Error("Unsupported protocol");
    }
    const fullUrl = new URL(`${normalizedBase}${cleanPath}`);
    if (fullUrl.origin !== baseParsed.origin) {
      throw new Error("Origin mismatch");
    }
    return fullUrl.toString();
  } catch {
    throw new EvidenceApiError(
      "Evidence API URL configuration is invalid.",
      { kind: "invalid_url" }
    );
  }
}

export async function httpRequest<T>(
  options: HttpRequestOptions<T>
): Promise<T | null> {
  const url = buildSafeApiUrl(options.baseUrl, options.path);
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new EvidenceApiError("Fetch API is unavailable in this runtime.", {
      kind: "network_or_cors",
    });
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      options.signal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  const token = options.bearerToken?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let serializedBody: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    serializedBody = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetchFn(url, {
      method: options.method,
      headers,
      body: serializedBody,
      redirect: "error",
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut || (err instanceof Error && err.name === "AbortError")) {
      throw new EvidenceApiError(
        "Evidence service request timed out. Check that the backend is running.",
        { kind: "timeout" }
      );
    }
    throw new EvidenceApiError(
      "Evidence service unavailable (network offline or connection refused).",
      { kind: "network_or_cors" }
    );
  } finally {
    clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener("abort", onExternalAbort);
    }
  }

  if (options.allow404AsNull && response.status === 404) {
    return null;
  }

  if (!response.ok) {
    const errorCode = await extractSafeErrorCode(response);
    throw new EvidenceApiError(
      mapHttpStatusToFriendlyMessage(response.status, errorCode),
      {
        statusCode: response.status,
        errorCode,
        kind: "http_error",
      }
    );
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    throw new EvidenceApiError(
      "Evidence service returned an invalid JSON response.",
      { statusCode: response.status, kind: "invalid_json" }
    );
  }

  if (!options.validateResponse(parsed)) {
    throw new EvidenceApiError(
      "Evidence service returned an unexpected response structure.",
      { statusCode: response.status, kind: "invalid_response" }
    );
  }

  return parsed;
}
