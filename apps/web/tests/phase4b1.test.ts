import assert from "node:assert/strict";
import { HttpEvidenceApiClient } from "@/lib/adapters/http-evidence-api";
import {
  isClaimEvidenceExportDto,
  isPublicPassportDto,
  isSignedInspectionEnvelopeDto,
  type LegacyCredentialDto,
  type LegacyVerificationStatus,
  mapPublicComplianceStatus,
  mapPublicIdentityStatus,
  mapPublicInspectionToEvidence,
  mapPublicPassportToFrontend,
  type PublicComplianceStatus,
  type PublicPassportDto,
  type PublicVerificationStatus,
  type SignedInspectionEnvelopeDto,
} from "@/lib/adapters/evidence-dto";
import {
  getChainAdapter,
  getEvidenceApiClient,
  isChainAdapterIntegrated,
} from "@/lib/adapters/index";
import { MockChainAdapter } from "@/lib/adapters/mock-chain-adapter";
import { MockEvidenceApiClient } from "@/lib/adapters/mock-evidence-api";
import {
  HttpModeBlockedChainBoundary,
  RealChainAdapterBoundary,
} from "@/lib/adapters/real-chain-adapter";
import {
  ConfigurationError,
  getAppConfig,
  NotIntegratedError,
  NotSupportedError,
  parseEvidenceUpstreamUrl,
} from "@/lib/config";
import { EvidenceApiError } from "@/lib/http-client";
import { clearDeprecatedHttpSessionCaches } from "@/lib/http-session-cache";
import {
  forwardEvidenceProxyRequest,
  validateProxyTarget,
} from "@/lib/proxy/evidence-proxy";

const PASSPORT_UUID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const ISSUER_UUID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const CREDENTIAL_UUID = "cccccccc-cccc-4ccc-8ccc-ccccccccccc3";
const HASH_64 =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const TOKEN_64 = "a".repeat(64);
const ADMIN_64 = "b".repeat(64);

function withEnv(
  vars: Record<string, string | undefined>,
  fn: () => Promise<void> | void
) {
  const prev: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    prev[k] = process.env[k];
    if (vars[k] === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = vars[k];
    }
  }
  const restore = () => {
    for (const k of Object.keys(vars)) {
      if (prev[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = prev[k];
      }
    }
  };
  try {
    const res = fn();
    if (res && typeof (res as Promise<void>).then === "function") {
      return (res as Promise<void>).finally(restore);
    }
    restore();
    return Promise.resolve();
  } catch (err) {
    restore();
    return Promise.reject(err);
  }
}

function makeJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function makeValidCredential(): LegacyCredentialDto {
  return {
    payload: {
      credentialId: CREDENTIAL_UUID,
      passportId: PASSPORT_UUID,
      issuerId: ISSUER_UUID,
      keyId: HASH_64,
      inspection: {
        authenticity: "PASS",
        condition: "GOOD",
        identity: "CONSISTENT",
        notes: "Simulated inspection findings.",
      },
      issuedAt: "2026-12-12T10:00:00.000Z",
      simulated: true,
    },
    evidenceHash: HASH_64,
    signature: "c2ltdWxhdGVkX3NpZ25hdHVyZQ==",
  };
}

function makeValidSignedEnvelope(): SignedInspectionEnvelopeDto {
  return {
    payload: {
      schemaVersion: 1,
      evidenceId: "insp-demo-01",
      passportId: PASSPORT_UUID,
      issuerId: ISSUER_UUID,
      keyId: HASH_64,
      observedAtMs: 1797076800000,
      findings: {
        identity: "CONFLICT",
        condition: "FAIR",
        checks: ["MODEL_MATCH", "POWER_ON"],
        limitations: ["NO_IMPORT_REVIEW", "NO_INTERNAL_EXAMINATION"],
      },
      simulated: true,
    },
    evidenceHash: HASH_64,
    signatureBase64: "CJUdUov1UB8TO8xU/ZPkk0D4fgmTIYXeGNHPunmqF38qCF8muD+i1nd3bvva4IOvn19q2VBuyjmZgf1v1ITlBA==",
  };
}

