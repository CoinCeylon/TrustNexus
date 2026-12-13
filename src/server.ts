import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { ApiError, CreateDeviceRequest } from "../services/evidence/contracts.js";
import { isClaimAssignment, isClaimSubmission } from "../services/evidence/claim.js";
import { isSignedInspection } from "../services/evidence/inspection.js";
import { EvidenceStore, type CredentialPayload } from "./evidence.js";

type StaticRole = "admin" | "retailer" | "buyer" | "integration";
type Actor = { role: StaticRole } | { role: "inspector"; issuerId: string };
type DemoTokens = Partial<Record<StaticRole, string>>;
const tokenFormat = /^[0-9a-f]{64}$/;
const claimErrors = {
  INVALID_REQUEST: [400, "Supply a valid claim assignment or evidence submission."],
  FORBIDDEN: [403, "This inspector is not assigned to the claim."],
  NOT_FOUND: [404, "Claim evidence or assignment target not found."],
  CLAIM_ALREADY_ASSIGNED: [409, "A claim assignment already exists."],
  CLAIM_BINDING_MISMATCH: [409, "Claim references do not match the assignment."],
  DUPLICATE_EVIDENCE: [409, "Claim evidence or its salt has already been used."],
  UNVERIFIED_EVIDENCE: [422, "Claim evidence failed verification."],
} as const;

function sendClaimError(reply: FastifyReply, error: unknown) {
  const code = (error as Error).message as keyof typeof claimErrors;
  if (!Object.hasOwn(claimErrors, code)) throw error;
  const [status, message] = claimErrors[code];
  return reply.code(status).send({ error: { code, message }, simulated: true } satisfies ApiError);
}

