import assert from "node:assert/strict";
import { createHash, createPublicKey, generateKeyPairSync, randomBytes, sign, verify } from "node:crypto";
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { claimDigest } from "../services/evidence/claim.js";
import type { ClaimReportV1 } from "../services/evidence/contracts.js";
import { coveredFaultExport, coveredFaultPublicKey, coveredFaultSubmission } from "../services/evidence/fixtures.js";
import { EvidenceStore } from "../src/evidence.js";
import { buildApp } from "../src/server.js";

const secret = () => randomBytes(32).toString("hex");
const bearer = (value: string) => ({ authorization: `Bearer ${value}` });

test("the handoff fixture has a reproducible digest and an independently verifiable signature", () => {
  const key = createPublicKey(coveredFaultPublicKey);
  const keyId = createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex");
  assert.equal(keyId, coveredFaultSubmission.keyId);
  const digest = claimDigest(coveredFaultSubmission.report);
  assert.equal(digest.toString("hex"), coveredFaultExport.commitmentHex);
  assert.ok(verify(null, digest, key, Buffer.from(coveredFaultSubmission.signatureBase64, "base64")));
  const exportedFixture = readFileSync(new URL("../fixtures/claim-evidence.simulated.json", import.meta.url), "utf8");
  assert.deepEqual(JSON.parse(exportedFixture), coveredFaultExport);
});

test("only the assigned inspector can submit and only integration can read the minimal claim export", async t => {
  const admin = secret(), retailer = secret(), integration = secret();
  const dir = mkdtempSync(join(tmpdir(), "trustnexus-claim-evidence-"));
  const dbPath = join(dir, "claims.sqlite");
  const matchingKey = randomBytes(32);
  const roles = { admin, retailer, integration };
  let app = buildApp(new EvidenceStore(dbPath, matchingKey), roles);
  t.after(async () => {
    await app.close();
    unlinkSync(dbPath);
    rmdirSync(dir);
  });
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const enroll = (pem?: string) => app.inject({
    method: "POST", url: "/v1/inspectors", headers: bearer(admin),
    payload: { name: "Fictional Claims Lab", publicKey: pem },
  });
  const enrolled = await enroll(publicKey.export({ type: "spki", format: "pem" }).toString());
  assert.equal(enrolled.statusCode, 201);
  const { id: issuerId, keyId, accessToken } = enrolled.json();
  const other = (await enroll()).json();
  const device = await app.inject({
    method: "POST", url: "/v1/devices", headers: bearer(retailer),
    payload: { model: "Fictional Atlas", identifier: { type: "SERIAL", value: "DEMO-CLAIMS-001" } },
  });
  assert.equal(device.statusCode, 201);
  const { passportId } = device.json();
  const assignment = { issuerId, passportId, claimId: "claim-demo-http", warrantyId: "warranty-demo-http" };
  const assign = (token: string) => app.inject({
    method: "POST", url: "/v1/claims/assignments", headers: bearer(token), payload: assignment,
  });
  assert.equal((await assign(retailer)).statusCode, 403);
  assert.equal((await assign(admin)).statusCode, 201);
  assert.equal((await assign(admin)).statusCode, 409);

  const report: ClaimReportV1 = {
    passportId, claimId: assignment.claimId, warrantyId: assignment.warrantyId,
    evidenceId: "private-demo-fault", faultCode: "POWER_FAILURE", observedAtMs: Date.now(), saltHex: secret(),
  };
  function envelope(r: ClaimReportV1) {
    return { report: r, keyId, signatureBase64: sign(null, claimDigest(r), privateKey).toString("base64") };
  }
  const body = envelope(report);
  const submit = (payload = body, token = accessToken) => app.inject({
    method: "POST", url: "/v1/claims/evidence", headers: bearer(token), payload,
  });
  const read = (token?: string, claimId = report.claimId) => app.inject({
    method: "GET", url: `/v1/claims/${claimId}/evidence/${report.evidenceId}`, headers: token ? bearer(token) : {},
  });
  assert.equal((await submit(body, other.accessToken)).statusCode, 403);
  assert.equal((await submit(body, integration)).statusCode, 403);
  assert.equal((await submit(envelope({ ...report, claimId: "unknown-claim" }))).statusCode, 403);
  const mismatch = await submit(envelope({ ...report, warrantyId: "other-warranty" }));
  assert.equal(mismatch.statusCode, 409);
  assert.equal(mismatch.json().error.code, "CLAIM_BINDING_MISMATCH");
  assert.equal((await submit(envelope({ ...report, passportId: coveredFaultExport.passportId }))).statusCode, 409);
  assert.equal((await submit({ ...body, report: { ...report, faultCode: "DISPLAY_FAILURE" } })).statusCode, 422);
  assert.equal((await read(integration)).statusCode, 404);

  const saved = await submit();
  assert.equal(saved.statusCode, 201);
  assert.equal((await submit()).statusCode, 409);
  assert.equal((await submit(envelope({ ...report, evidenceId: "reused-salt" }))).statusCode, 409);
  assert.equal((await read()).statusCode, 401);
  assert.equal((await read(accessToken)).statusCode, 403);
  assert.equal((await read(integration, "unknown-claim")).statusCode, 404);
  await app.close();
  app = buildApp(new EvidenceStore(dbPath, matchingKey), roles);
  const exported = await read(integration);
  assert.equal(exported.statusCode, 200);
  assert.equal(exported.headers["cache-control"], "no-store");
  assert.deepEqual(exported.json(), {
    commitmentVersion: 1, claimId: report.claimId, warrantyId: report.warrantyId, passportId,
    evidenceId: report.evidenceId, commitmentHex: claimDigest(report).toString("hex"),
    verifiedAtMs: saved.json().verifiedAtMs, simulated: true,
  });
  const passport = await app.inject({ method: "GET", url: `/v1/devices/${passportId}` });
  assert.deepEqual(passport.json().inspections, []);
  assert.equal((await app.inject({ method: "GET", url: `/v1/inspections/${report.evidenceId}` })).statusCode, 404);
  for (const response of [mismatch, saved, exported, passport]) {
    assert.doesNotMatch(response.body, /faultCode|saltHex|signatureBase64|observedAtMs/);
    assert.ok(!response.body.includes(report.saltHex));
  }
  assert.equal((await app.inject({
    method: "POST", url: `/v1/inspectors/${issuerId}/revoke`, headers: bearer(admin),
  })).statusCode, 200);
  assert.equal((await read(integration)).statusCode, 422);
});
