/**
 * Real HTTP EvidenceApiClient implementation for Phase 4B.1 Revision 2 (Member 2 v2 API).
 *
 * Confirmed routes (via /api/evidence proxy in browser or local upstream on SSR):
 * - GET  /health
 * - POST /v1/devices                   (retailer or inspector bearer token)
 * - GET  /v1/devices/:passportId       (public)
 * - POST /v1/inspectors                (admin bearer token)
 * - GET  /v1/inspectors/:id            (public)
 * - POST /v1/inspection-credentials    (inspector bearer token)
 * - POST /v1/inspections               (inspector bearer token)
 * - GET  /v1/inspections/:evidenceId   (public)
 * - POST /v1/evidence/verify           (public; supports SignedInspection or { credential })
 *
 * Rules:
 * - Runtime-validates all API responses.
 * - Never sends malformed verification inputs.
 * - Never automatically retries POST mutations.
 * - Never logs, persists, or leaks role tokens or raw device identifiers.
 * - Never falls back to mock fixtures or mock localStorage.
 */

import {
  type BackendHealthDto,
  type EnrolledInspectorDto,
  isBackendHealthDto,
  isEnrolledInspectorDto,
  isLegacyCredentialDto,
  isLegacyCredentialVerifyResponseDto,
  isPublicIssuerDto,
  isPublicPassportDto,
  isSignedInspectionEnvelopeDto,
  isSignedInspectionVerifyResponseDto,
  isSubmitInspectionResponseDto,
  type LegacyCredentialDto,
  type LegacyInspectionInput,
  type LegacyVerificationStatus,
  mapLegacyVerifyToResult,
  mapPublicInspectionToEvidence,
  mapPublicPassportToFrontend,
  mapSignedVerifyToResult,
  type PublicIssuerDto,
  type PublicPassportDto,
  type PublicVerificationStatus,
  type SignedInspectionEnvelopeDto,
  type SubmitInspectionResponseDto,
} from "@/lib/adapters/evidence-dto";
import type {
  CreateDeviceInput,
  CreateInspectionInput,
  DeviceDetailsResult,
  EvidenceApiClient,
  PrivateClaimEvidence,
  SubmitClaimEvidenceInput,
  VerifyEvidenceInput,
  VerifyEvidenceResult,
} from "@/lib/adapters/types";
import { NotSupportedError } from "@/lib/config";
import {
  EvidenceApiError,
  type FetchLike,
  httpRequest,
} from "@/lib/http-client";
import type { DevicePassport, InspectionEvidence } from "@/types/shared.temp";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVIDENCE_ID_REGEX = /^[A-Za-z0-9_-]{1,100}$/;
const TOKEN_64HEX_REGEX = /^[0-9a-f]{64}$/;

export type ApiReachabilityState =
  | { status: "not_checked"; detail: string }
  | {
      status: "reachable";
      httpStatus: number;
      environment?: string;
      detail: string;
    }
  | { status: "unreachable"; detail: string };

/**
 * Checks Member 2 Evidence API health using GET /health.
 * Confirms { status: "ok", environment: "SIMULATED" }.
 */
export async function probeEvidenceApiReachability(
  baseUrl: string,
  fetchImpl?: FetchLike
): Promise<ApiReachabilityState> {
  try {
    const health = await httpRequest<BackendHealthDto>({
      method: "GET",
      baseUrl,
      path: "/health",
      timeoutMs: 5000,
      fetchImpl,
      validateResponse: isBackendHealthDto,
    });
    if (!health) {
      return {
        status: "unreachable",
        detail: "Evidence service returned an empty health response.",
      };
    }
    return {
      status: "reachable",
      httpStatus: 200,
      environment: health.environment,
      detail: `Healthy (${health.status.toUpperCase()} • ${health.environment}).`,
    };
  } catch (err) {
    return {
      status: "unreachable",
      detail:
        err instanceof Error
          ? err.message
          : "Evidence service unreachable (backend offline or proxy error).",
    };
  }
}

function assertValidRoleToken(
  token: string | undefined,
  roleLabel: string
): string {
  const trimmed = (token ?? "").trim();
  if (!TOKEN_64HEX_REGEX.test(trimmed)) {
    throw new EvidenceApiError(
      `Enter a valid 64-character lowercase hexadecimal ${roleLabel} token before continuing.`,
      { statusCode: 401, errorCode: "UNAUTHENTICATED", kind: "invalid_request" }
    );
  }
  return trimmed;
}