function makePublicPassportDto(): PublicPassportDto {
  return {
    passportId: PASSPORT_UUID,
    model: "Fictional NovaPhone X5",
    identityStatus: "CONFLICT",
    compliance: { status: "NOT_VERIFIED" },
    warnings: ["QR_LOOKUP_ONLY", "IDENTITY_CONFLICT"],
    inspections: [
      {
        evidenceId: "insp-demo-01",
        issuerLabel: "Fictional Colombo Inspection Lab",
        observedAtMs: 1797076800000,
        findings: {
          identity: "CONFLICT",
          condition: "FAIR",
          checks: ["MODEL_MATCH"],
          limitations: ["NO_IMPORT_REVIEW"],
        },
        verificationStatus: "VERIFIED",
      },
    ],
    simulated: true,
  };
}

export async function runPhase4B1Tests() {
  // === 1. Independent evidence & chain modes (strictly no implicit real -> http fallback) ===
  await withEnv(
    {
      NEXT_PUBLIC_EVIDENCE_MODE: undefined,
      NEXT_PUBLIC_ADAPTER_MODE: "real",
    },
    () => {
      const cfg = getAppConfig();
      assert.equal(cfg.evidenceMode, "mock");
      assert.equal(cfg.adapterMode, "real");
      assert.ok(getEvidenceApiClient() instanceof MockEvidenceApiClient);
      assert.ok(getChainAdapter() instanceof RealChainAdapterBoundary);
      console.log(
        "PASS 4B1-01: Omitted evidence mode defaults to mock even when chain mode is real"
      );
    }
  );

  await withEnv(
    {
      NEXT_PUBLIC_EVIDENCE_MODE: "mock",
      NEXT_PUBLIC_ADAPTER_MODE: "mock",
    },
    () => {
      const cfg = getAppConfig();
      assert.equal(cfg.isMockMode, true);
      assert.equal(isChainAdapterIntegrated(), true);
      assert.ok(getEvidenceApiClient() instanceof MockEvidenceApiClient);
      assert.ok(getChainAdapter() instanceof MockChainAdapter);
      console.log("PASS 4B1-02: mock evidence + mock chain preserves full mock");
    }
  );

  await withEnv(
    {
      NEXT_PUBLIC_EVIDENCE_MODE: "http",
      NEXT_PUBLIC_ADAPTER_MODE: "mock",
    },
    async () => {
      const cfg = getAppConfig();
      assert.equal(cfg.evidenceMode, "http");
      assert.equal(cfg.isMockMode, false);
      assert.equal(isChainAdapterIntegrated(), false);
      assert.ok(getEvidenceApiClient() instanceof HttpEvidenceApiClient);
      const chain = getChainAdapter();
      assert.ok(chain instanceof HttpModeBlockedChainBoundary);
      await assert.rejects(() => chain.listWarranties(), NotSupportedError);
      await assert.rejects(() => chain.listClaims(), NotSupportedError);
      await assert.rejects(
        () =>
          chain.fundWarranty({
            deviceId: PASSPORT_UUID,
            actorPkh: "a".repeat(56),
            buyerPkh: "a".repeat(56),
            sellerPkh: "b".repeat(56),
            inspectorPkh: "c".repeat(56),
            policyHash: HASH_64,
            evidenceCommitment: HASH_64,
            collateralLovelace: "25000000",
            expiryMs: Date.UTC(2027, 2, 31),
          }),
        NotSupportedError
      );
      await assert.rejects(
        () =>
          chain.openClaim({
            warrantyId: "w",
            evidenceId: "e",
            actorPkh: "a".repeat(56),
            resolutionDeadlineMs: Date.now() + 1000,
          }),
        NotSupportedError
      );
      await assert.rejects(
        () =>
          chain.decideClaim({
            claimId: "c",
            warrantyId: "w",
            actorPkh: "c".repeat(56),
            decision: "APPROVE",
          }),
        NotSupportedError
      );
      await assert.rejects(
        () =>
          chain.refundWarranty({
            warrantyId: "w",
            actorPkh: "b".repeat(56),
          }),
        NotSupportedError
      );
      console.log(
        "PASS 4B1-03: http evidence + mock chain blocks all blockchain mutations"
      );
    }
  );

  await withEnv(
    {
      NEXT_PUBLIC_EVIDENCE_MODE: "http",
      NEXT_PUBLIC_ADAPTER_MODE: "real",
    },
    async () => {
      assert.ok(getEvidenceApiClient() instanceof HttpEvidenceApiClient);
      assert.ok(getChainAdapter() instanceof RealChainAdapterBoundary);
      await assert.rejects(
        () => getChainAdapter().listWarranties(),
        NotIntegratedError
      );
      console.log(
        "PASS 4B1-04: http evidence + real chain preserves NotIntegratedError boundary"
      );
    }
  );

  await withEnv({ NEXT_PUBLIC_EVIDENCE_MODE: "invalid" }, () => {
    assert.throws(() => getAppConfig(), ConfigurationError);
    console.log("PASS 4B1-05: Invalid NEXT_PUBLIC_EVIDENCE_MODE rejected");
  });

  // Upstream URL validation (default port 3002)
  assert.equal(parseEvidenceUpstreamUrl(undefined), "http://127.0.0.1:3002");
  assert.equal(
    parseEvidenceUpstreamUrl("http://127.0.0.1:3002/"),
    "http://127.0.0.1:3002"
  );
  for (const badUpstream of [
    "https://example.com",
    "ftp://127.0.0.1:3002",
    "http://user:pass@127.0.0.1:3002",
    "http://127.0.0.1:3002?foo=bar",
    "http://127.0.0.1:3002#frag",
  ]) {
    assert.throws(
      () => parseEvidenceUpstreamUrl(badUpstream),
      ConfigurationError
    );
  }
  console.log("PASS 4B1-06: Upstream URL validation enforces local HTTP(S) & port 3002 default");

  // === 2. PublicPassport DTO, Compliance, and Structured Inspection Mapping ===
  const pubPassport = makePublicPassportDto();
  assert.equal(isPublicPassportDto(pubPassport), true);
  assert.equal(isPublicPassportDto({ ...pubPassport, simulated: false }), false);

  const complianceCases: Array<[PublicComplianceStatus, string]> = [
    ["NOT_VERIFIED", "not_verified"],
    ["DOCUMENTED", "documented"],
    ["NON_COMPLIANT", "non_compliant_flagged"],
  ];
  for (const [input, expected] of complianceCases) {
    assert.equal(mapPublicComplianceStatus(input), expected);
  }
  assert.equal(mapPublicIdentityStatus("UNASSESSED"), "unknown");
  assert.equal(mapPublicIdentityStatus("CONSISTENT"), "consistent");
  assert.equal(mapPublicIdentityStatus("CONFLICT"), "conflict");
  assert.equal(mapPublicIdentityStatus("INCONCLUSIVE"), "unknown");

  const mappedDevice = mapPublicPassportToFrontend(pubPassport);
  assert.equal(mappedDevice.model, "Fictional NovaPhone X5");
  assert.equal(mappedDevice.identityStatus, "conflict");
  assert.equal(mappedDevice.complianceStatus, "not_verified");

  const mappedInspection = mapPublicInspectionToEvidence(
    PASSPORT_UUID,
    pubPassport.inspections[0]
  );
  assert.equal(mappedInspection.issuedAt, 1797076800000);
  assert.ok(mappedInspection.findings.some((f) => f.status === "disputed"));
  assert.ok(mappedInspection.limitations && mappedInspection.limitations.length > 0);
  console.log("PASS 4B1-07: PublicPassport & structured finding mappers verified");

  // === 3. Dual Verification Formats & Pre-flight Validation ===
  const signedStatuses: Array<[PublicVerificationStatus, boolean]> = [
    ["VERIFIED", true],
    ["HASH_MISMATCH", false],
    ["INVALID_SIGNATURE", false],
    ["UNKNOWN_KEY", false],
    ["REVOKED_KEY", false],
  ];
  for (const [status, expectedVerified] of signedStatuses) {
    const client = new HttpEvidenceApiClient("/api/evidence", async () =>
      makeJsonResponse(200, { verificationStatus: status, simulated: true })
    );
    const res = await client.verifyPublicInspection(makeValidSignedEnvelope());
    assert.equal(res.verified, expectedVerified);
    assert.equal(res.verificationStatus, status);
  }

  const legacyStatuses: Array<[LegacyVerificationStatus, boolean]> = [
    ["VERIFIED", true],
    ["TAMPERED", false],
    ["REVOKED_ISSUER", false],
    ["UNKNOWN_ISSUER", false],
    ["DUPLICATE", false],
  ];
  for (const [status, expectedVerified] of legacyStatuses) {
    const client = new HttpEvidenceApiClient("/api/evidence", async () =>
      makeJsonResponse(200, {
        verificationStatus: status,
        simulated: true,
        verifiedAt: "2026-12-12T10:05:00.000Z",
      })
    );
    const res = await client.verifyCredential(makeValidCredential());
    assert.equal(res.verified, expectedVerified);
    assert.equal(res.verificationStatus, status);
  }

  // Malformed verify inputs fail locally BEFORE network call
  let networkCalls = 0;
  const strictClient = new HttpEvidenceApiClient("/api/evidence", async () => {
    networkCalls += 1;
    return makeJsonResponse(200, {});
  });
  await assert.rejects(
    () =>
      strictClient.verifyCredential({
        payload: {} as LegacyCredentialDto["payload"],
        evidenceHash: "",
        signature: "",
      }),
    (err) => err instanceof EvidenceApiError && err.kind === "invalid_request"
  );
  await assert.rejects(
    () =>
      strictClient.verifyPublicInspection({
        payload: {} as SignedInspectionEnvelopeDto["payload"],
        evidenceHash: "bad",
        signatureBase64: "",
      }),
    (err) => err instanceof EvidenceApiError && err.kind === "invalid_request"
  );
  assert.equal(networkCalls, 0);
  console.log("PASS 4B1-08: Dual verification statuses & pre-flight checks verified");

  // === 4. Member 2 v2 Structured & Legacy Error Mappings + Token Validation ===
  const structuredErrorMappings: Array<[number, string, RegExp]> = [
    [400, "INVALID_REQUEST", /rejected the request format/i],
    [401, "UNAUTHENTICATED", /Authentication required/i],
    [403, "FORBIDDEN", /not authorized/i],
    [404, "NOT_FOUND", /not found/i],
    [409, "DUPLICATE_DEVICE", /already exists for this identifier/i],
    [409, "DUPLICATE_EVIDENCE", /Identical inspection evidence/i],
    [409, "DUPLICATE_ISSUER_KEY", /already uses this public key/i],
    [400, "SIGNER_UNAVAILABLE", /Demo signer unavailable/i],
    [422, "UNVERIFIED_EVIDENCE", /signature or integrity verification/i],
  ];
  for (const [status, code, pattern] of structuredErrorMappings) {
    const errClient = new HttpEvidenceApiClient("/api/evidence", async () =>
      makeJsonResponse(status, {
        error: { code, message: "Backend simulated error." },
        simulated: true,
      })
    );
    await assert.rejects(
      () =>
        errClient.registerDevice({
          model: "Fictional NovaPhone X5",
          identifier: { type: "SERIAL", value: "TC-V2-ERR-01" },
          bearerToken: TOKEN_64,
        }),
      (err) =>
        err instanceof EvidenceApiError &&
        err.errorCode === code &&
        pattern.test(err.message)
    );
  }

  // Raw identifier must not appear in registerDevice duplicate error message
  const secretSerial = "RAW-SECRET-SERIAL-99";
  const dupClient = new HttpEvidenceApiClient("/api/evidence", async () =>
    makeJsonResponse(409, {
      error: { code: "DUPLICATE_DEVICE", message: "Device already registered." },
      simulated: true,
    })
  );
  await assert.rejects(
    () =>
      dupClient.registerDevice({
        model: "Fictional Atlas",
        identifier: { type: "SERIAL", value: secretSerial },
        bearerToken: TOKEN_64,
      }),
    (err) =>
      err instanceof EvidenceApiError &&
      !err.message.includes(secretSerial) &&
      !err.message.includes(TOKEN_64)
  );

  // Claim operations remain cleanly blocked until Phase 4B.2
  await assert.rejects(() => strictClient.listDevices(), NotSupportedError);
  await assert.rejects(
    () =>
      strictClient.submitClaimEvidence({
        warrantyId: "w",
        deviceId: PASSPORT_UUID,
        faultSummary: "fault",
        findings: [],
      }),
    NotSupportedError
  );
  await assert.rejects(
    () => strictClient.getPrivateClaimEvidence(CREDENTIAL_UUID),
    NotSupportedError
  );
  console.log("PASS 4B1-09: Structured v2 error mappings & token/identifier privacy verified");

  // === 5. Proxy v2 Allowlist, Bearer Enforcement, Blocks, Body Cap & Redirects ===
  assert.equal(validateProxyTarget("GET", ["health"]).allowed, true);
  assert.equal(validateProxyTarget("POST", ["v1", "devices"]).allowed, true);
  assert.equal(
    validateProxyTarget("GET", ["v1", "devices", PASSPORT_UUID]).allowed,
    true
  );
  assert.equal(validateProxyTarget("POST", ["v1", "inspectors"]).allowed, true);
  assert.equal(
    validateProxyTarget("GET", ["v1", "inspectors", ISSUER_UUID]).allowed,
    true
  );
  assert.equal(
    validateProxyTarget("POST", ["v1", "inspection-credentials"]).allowed,
    true
  );
  assert.equal(validateProxyTarget("POST", ["v1", "inspections"]).allowed, true);
  assert.equal(
    validateProxyTarget("GET", ["v1", "inspections", "insp-demo-01"]).allowed,
    true
  );
  assert.equal(
    validateProxyTarget("POST", ["v1", "evidence", "verify"]).allowed,
    true
  );

  // Blocked routes
  const revokeCheck = validateProxyTarget("POST", [
    "v1",
    "inspectors",
    ISSUER_UUID,
    "revoke",
  ]);
  assert.equal(revokeCheck.allowed, false);
  if (!revokeCheck.allowed) assert.equal(revokeCheck.status, 403);

  const claimsCheck = validateProxyTarget("POST", ["v1", "claims", "assignments"]);
  assert.equal(claimsCheck.allowed, false);
  if (!claimsCheck.allowed) assert.equal(claimsCheck.status, 403);

  assert.equal(
    validateProxyTarget("GET", ["v1", "devices", "not-a-uuid"]).allowed,
    false
  );
  assert.equal(
    validateProxyTarget("GET", ["v1", "inspections", "bad id!"]).allowed,
    false
  );
  assert.equal(
    validateProxyTarget("DELETE", ["v1", "devices", PASSPORT_UUID]).allowed,
    false
  );
  assert.equal(
    validateProxyTarget(
      "GET",
      ["v1", "devices", PASSPORT_UUID],
      "/api/evidence/v1/devices/%2e%2e"
    ).allowed,
    false
  );
  assert.equal(
    validateProxyTarget(
      "GET",
      ["health"],
      "/api/evidence/health",
      "?redirect=http://evil.com"
    ).allowed,
    false
  );

  // Authenticated proxy routes MUST reject missing/malformed Bearer token without injecting secrets
  const unauthEnrollRes = await forwardEvidenceProxyRequest({
    method: "POST",
    slugSegments: ["v1", "inspectors"],
    request: new Request("http://localhost:3000/api/evidence/v1/inspectors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Lab" }),
    }),
    upstreamEnv: "http://127.0.0.1:3002",
  });
  assert.equal(unauthEnrollRes.status, 401);

  // Valid admin token forwards Authorization header cleanly on POST /v1/inspectors
  let forwardedAuth = "";
  let upstreamCalled = false;
  const authEnrollRes = await forwardEvidenceProxyRequest({
    method: "POST",
    slugSegments: ["v1", "inspectors"],
    request: new Request("http://localhost:3000/api/evidence/v1/inspectors", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ADMIN_64}`,
        Cookie: "secret=should-not-forward",
      },
      body: JSON.stringify({ name: "Fictional Lab" }),
    }),
    upstreamEnv: "http://127.0.0.1:3002",
    fetchImpl: async (_url, init) => {
      upstreamCalled = true;
      const hdrs = (init?.headers ?? {}) as Record<string, string>;
      forwardedAuth = hdrs.Authorization ?? "";
      assert.equal(hdrs.Cookie, undefined);
      return makeJsonResponse(201, {
        id: ISSUER_UUID,
        name: "Fictional Lab",
        keyId: HASH_64,
        publicKey: "PEM",
        status: "ACTIVE",
        accessToken: TOKEN_64,
        simulated: true,
      });
    },
  });
  assert.equal(upstreamCalled, true);
  assert.equal(authEnrollRes.status, 201);
  assert.equal(forwardedAuth, `Bearer ${ADMIN_64}`);
  assert.equal(authEnrollRes.headers.get("cache-control"), "no-store");

  // Body limit enforced on streamed body WITHOUT Content-Length header
  const oversizedStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(64).fill(97));
      controller.close();
    },
  });
  const streamReq = new Request(
    "http://localhost:3000/api/evidence/v1/inspectors",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${ADMIN_64}` },
      body: oversizedStream,
      duplex: "half",
    } as RequestInit & { duplex: "half" }
  );
  const sizeLimitRes = await forwardEvidenceProxyRequest({
    method: "POST",
    slugSegments: ["v1", "inspectors"],
    request: streamReq,
    upstreamEnv: "http://127.0.0.1:3002",
    maxBodyBytes: 32,
  });
  assert.equal(sizeLimitRes.status, 413);

  // Redirect rejected
  const redirectRes = await forwardEvidenceProxyRequest({
    method: "GET",
    slugSegments: ["health"],
    request: new Request("http://localhost:3000/api/evidence/health", {
      method: "GET",
    }),
    upstreamEnv: "http://127.0.0.1:3002",
    fetchImpl: async () =>
      new Response(null, { status: 302, headers: { Location: "http://evil" } }),
  });
  assert.equal(redirectRes.status, 502);
  console.log(
    "PASS 4B1-10: v2 proxy allowlist, auth enforcement, blocks, body cap, and redirect rejection verified"
  );

  // === 6. SignedInspection, ClaimEvidenceExport DTOs & Deprecated Session Cache Cleanup ===
  assert.equal(isSignedInspectionEnvelopeDto(makeValidSignedEnvelope()), true);
  assert.equal(
    isClaimEvidenceExportDto({
      commitmentVersion: 1,
      claimId: "claim-demo-001",
      warrantyId: "warranty-demo-001",
      passportId: PASSPORT_UUID,
      evidenceId: "evidence-demo-004",
      commitmentHex: HASH_64,
      verifiedAtMs: 1797076801000,
      simulated: true,
    }),
    true
  );

  const memSession = makeMemoryStorage();
  memSession.setItem("truecircuit.http.credentials.v1", "legacy-data");
  memSession.setItem("truecircuit.http.inspector.v1", "legacy-inspector");
  clearDeprecatedHttpSessionCaches(memSession);
  assert.equal(memSession.getItem("truecircuit.http.credentials.v1"), null);
  assert.equal(memSession.getItem("truecircuit.http.inspector.v1"), null);
  console.log(
    "PASS 4B1-11: SignedInspection/ClaimEvidenceExport validators & deprecated cache cleanup verified"
  );
}
