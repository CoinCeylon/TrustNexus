import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { mkdtempSync, rmdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EvidenceStore } from "../../src/evidence.js";
import { buildApp } from "../../src/server.js";
import { claimDigest } from "./claim.js";
import { coveredFaultReport } from "./fixtures.js";
import { inspectionDigest } from "./inspection.js";
import type { ApiError, ClaimEvidenceExport, InspectionPayload, PublicIssuer, PublicPassport } from "./contracts.js";

const key = () => randomBytes(32);
const roles = { admin: key().toString("hex"), retailer: key().toString("hex"), integration: key().toString("hex") };
const directory = mkdtempSync(join(tmpdir(), "trustnexus-demo-"));
const database = join(directory, "evidence.sqlite");
const matchingKey = key();
let app: ReturnType<typeof buildApp> | undefined;

function openApp() {
  app = buildApp(new EvidenceStore(database, matchingKey), roles);
}

async function request<T>(method: "GET" | "POST", url: string, status: number, token?: string, payload?: object) {
  assert.ok(app);
  const response = await app.inject({ method, url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  assert.equal(response.statusCode, status, `${method} ${url} returned ${response.statusCode}; expected ${status}`);
  return response.json<T>();
}

try {
  openApp();
  const keys = generateKeyPairSync("ed25519");
  const issuer = await request<PublicIssuer & { accessToken: string }>("POST", "/v1/inspectors", 201, roles.admin, {
    name: "Fictional Inspection Lab", publicKey: keys.publicKey.export({ type: "spki", format: "pem" }).toString(),
  });
  const device = { model: "Fictional Atlas", identifier: { type: "SERIAL", value: "UNIHACK-SYNTHETIC-01" } };
  const registered = await request<PublicPassport>("POST", "/v1/devices", 201, roles.retailer, device);
  const { passportId } = registered;
  const duplicate = await request<ApiError>("POST", "/v1/devices", 409, roles.retailer, {
    ...device, identifier: { ...device.identifier, value: "  unihack-synthetic-01 " },
  });
  assert.equal(duplicate.error.code, "DUPLICATE_DEVICE");
  console.log("1. Registered a simulated device. Normalized duplicate rejected.");

  const observedAtMs = Date.now();
  const payload: InspectionPayload = {
    schemaVersion: 1, evidenceId: "demo-public-inspection", passportId, issuerId: issuer.id,
    keyId: issuer.keyId, observedAtMs, simulated: true,
    findings: { identity: "CONFLICT", condition: "FAIR", checks: ["MODEL_MATCH"], limitations: ["NO_IMPORT_REVIEW"] },
  };
  const digest = inspectionDigest(payload);
  const envelope = { payload, evidenceHash: digest.toString("hex"), signatureBase64: sign(null, digest, keys.privateKey).toString("base64") };
  await request<ApiError>("POST", "/v1/inspections", 403, roles.retailer, envelope);
  await request("POST", "/v1/inspections", 201, issuer.accessToken, envelope);
  const tampered = { ...envelope, payload: { ...payload, findings: { ...payload.findings, condition: "POOR" } } };
  const verdict = await request<{ verificationStatus: string }>("POST", "/v1/evidence/verify", 200, undefined, tampered);
  assert.equal(verdict.verificationStatus, "HASH_MISMATCH");
  await request<ApiError>("POST", "/v1/inspections", 422, issuer.accessToken, tampered);
  await request<ApiError>("POST", "/v1/evidence/verify", 400, undefined, { payload: {} });
  console.log("2. Published an approved inspector’s report. Unauthorized, edited, and malformed submissions rejected.");

  const report = { ...coveredFaultReport, passportId, observedAtMs, saltHex: key().toString("hex") };
  const { claimId, warrantyId, evidenceId } = report;
  await request("POST", "/v1/claims/assignments", 201, roles.admin, { claimId, warrantyId, passportId, issuerId: issuer.id });
  const commitment = claimDigest(report);
  const submitted = await request<ClaimEvidenceExport>("POST", "/v1/claims/evidence", 201, issuer.accessToken, {
    report, keyId: issuer.keyId, signatureBase64: sign(null, commitment, keys.privateKey).toString("base64"),
  });
  assert.equal(submitted.commitmentHex, commitment.toString("hex"));
  assert.deepEqual(Object.keys(submitted).sort(), [
    "claimId", "commitmentHex", "commitmentVersion", "evidenceId", "passportId", "simulated", "verifiedAtMs", "warrantyId",
  ]);
  const exportPath = `/v1/claims/${claimId}/evidence/${evidenceId}`;
  await request<ApiError>("GET", exportPath, 401);
  await request<ApiError>("GET", exportPath, 403, roles.retailer);
  console.log("3. Stored private evidence and checked that only the integration role can retrieve the export.");

  assert.ok(app);
  await app.close();
  openApp();
  const passportPath = `/v1/devices/${passportId}`;
  const passport = await request<PublicPassport>("GET", passportPath, 200);
  assert.equal(passport.compliance.status, "NOT_VERIFIED");
  assert.ok(passport.warnings.includes("IDENTITY_CONFLICT"));
  assert.equal(passport.inspections.length, 1);
  assert.equal(passport.inspections[0].evidenceId, payload.evidenceId);
  assert.equal(passport.inspections[0].verificationStatus, "VERIFIED");
  const publicJson = JSON.stringify(passport);
  assert.ok(!publicJson.includes(device.identifier.value) && !publicJson.includes(report.saltHex));
  assert.doesNotMatch(publicJson, /identifierDigest|faultCode|signatureBase64/);
  assert.deepEqual(await request<ClaimEvidenceExport>("GET", exportPath, 200, roles.integration), submitted);
  console.log("4. Reopened SQLite. Conflict, unverified compliance, and the private commitment all survived.");

  await request("POST", `/v1/inspectors/${issuer.id}/revoke`, 200, roles.admin);
  const revoked = await request<PublicPassport>("GET", passportPath, 200);
  assert.equal(revoked.inspections[0].verificationStatus, "REVOKED_KEY");
  await request<ApiError>("GET", exportPath, 422, roles.integration);
  console.log("5. Revoked the issuer. Public history reflects revocation and claim export is blocked.");
} finally {
  try {
    await app?.close();
  } finally {
    for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(database + suffix, { force: true });
    rmdirSync(directory);
  }
}
console.log("Member 2 evidence demo passed.");