export function buildApp(store = new EvidenceStore(), tokens: DemoTokens = {}) {
  const configured = Object.entries(tokens).filter((entry): entry is [StaticRole, string] => entry[1] !== undefined);
  if (configured.some(([, token]) => !tokenFormat.test(token)) || new Set(configured.map(([, token]) => token)).size !== configured.length) {
    throw new Error("Demo role tokens must be distinct 32-byte lowercase hex strings.");
  }
  const app = Fastify({ logger: false });
  const actors = new WeakMap<FastifyRequest, Actor>();
  function requireRole(...roles: Actor["role"][]) {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      const token = /^Bearer ([0-9a-f]{64})$/i.exec(request.headers.authorization ?? "")?.[1];
      let actor: Actor | undefined;
      if (token && tokenFormat.test(token)) {
        const configuredRole = configured.find(([, expected]) =>
          timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(token, "hex")));
        if (configuredRole) {
          actor = { role: configuredRole[0] };
        } else {
          const issuerId = store.authenticateInspector(token);
          if (issuerId) actor = { role: "inspector", issuerId };
        }
      }
      if (!actor) {
        return reply.header("WWW-Authenticate", "Bearer").code(401)
          .send({ error: { code: "UNAUTHENTICATED", message: "A valid demo bearer token is required." }, simulated: true } satisfies ApiError);
      }
      if (!roles.includes(actor.role)) {
        return reply.code(403).send({ error: { code: "FORBIDDEN", message: "This role cannot perform the operation." }, simulated: true } satisfies ApiError);
      }
      actors.set(request, actor);
    };
  }
  const registerDevice = { preHandler: requireRole("retailer", "inspector") };
  app.addHook("onClose", async () => store.close());
  app.get("/health", async () => ({ status: "ok", environment: "SIMULATED" }));
  app.post<{ Body: CreateDeviceRequest }>("/v1/devices", registerDevice, async (request, reply) => {
    try {
      if (!request.body || typeof request.body !== "object") throw new Error("INVALID_REQUEST");
      const id = store.registerDevice(request.body);
      return reply.code(201).send(store.getPublicPassport(id));
    } catch (error) {
      const code = (error as Error).message;
      if (code !== "DUPLICATE_DEVICE" && code !== "INVALID_REQUEST") throw error;
      const message = code === "DUPLICATE_DEVICE" ? "Device already registered." : "Supply a valid model and identifier.";
      return reply.code(code === "DUPLICATE_DEVICE" ? 409 : 400).send({ error: { code, message }, simulated: true } satisfies ApiError);
    }
  });
  app.get<{ Params: { passportId: string } }>("/v1/devices/:passportId", async (request, reply) => {
    const passport = store.getPublicPassport(request.params.passportId);
    return passport ?? reply.code(404).send({ error: { code: "NOT_FOUND", message: "Passport not found." }, simulated: true } satisfies ApiError);
  });
  app.post<{ Body: { deviceIdentifier: string } }>("/v1/device-passports", registerDevice, async (request, reply) => {
    try {
      return reply.code(201).send(store.createPassport(request.body?.deviceIdentifier));
    } catch (error) {
      const code = (error as Error).message;
      if (code !== "DUPLICATE_DEVICE" && code !== "INVALID_REQUEST") throw error;
      return reply.code(code === "DUPLICATE_DEVICE" ? 409 : 400).send({ error: code });
    }
  });
  app.get<{ Params: { id: string } }>("/v1/device-passports/:id", async (request, reply) => { const p = store.getPassport(request.params.id); return p ? { ...p, simulated: true } : reply.code(404).send({ error: "NOT_FOUND" }); });
  const adminOnly = { preHandler: requireRole("admin") };
  app.post<{ Body: { name: string; publicKey?: string } }>("/v1/inspectors", adminOnly, async (request, reply) => {
    const { name, publicKey } = request.body ?? {};
    if (typeof name !== "string" || !name.trim() || name.length > 100 ||
      (publicKey !== undefined && (typeof publicKey !== "string" || publicKey.length > 512))) {
      return reply.code(400).send({ error: "INVALID_REQUEST" });
    }
    try {
      const { issuer, accessToken } = store.enrollInspector(name.trim(), publicKey);
      return reply.header("Cache-Control", "no-store").code(201).send({ ...issuer, accessToken, simulated: true });
    } catch (error) {
      const code = (error as Error).message;
      if (code === "INVALID_REQUEST") return reply.code(400).send({ error: code });
      if (code === "DUPLICATE_ISSUER_KEY") return reply.code(409).send({ error: code });
      throw error;
    }
  });
  app.get<{ Params: { id: string } }>("/v1/inspectors/:id", async (request, reply) => {
    const issuer = store.getPublicIssuer(request.params.id);
    return issuer ? { ...issuer, simulated: true } : reply.code(404).send({ error: "NOT_FOUND" });
  });
  app.post<{ Params: { id: string } }>("/v1/inspectors/:id/revoke", adminOnly, async (request, reply) => {
    const issuer = store.revokeIssuer(request.params.id);
    return issuer ? { ...issuer, simulated: true } : reply.code(404).send({ error: "NOT_FOUND" });
  });
  app.post<{ Body: { passportId: string; issuerId?: string; inspection: CredentialPayload["inspection"] } }>(
    "/v1/inspection-credentials",
    { preHandler: requireRole("inspector") },
    async (request, reply) => {
      const actor = actors.get(request);
      if (actor?.role !== "inspector") throw new Error("Inspector authorization missing.");
      const { passportId, issuerId, inspection } = request.body ?? {};
      if (issuerId !== undefined && issuerId !== actor.issuerId) {
        return reply.code(403).send({ error: { code: "FORBIDDEN", message: "Inspector identity does not match." }, simulated: true } satisfies ApiError);
      }
      if (typeof passportId !== "string" || !inspection ||
        !["PASS", "FAIL", "INCONCLUSIVE"].includes(inspection.authenticity) ||
        !["GOOD", "FAIR", "POOR"].includes(inspection.condition) ||
        typeof inspection.notes !== "string" || inspection.notes.length > 1000 ||
        (inspection.identity !== undefined && !["CONSISTENT", "CONFLICT", "INCONCLUSIVE"].includes(inspection.identity))) {
        return reply.code(400).send({ error: "INVALID_REQUEST" });
      }
      const { authenticity, condition, notes, identity } = inspection;
      try {
        return reply.code(201).send(store.issueCredential(passportId, actor.issuerId, {
          authenticity, condition, notes, ...(identity === undefined ? {} : { identity }),
        }));
      } catch (error) {
        const code = (error as Error).message;
        if (code === "DUPLICATE_EVIDENCE") return reply.code(409).send({ error: code });
        if (["UNKNOWN_PASSPORT", "UNKNOWN_ISSUER", "REVOKED_ISSUER", "SIGNER_UNAVAILABLE"].includes(code)) {
          return reply.code(400).send({ error: code });
        }
        throw error;
      }
    },
  );
  app.post("/v1/inspections", { preHandler: requireRole("inspector") }, async (request, reply) => {
    const actor = actors.get(request);
    if (actor?.role !== "inspector") throw new Error("Inspector authorization missing.");
    const report = request.body;
    if (!isSignedInspection(report) || report.payload.observedAtMs > Date.now() + 300_000) {
      return reply.code(400).send({ error: { code: "INVALID_REQUEST", message: "Supply a valid signed inspection envelope and observation time." }, simulated: true } satisfies ApiError);
    }
    if (actor.issuerId !== report.payload.issuerId) {
      return reply.code(403).send({ error: { code: "FORBIDDEN", message: "Inspector identity does not match." }, simulated: true } satisfies ApiError);
    }
    try {
      const evidenceId = store.submitInspection(report);
      return reply.code(201).send({ evidenceId, simulated: true });
    } catch (error) {
      const code = (error as Error).message;
      if (code === "UNVERIFIED_EVIDENCE") {
        return reply.code(422).send({ error: { code, message: "Inspection hash, signature or issuer trust check failed." }, simulated: true } satisfies ApiError);
      }
      if (code === "NOT_FOUND") {
        return reply.code(404).send({ error: { code, message: "Passport not found." }, simulated: true } satisfies ApiError);
      }
      if (code === "DUPLICATE_EVIDENCE") {
        return reply.code(409).send({ error: { code, message: "Inspection already recorded or evidence ID already in use." }, simulated: true } satisfies ApiError);
      }
      throw error;
    }
  });
  app.get<{ Params: { evidenceId: string } }>("/v1/inspections/:evidenceId", async (request, reply) =>
    store.getSignedInspection(request.params.evidenceId) ??
    reply.code(404).send({ error: { code: "NOT_FOUND", message: "Public inspection not found." }, simulated: true } satisfies ApiError));
  app.post("/v1/evidence/verify", async (request, reply) => {
    if (isSignedInspection(request.body)) {
      return { verificationStatus: store.verifyInspection(request.body), simulated: true };
    }
    // The original demo client submits an envelope wrapped in "credential".
    const body = request.body;
    const legacy = body && typeof body === "object" && "credential" in body && Object.keys(body).length === 1
      ? body.credential as Parameters<EvidenceStore["verify"]>[0] | undefined : undefined;
    if (typeof legacy?.payload?.issuerId === "string" && typeof legacy.evidenceHash === "string" &&
      typeof legacy.signature === "string") {
      return { verificationStatus: store.verify(legacy), simulated: true, verifiedAt: new Date().toISOString() };
    }
    return reply.code(400).send({ error: { code: "INVALID_REQUEST", message: "Supply a valid inspection envelope." }, simulated: true } satisfies ApiError);
  });
  app.post("/v1/claims/assignments", adminOnly, async (request, reply) => {
    if (!isClaimAssignment(request.body)) return sendClaimError(reply, new Error("INVALID_REQUEST"));
    try {
      store.assignClaim(request.body);
      return reply.header("Cache-Control", "no-store").code(201).send({ ...request.body, simulated: true });
    } catch (error) {
      return sendClaimError(reply, error);
    }
  });
  app.post("/v1/claims/evidence", { preHandler: requireRole("inspector") }, async (request, reply) => {
    const actor = actors.get(request);
    if (actor?.role !== "inspector") throw new Error("Inspector authorization missing.");
    reply.header("Cache-Control", "no-store");
    if (!isClaimSubmission(request.body) || request.body.report.observedAtMs > Date.now() + 300_000) {
      return sendClaimError(reply, new Error("INVALID_REQUEST"));
    }
    try {
      return reply.code(201).send(store.submitClaimEvidence(request.body, actor.issuerId));
    } catch (error) {
      return sendClaimError(reply, error);
    }
  });
  app.get<{ Params: { claimId: string; evidenceId: string } }>(
    "/v1/claims/:claimId/evidence/:evidenceId",
    { preHandler: requireRole("integration") },
    async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      try {
        return store.getClaimEvidence(request.params.claimId, request.params.evidenceId);
      } catch (error) {
        return sendClaimError(reply, error);
      }
    },
  );
  app.get<{ Params: { credentialId: string } }>("/v1/claim-evidence/:credentialId", async (request, reply) => { const c = store.getCredential(request.params.credentialId); if (!c) return reply.code(404).send({ error: "NOT_FOUND" }); return { credentialId: c.payload.credentialId, evidenceHash: c.evidenceHash, verificationStatus: store.verify(c), verifiedAt: new Date().toISOString(), simulated: true }; });
  return app;
}

if (process.argv[1]?.endsWith("server.ts")) {
  const key = process.env.DEVICE_IDENTIFIER_KEY_HEX;
  if (!key || !/^[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error("Set DEVICE_IDENTIFIER_KEY_HEX to a stable, randomly generated 32-byte hex key.");
  }
  const path = resolve(process.env.EVIDENCE_DB_PATH ?? "data/evidence.sqlite");
  mkdirSync(dirname(path), { recursive: true });
  const admin = process.env.EVIDENCE_ADMIN_TOKEN;
  const retailer = process.env.EVIDENCE_RETAILER_TOKEN;
  if (!admin || !retailer) throw new Error("Set EVIDENCE_ADMIN_TOKEN and EVIDENCE_RETAILER_TOKEN for local demo writes.");
  const app = buildApp(new EvidenceStore(path, Buffer.from(key, "hex")), {
    admin, retailer, buyer: process.env.EVIDENCE_BUYER_TOKEN, integration: process.env.EVIDENCE_INTEGRATION_TOKEN,
  });
  const port = Number(process.env.PORT ?? "3002");
  const host = process.env.HOST ?? "127.0.0.1";

  await app.listen({ port, host });

  console.log(`Evidence API ready on http://${host}:${port}`);
}
