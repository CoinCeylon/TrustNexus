import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes, sign } from "node:crypto";
import test from "node:test";
import type { InspectionPayload } from "../../services/evidence/contracts.js";
import { inspectionDigest } from "../../services/evidence/inspection.js";
import { buildApp } from "../../src/server.js";

const token = () => randomBytes(32).toString("hex");
const bearer = (secret: string) => ({ authorization: `Bearer ${secret}` });

test("evidence writes require both an authorized inspector and a valid signature", async (t) => {
  const admin = token(), retailer = token();
  const app = buildApp(undefined, { admin, retailer });
  t.after(() => app.close());

  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const enrollment = await app.inject({
    method: "POST", url: "/v1/inspectors", headers: bearer(admin),
    payload: { name: "Synthetic lab", publicKey: publicKey.export({ type: "spki", format: "pem" }) },
  });
  assert.equal(enrollment.statusCode, 201);
  const { id: issuerId, keyId, accessToken } = enrollment.json();
  const device = await app.inject({
    method: "POST", url: "/v1/devices", headers: bearer(retailer),
    payload: { model: "Synthetic phone", identifier: { type: "SERIAL", value: "M4-DEMO-SERIAL" } },
  });
  assert.equal(device.statusCode, 201);
  const { passportId } = device.json();
  const payload: InspectionPayload = {
    schemaVersion: 1, evidenceId: "m4-signed-inspection", passportId, issuerId, keyId,
    observedAtMs: Date.now(), simulated: true,
    findings: { identity: "CONSISTENT", condition: "FAIR", checks: ["POWER_ON"], limitations: ["NO_IMPORT_REVIEW"] },
  };
  const digest = inspectionDigest(payload);
  const signed = {
    payload, evidenceHash: digest.toString("hex"),
    signatureBase64: sign(null, digest, privateKey).toString("base64"),
  };
  const edited: InspectionPayload = { ...payload, findings: { ...payload.findings, condition: "GOOD" } };
  const rehashed = { ...signed, payload: edited, evidenceHash: inspectionDigest(edited).toString("hex") };
  const verify = (report: typeof signed) => app.inject({
    method: "POST", url: "/v1/evidence/verify", payload: report,
  });
  const submit = (report: typeof signed, secret: string) => app.inject({
    method: "POST", url: "/v1/inspections", headers: bearer(secret), payload: report,
  });
  assert.equal((await verify(signed)).json().verificationStatus, "VERIFIED");
  assert.equal((await verify(rehashed)).json().verificationStatus, "INVALID_SIGNATURE");
  assert.equal((await submit(signed, retailer)).statusCode, 403);
  assert.equal((await submit(rehashed, accessToken)).statusCode, 422);
  const before = await app.inject({ method: "GET", url: `/v1/devices/${passportId}` });
  assert.equal(before.statusCode, 200);
  assert.deepEqual(before.json().inspections, []);
  assert.equal((await submit(signed, accessToken)).statusCode, 201);
});

test("public passport and issuer lookups keep registration details and inspector credentials private", async (t) => {
  const admin = token(), retailer = token();
  const app = buildApp(undefined, { admin, retailer });
  t.after(() => app.close());
  const serial = "M4-PRIVATE-SYNTHETIC-SERIAL";
  const notes = "M4-PRIVATE-SYNTHETIC-INSPECTION-NOTES";
  const enrollment = await app.inject({
    method: "POST", url: "/v1/inspectors", headers: bearer(admin), payload: { name: "Synthetic lab" },
  });
  assert.equal(enrollment.statusCode, 201);
  const { id: issuerId, accessToken } = enrollment.json();
  const device = await app.inject({
    method: "POST", url: "/v1/devices", headers: bearer(retailer),
    payload: { model: "Synthetic phone", identifier: { type: "SERIAL", value: serial } },
  });
  assert.equal(device.statusCode, 201);
  const { passportId } = device.json();
  const credential = await app.inject({
    method: "POST", url: "/v1/inspection-credentials", headers: bearer(accessToken),
    payload: { passportId, inspection: { authenticity: "PASS", condition: "GOOD", notes } },
  });
  assert.equal(credential.statusCode, 201);
  const passport = await app.inject({ method: "GET", url: `/v1/devices/${passportId}` });
  const issuer = await app.inject({ method: "GET", url: `/v1/inspectors/${issuerId}` });
  assert.equal(passport.statusCode, 200);
  assert.equal(issuer.statusCode, 200);
  assert.equal(passport.json().passportId, passportId);
  assert.equal(issuer.json().id, issuerId);
  for (const response of [device, passport, issuer]) {
    for (const value of [serial, notes, accessToken, admin, retailer]) {
      assert.ok(!response.body.includes(value), "Response included a private fixture value");
    }
    assert.doesNotMatch(response.body, /"(?:(?:device)?identifier|identifier_?digest|accessToken|privateKey|notes)"\s*:/i);
  }
});
