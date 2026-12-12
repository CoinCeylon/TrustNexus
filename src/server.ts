import Fastify from "fastify";
import { EvidenceStore, type ComplianceStatus } from "./evidence.js";

export function buildApp(store = new EvidenceStore()) {
  const app = Fastify({ logger: false });
  app.get("/health", async () => ({ status: "ok", environment: "SIMULATED" }));
  app.post<{ Body: { deviceIdentifier: string; complianceStatus?: ComplianceStatus } }>("/v1/device-passports", async (request, reply) => { try { const p = store.createPassport(request.body.deviceIdentifier, request.body.complianceStatus); return reply.code(201).send({ ...p, simulated: true }); } catch (e) { return reply.code(409).send({ error: (e as Error).message }); } });
  app.get<{ Params: { id: string } }>("/v1/device-passports/:id", async (request, reply) => { const p = store.getPassport(request.params.id); return p ? { ...p, simulated: true } : reply.code(404).send({ error: "NOT_FOUND" }); });
  app.post<{ Body: { name: string } }>("/v1/inspectors", async (request, reply) => reply.code(201).send({ ...store.createDemoIssuer(request.body.name), simulated: true }));
  app.post<{ Params: { id: string } }>("/v1/inspectors/:id/revoke", async (request, reply) => { const issuer = store.revokeIssuer(request.params.id); return issuer ? { ...issuer, simulated: true } : reply.code(404).send({ error: "NOT_FOUND" }); });
  app.post<{ Body: { passportId: string; issuerId: string; inspection: { authenticity: "PASS" | "FAIL" | "INCONCLUSIVE"; condition: "GOOD" | "FAIR" | "POOR"; notes: string } } }>("/v1/inspection-credentials", async (request, reply) => { try { return reply.code(201).send(store.issueCredential(request.body.passportId, request.body.issuerId, request.body.inspection)); } catch (e) { const m = (e as Error).message; return reply.code(m.startsWith("DUPLICATE") ? 409 : 400).send({ error: m }); } });
  app.post<{ Body: { credential: Parameters<EvidenceStore["verify"]>[0] } }>("/v1/evidence/verify", async request => ({ verificationStatus: store.verify(request.body.credential), simulated: true, verifiedAt: new Date().toISOString() }));
  app.get<{ Params: { credentialId: string } }>("/v1/claim-evidence/:credentialId", async (request, reply) => { const c = store.getCredential(request.params.credentialId); if (!c) return reply.code(404).send({ error: "NOT_FOUND" }); return { credentialId: c.payload.credentialId, evidenceHash: c.evidenceHash, verificationStatus: store.verify(c), verifiedAt: new Date().toISOString(), simulated: true }; });
  return app;
}

if (process.argv[1]?.endsWith("server.ts")) buildApp().listen({ port: 3000, host: "127.0.0.1" });
