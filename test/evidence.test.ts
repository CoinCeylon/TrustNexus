import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { EvidenceStore } from "../src/evidence.js";
import { buildApp } from "../src/server.js";

const inspection = { authenticity: "PASS" as const, condition: "GOOD" as const, notes: "SIMULATED demo inspection" };

test("valid evidence verifies and a changed payload is tampered", () => {
  const store = new EvidenceStore(); const passport = store.createPassport("359881234567890"); const issuer = store.createDemoIssuer("Demo Lab");
  const credential = store.issueCredential(passport.id, issuer.id, inspection);
  assert.equal(store.verify(credential), "VERIFIED");
  credential.payload.inspection.notes = "changed";
  assert.equal(store.verify(credential), "TAMPERED");
});

test("revoked issuers invalidate previous credentials", () => {
  const store = new EvidenceStore(); const passport = store.createPassport("device-b"); const issuer = store.createDemoIssuer("Demo Lab");
  const credential = store.issueCredential(passport.id, issuer.id, inspection); store.revokeIssuer(issuer.id);
  assert.equal(store.verify(credential), "REVOKED_ISSUER");
});

test("the same private device identifier cannot create two passports", () => {
  const store = new EvidenceStore(); store.createPassport("device-c");
  assert.throws(() => store.createPassport("device-c"), /DUPLICATE_DEVICE/);
});

test("the same issuer cannot submit identical inspection evidence twice", () => {
  const store = new EvidenceStore(); const passport = store.createPassport("device-d"); const issuer = store.createDemoIssuer("Demo Lab");
  store.issueCredential(passport.id, issuer.id, inspection);
  assert.throws(() => store.issueCredential(passport.id, issuer.id, inspection), /DUPLICATE_EVIDENCE/);
});

test("passport HTTP responses do not leak the submitted device identifier", async () => {
  const retailer = randomBytes(32).toString("hex");
  const app = buildApp(new EvidenceStore(), { retailer }); const secretIdentifier = "PRIVATE-IMEI-123";
  const response = await app.inject({ method: "POST", url: "/v1/device-passports", headers: { authorization: `Bearer ${retailer}` }, payload: { deviceIdentifier: secretIdentifier } });
  assert.equal(response.statusCode, 201); assert.equal(response.body.includes(secretIdentifier), false);
  await app.close();
});
