import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";
import { mkdtempSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { InspectionPayload, SignedInspection } from "../services/evidence/contracts.js";
import { EvidenceStore } from "../src/evidence.js";
import { buildApp } from "../src/server.js";

const bearer = (value: string) => ({ authorization: `Bearer ${value}` });

test("externally signed inspections verify, persist, and project onto the correct public passport", async t => {
  const admin = randomBytes(32).toString("hex");
  const retailer = randomBytes(32).toString("hex");
  const dir = mkdtempSync(join(tmpdir(), "trustnexus-signed-inspection-"));
  const path = join(dir, "test.sqlite");
  const matchingKey = randomBytes(32);
  let app = buildApp(new EvidenceStore(path, matchingKey), { admin, retailer });
  t.after(async () => {
    await app.close();
    unlinkSync(path);
    rmdirSync(dir);
  });
  const inspector = generateKeyPairSync("ed25519");
  const enroll = (publicKey?: string) => app.inject({
    method: "POST", url: "/v1/inspectors", headers: bearer(admin), payload: { name: "Fictional Lab", publicKey },
  });
  const approved = await enroll(inspector.publicKey.export({ type: "spki", format: "pem" }).toString());
  assert.equal(approved.statusCode, 201);
  const { id: issuerId, keyId, accessToken } = approved.json();
  const other = (await enroll()).json();
  const device = await app.inject({
    method: "POST", url: "/v1/devices", headers: bearer(retailer),
    payload: { model: "Fictional Atlas", identifier: { type: "SERIAL", value: "SYNTHETIC-INSPECT-01" } },
  });
  assert.equal(device.statusCode, 201);
  const { passportId } = device.json();
  const payload: InspectionPayload = {
    schemaVersion: 1, evidenceId: "inspection-demo-01", passportId, issuerId, keyId, observedAtMs: Date.now(),
    findings: { identity: "CONFLICT", condition: "FAIR", checks: ["IDENTIFIER_MATCH", "MODEL_MATCH"], limitations: ["NO_IMPORT_REVIEW"] },
    simulated: true,
  };
  function signReport(p: InspectionPayload): SignedInspection {
    // Construct the exact bytes independently of the service canonicalizer.
    const { evidenceId, findings, issuerId, keyId, observedAtMs, passportId, schemaVersion, simulated } = p;
    const { checks, condition, identity, limitations } = findings;
    const json = JSON.stringify({
      evidenceId, findings: { checks, condition, identity, limitations },
      issuerId, keyId, observedAtMs, passportId, schemaVersion, simulated,
    });
    const digest = createHash("sha256").update("trustnexus.inspection.v1\0" + json, "utf8").digest();
    return { payload: p, evidenceHash: digest.toString("hex"), signatureBase64: sign(null, digest, inspector.privateKey).toString("base64") };
  }
  const report = signReport(payload);
  const verify = (value: unknown) => app.inject({ method: "POST", url: "/v1/evidence/verify", payload: value as object });
  const submit = (value: SignedInspection, token = accessToken) => app.inject({
    method: "POST", url: "/v1/inspections", headers: bearer(token), payload: value,
  });
  const readReport = () => app.inject({ method: "GET", url: `/v1/inspections/${payload.evidenceId}` });
  const readPassport = () => app.inject({ method: "GET", url: `/v1/devices/${passportId}` });

  assert.equal((await verify(report)).json().verificationStatus, "VERIFIED");
  assert.equal((await readReport()).statusCode, 404);
  assert.deepEqual((await readPassport()).json().inspections, []);
  assert.equal((await submit(report, other.accessToken)).statusCode, 403);
  const changed = { ...report, payload: { ...payload, findings: { ...payload.findings, condition: "POOR" as const } } };
  assert.equal((await verify(changed)).json().verificationStatus, "HASH_MISMATCH");
  assert.equal((await submit(changed)).statusCode, 422);
  const wrongSignature = {
    ...report,
    signatureBase64: sign(null, Buffer.from(report.evidenceHash, "hex"), generateKeyPairSync("ed25519").privateKey).toString("base64"),
  };
  assert.equal((await verify(wrongSignature)).json().verificationStatus, "INVALID_SIGNATURE");
  assert.equal((await verify(signReport({ ...payload, keyId: "0".repeat(64) }))).json().verificationStatus, "UNKNOWN_KEY");
  assert.equal((await verify({ ...report, payload: { ...payload, privateNotes: "private" } })).statusCode, 400);
  assert.equal((await submit(signReport({ ...payload, passportId: randomUUID() }))).statusCode, 404);
  assert.equal((await submit(signReport({ ...payload, observedAtMs: Date.now() + 600_000 }))).statusCode, 400);

  const created = await submit(report);
  assert.equal(created.statusCode, 201);
  assert.deepEqual(created.json(), { evidenceId: payload.evidenceId, simulated: true });
  assert.equal((await submit(report)).statusCode, 409);
  assert.equal((await submit(signReport({
    ...payload, evidenceId: "inspection-demo-copy", findings: { ...payload.findings, checks: ["MODEL_MATCH", "IDENTIFIER_MATCH"] },
  }))).statusCode, 409);
  const exported = await readReport();
  assert.deepEqual(exported.json(), report);
  const publicPassport = (await readPassport()).json();
  assert.equal(publicPassport.identityStatus, "CONFLICT");
  assert.deepEqual(publicPassport.compliance, { status: "NOT_VERIFIED" });
  assert.deepEqual(publicPassport.inspections, [{
    evidenceId: payload.evidenceId, issuerLabel: "Fictional Lab", observedAtMs: payload.observedAtMs,
    findings: payload.findings, verificationStatus: "VERIFIED",
  }]);
  await app.close();
  app = buildApp(new EvidenceStore(path, matchingKey), { admin, retailer });
  assert.deepEqual((await readReport()).json(), report);
  assert.equal((await verify(report)).json().verificationStatus, "VERIFIED");
  assert.equal((await app.inject({
    method: "POST", url: `/v1/inspectors/${issuerId}/revoke`, headers: bearer(admin),
  })).statusCode, 200);
  assert.equal((await verify(report)).json().verificationStatus, "REVOKED_KEY");
  assert.equal((await submit(report)).statusCode, 401);
  assert.equal((await readPassport()).json().inspections[0].verificationStatus, "REVOKED_KEY");
});
