import Fastify from "fastify";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { ApiError, CreateDeviceRequest } from "../services/evidence/contracts.js";
import { EvidenceStore, type CredentialPayload } from "./evidence.js";

export function buildApp(store = new EvidenceStore()) {
  const app = Fastify({ logger: false });
  app.addHook("onClose", async () => store.close());
  app.get("/health", async () => ({ status: "ok", environment: "SIMULATED" }));
  app.post<{ Body: CreateDeviceRequest }>("/v1/devices", async (request, reply) => {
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
  app.post<{ Body: { deviceIdentifier: string } }>("/v1/device-passports", async (request, reply) => {
    try {
      return reply.code(201).send(store.createPassport(request.body?.deviceIdentifier));
    } catch (error) {
      const code = (error as Error).message;
      if (code !== "DUPLICATE_DEVICE" && code !== "INVALID_REQUEST") throw error;
      return reply.code(code === "DUPLICATE_DEVICE" ? 409 : 400).send({ error: code });
    }
  });
  app.get<{ Params: { id: string } }>("/v1/device-passports/:id", async (request, reply) => { const p = store.getPassport(request.params.id); return p ? { ...p, simulated: true } : reply.code(404).send({ error: "NOT_FOUND" }); });
  app.post<{ Body: { name: string } }>("/v1/inspectors", async (request, reply) => reply.code(201).send({ ...store.createDemoIssuer(request.body.name), simulated: true }));
  app.post<{ Params: { id: string } }>("/v1/inspectors/:id/revoke", async (request, reply) => { const issuer = store.revokeIssuer(request.params.id); return issuer ? { ...issuer, simulated: true } : reply.code(404).send({ error: "NOT_FOUND" }); });
  app.post<{ Body: { passportId: string; issuerId: string; inspection: CredentialPayload["inspection"] } }>(
    "/v1/inspection-credentials",
    async (request, reply) => {
      const { passportId, issuerId, inspection } = request.body ?? {};
      if (typeof passportId !== "string" || typeof issuerId !== "string" || !inspection ||
        !["PASS", "FAIL", "INCONCLUSIVE"].includes(inspection.authenticity) ||
        !["GOOD", "FAIR", "POOR"].includes(inspection.condition) ||
        typeof inspection.notes !== "string" || inspection.notes.length > 1000 ||
        (inspection.identity !== undefined && !["CONSISTENT", "CONFLICT", "INCONCLUSIVE"].includes(inspection.identity))) {
        return reply.code(400).send({ error: "INVALID_REQUEST" });
      }
      const { authenticity, condition, notes, identity } = inspection;
      try {
        return reply.code(201).send(store.issueCredential(passportId, issuerId, {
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
  app.post<{ Body: { credential: Parameters<EvidenceStore["verify"]>[0] } }>("/v1/evidence/verify", async request => ({ verificationStatus: store.verify(request.body.credential), simulated: true, verifiedAt: new Date().toISOString() }));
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
  const app = buildApp(new EvidenceStore(path, Buffer.from(key, "hex")));
  await app.listen({ port: 3000, host: "127.0.0.1" });
}