export class HttpEvidenceApiClient implements EvidenceApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl?: FetchLike;

  constructor(baseUrl: string, fetchImpl?: FetchLike) {
    this.baseUrl = baseUrl;
    this.fetchImpl = fetchImpl;
  }

  async checkHealth(): Promise<BackendHealthDto> {
    const result = await httpRequest<BackendHealthDto>({
      method: "GET",
      baseUrl: this.baseUrl,
      path: "/health",
      fetchImpl: this.fetchImpl,
      validateResponse: isBackendHealthDto,
    });
    if (!result) {
      throw new EvidenceApiError(
        "Evidence service returned an empty health response.",
        { kind: "invalid_response" }
      );
    }
    return result;
  }

  async listDevices(): Promise<DevicePassport[]> {
    throw new NotSupportedError(
      "Device directory listing is not supported by the Evidence API. Use passport UUID lookup instead."
    );
  }

  /**
   * Registers a device passport via POST /v1/devices (retailer or inspector bearer token).
   * Returns PublicPassport; compliance begins at NOT_VERIFIED.
   */
  async registerDevice(input: {
    model: string;
    identifier: { type: "SERIAL" | "IMEI"; value: string };
    bearerToken: string;
  }): Promise<PublicPassportDto> {
    const model = input.model.trim();
    const rawValue = input.identifier.value.trim();
    const type = input.identifier.type;
    const token = assertValidRoleToken(
      input.bearerToken,
      "retailer or inspector"
    );

    if (!model || model.length < 2 || model.length > 100) {
      throw new EvidenceApiError(
        "Device model must be between 2 and 100 characters.",
        { kind: "invalid_request" }
      );
    }

    if (type === "IMEI") {
      const normalizedImei = rawValue.replace(/[\s-]/g, "");
      if (!/^\d{15}$/.test(normalizedImei)) {
        throw new EvidenceApiError(
          "IMEI identifier must contain exactly 15 digits.",
          { kind: "invalid_request" }
        );
      }
    } else {
      const normalizedSerial = rawValue.toUpperCase();
      if (!/^[A-Za-z0-9_-]{3,80}$/.test(rawValue)) {
        throw new EvidenceApiError(
          "Synthetic serial must contain 3–80 ASCII letters, digits, hyphens, or underscores.",
          { kind: "invalid_request" }
        );
      }
      if (model.toUpperCase() === normalizedSerial) {
        throw new EvidenceApiError(
          "Device model and synthetic serial identifier must not be identical.",
          { kind: "invalid_request" }
        );
      }
    }

    const result = await httpRequest<PublicPassportDto>({
      method: "POST",
      baseUrl: this.baseUrl,
      path: "/v1/devices",
      bearerToken: token,
      body: {
        model,
        identifier: {
          type,
          value: rawValue,
        },
      },
      fetchImpl: this.fetchImpl,
      validateResponse: isPublicPassportDto,
    });
    if (!result) {
      throw new EvidenceApiError(
        "Evidence service returned an empty response when registering device.",
        { kind: "invalid_response" }
      );
    }
    return result;
  }

  async createDevice(input: CreateDeviceInput): Promise<DevicePassport> {
    const identifier = (input.deviceIdentifier ?? "").trim();
    const token = assertValidRoleToken(
      input.bearerToken,
      "retailer or inspector"
    );
    const created = await this.registerDevice({
      model: input.model,
      identifier: {
        type: input.identifierType ?? "SERIAL",
        value: identifier,
      },
      bearerToken: token,
    });
    return mapPublicPassportToFrontend(created);
  }

  /**
   * Retrieves a PublicPassport by UUID via GET /v1/devices/:passportId.
   */
  async getPublicPassport(
    deviceId: string,
    signal?: AbortSignal
  ): Promise<PublicPassportDto | null> {
    const trimmed = deviceId.trim();
    if (!trimmed || !UUID_REGEX.test(trimmed)) {
      return null;
    }

    return httpRequest<PublicPassportDto>({
      method: "GET",
      baseUrl: this.baseUrl,
      path: `/v1/devices/${encodeURIComponent(trimmed)}`,
      allow404AsNull: true,
      signal,
      fetchImpl: this.fetchImpl,
      validateResponse: isPublicPassportDto,
    });
  }

  async getDevice(deviceId: string): Promise<DeviceDetailsResult | null> {
    const publicPassport = await this.getPublicPassport(deviceId);
    if (!publicPassport) {
      return null;
    }

    return {
      passport: mapPublicPassportToFrontend(publicPassport),
      evidences: publicPassport.inspections.map((entry) =>
        mapPublicInspectionToEvidence(publicPassport.passportId, entry)
      ),
      warranties: [],
      publicPassport,
      warrantiesSupported: false,
    };
  }

  /**
   * Public inspector lookup via GET /v1/inspectors/:id (no accessToken returned).
   */
  async getPublicIssuer(
    issuerId: string,
    signal?: AbortSignal
  ): Promise<PublicIssuerDto | null> {
    const trimmed = issuerId.trim();
    if (!UUID_REGEX.test(trimmed)) {
      throw new EvidenceApiError("Inspector ID must be a valid UUID.", {
        kind: "invalid_request",
      });
    }

    return httpRequest<PublicIssuerDto>({
      method: "GET",
      baseUrl: this.baseUrl,
      path: `/v1/inspectors/${encodeURIComponent(trimmed)}`,
      allow404AsNull: true,
      signal,
      fetchImpl: this.fetchImpl,
      validateResponse: isPublicIssuerDto,
    });
  }

  /**
   * Enrolls a simulated inspector via POST /v1/inspectors using an explicit user-supplied admin token.
   */
  async enrollInspector(input: {
    name: string;
    publicKey?: string;
    adminToken: string;
  }): Promise<EnrolledInspectorDto> {
    const trimmedName = input.name.trim();
    const token = assertValidRoleToken(input.adminToken, "admin");
    if (!trimmedName || trimmedName.length < 2 || trimmedName.length > 80) {
      throw new EvidenceApiError(
        "Inspector name must be between 2 and 80 characters.",
        { kind: "invalid_request" }
      );
    }

    const body: { name: string; publicKey?: string } = { name: trimmedName };
    if (input.publicKey?.trim()) {
      body.publicKey = input.publicKey.trim();
    }

    const result = await httpRequest<EnrolledInspectorDto>({
      method: "POST",
      baseUrl: this.baseUrl,
      path: "/v1/inspectors",
      bearerToken: token,
      body,
      fetchImpl: this.fetchImpl,
      validateResponse: isEnrolledInspectorDto,
    });
    if (!result) {
      throw new EvidenceApiError(
        "Evidence service returned an empty inspector enrollment response.",
        { kind: "invalid_response" }
      );
    }
    return result;
  }

  /**
   * Demo signer inspection issuance via POST /v1/inspection-credentials (inspector bearer token).
   */
  async issueInspectionCredential(input: {
    passportId: string;
    issuerId?: string;
    inspectorToken: string;
    inspection: LegacyInspectionInput;
  }): Promise<LegacyCredentialDto> {
    const passportId = input.passportId.trim();
    const notes = input.inspection.notes.trim();
    const token = assertValidRoleToken(input.inspectorToken, "inspector");

    if (!UUID_REGEX.test(passportId)) {
      throw new EvidenceApiError(
        "Passport ID must be a valid UUID before submitting inspection evidence.",
        { kind: "invalid_request" }
      );
    }
    if (input.issuerId && !UUID_REGEX.test(input.issuerId.trim())) {
      throw new EvidenceApiError(
        "Inspector ID must be a valid UUID if supplied.",
        { kind: "invalid_request" }
      );
    }
    if (!notes) {
      throw new EvidenceApiError("Inspection notes are required.", {
        kind: "invalid_request",
      });
    }

    const inspectionBody: LegacyInspectionInput = {
      authenticity: input.inspection.authenticity,
      condition: input.inspection.condition,
      notes,
    };
    if (input.inspection.identity) {
      inspectionBody.identity = input.inspection.identity;
    }

    const body: {
      passportId: string;
      issuerId?: string;
      inspection: LegacyInspectionInput;
    } = {
      passportId,
      inspection: inspectionBody,
    };
    if (input.issuerId?.trim()) {
      body.issuerId = input.issuerId.trim();
    }

    const result = await httpRequest<LegacyCredentialDto>({
      method: "POST",
      baseUrl: this.baseUrl,
      path: "/v1/inspection-credentials",
      bearerToken: token,
      body,
      fetchImpl: this.fetchImpl,
      validateResponse: isLegacyCredentialDto,
    });
    if (!result) {
      throw new EvidenceApiError(
        "Evidence service returned an empty inspection credential response.",
        { kind: "invalid_response" }
      );
    }
    return result;
  }

  /**
   * Submits an externally signed inspection envelope via POST /v1/inspections (inspector bearer token).
   */
  async submitSignedInspection(input: {
    inspection: SignedInspectionEnvelopeDto;
    inspectorToken: string;
  }): Promise<SubmitInspectionResponseDto> {
    const token = assertValidRoleToken(input.inspectorToken, "inspector");
    if (!isSignedInspectionEnvelopeDto(input.inspection)) {
      throw new EvidenceApiError(
        "Signed inspection envelope is invalid or incomplete; submission was not sent.",
        { kind: "invalid_request" }
      );
    }

    const result = await httpRequest<SubmitInspectionResponseDto>({
      method: "POST",
      baseUrl: this.baseUrl,
      path: "/v1/inspections",
      bearerToken: token,
      body: input.inspection,
      fetchImpl: this.fetchImpl,
      validateResponse: isSubmitInspectionResponseDto,
    });
    if (!result) {
      throw new EvidenceApiError(
        "Evidence service returned an empty submission response.",
        { kind: "invalid_response" }
      );
    }
    return result;
  }

  /**
   * Public retrieval of an externally signed inspection envelope via GET /v1/inspections/:evidenceId.
   */
  async getSignedInspection(
    evidenceId: string,
    signal?: AbortSignal
  ): Promise<SignedInspectionEnvelopeDto | null> {
    const trimmed = evidenceId.trim();
    if (!EVIDENCE_ID_REGEX.test(trimmed)) {
      throw new EvidenceApiError(
        "Evidence ID must contain 1–100 ASCII letters, digits, hyphens, or underscores.",
        { kind: "invalid_request" }
      );
    }

    return httpRequest<SignedInspectionEnvelopeDto>({
      method: "GET",
      baseUrl: this.baseUrl,
      path: `/v1/inspections/${encodeURIComponent(trimmed)}`,
      allow404AsNull: true,
      signal,
      fetchImpl: this.fetchImpl,
      validateResponse: isSignedInspectionEnvelopeDto,
    });
  }

  /**
   * Verifies a public SignedInspection envelope via POST /v1/evidence/verify.
   */
  async verifyPublicInspection(
    inspection: SignedInspectionEnvelopeDto,
    signal?: AbortSignal
  ): Promise<
    VerifyEvidenceResult & {
      verificationStatus: PublicVerificationStatus;
    }
  > {
    if (!isSignedInspectionEnvelopeDto(inspection)) {
      throw new EvidenceApiError(
        "Signed inspection envelope is incomplete or malformed; verification request was not sent.",
        { kind: "invalid_request" }
      );
    }

    const result = await httpRequest({
      method: "POST",
      baseUrl: this.baseUrl,
      path: "/v1/evidence/verify",
      body: inspection,
      signal,
      fetchImpl: this.fetchImpl,
      validateResponse: isSignedInspectionVerifyResponseDto,
    });
    if (!result) {
      throw new EvidenceApiError("Evidence verification unavailable.", {
        kind: "invalid_response",
      });
    }
    return mapSignedVerifyToResult(inspection.payload.evidenceId, result);
  }

  /**
   * Verifies a wrapped demo signer credential `{ credential }` via POST /v1/evidence/verify.
   */
  async verifyCredential(
    credential: LegacyCredentialDto,
    signal?: AbortSignal
  ): Promise<
    VerifyEvidenceResult & {
      verificationStatus: LegacyVerificationStatus;
      verifiedAt: string;
    }
  > {
    if (!isLegacyCredentialDto(credential)) {
      throw new EvidenceApiError(
        "Credential payload is incomplete or malformed; verification request was not sent.",
        { kind: "invalid_request" }
      );
    }

    const result = await httpRequest({
      method: "POST",
      baseUrl: this.baseUrl,
      path: "/v1/evidence/verify",
      body: { credential },
      signal,
      fetchImpl: this.fetchImpl,
      validateResponse: isLegacyCredentialVerifyResponseDto,
    });
    if (!result) {
      throw new EvidenceApiError("Evidence verification unavailable.", {
        kind: "invalid_response",
      });
    }
    return mapLegacyVerifyToResult(credential.payload.credentialId, result);
  }

  async verifyEvidence(
    input: VerifyEvidenceInput
  ): Promise<VerifyEvidenceResult> {
    if (input.signedInspection) {
      return this.verifyPublicInspection(input.signedInspection);
    }
    if (input.credential) {
      return this.verifyCredential(input.credential);
    }
    throw new EvidenceApiError(
      "Signed inspection envelope or complete signed credential is required for backend verification.",
      { kind: "invalid_request" }
    );
  }

  async createInspection(
    _input: CreateInspectionInput
  ): Promise<InspectionEvidence> {
    void _input;
    throw new NotSupportedError(
      "Use issueInspectionCredential() or submitSignedInspection() for Member 2's v2 Evidence API."
    );
  }

  async submitClaimEvidence(
    _input: SubmitClaimEvidenceInput
  ): Promise<InspectionEvidence> {
    void _input;
    throw new NotSupportedError(
      "Private claim evidence submission awaits Phase 4B.2 Cardano integration and claim assignment."
    );
  }

  async getPrivateClaimEvidence(
    _evidenceId: string
  ): Promise<PrivateClaimEvidence | null> {
    void _evidenceId;
    throw new NotSupportedError(
      "Claim commitment export retrieval is restricted to the integration role in Phase 4B.2."
    );
  }
}
