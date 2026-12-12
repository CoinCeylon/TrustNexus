import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import test from "node:test";
import { EvidenceStore } from "../src/evidence.js";
import { buildApp } from "../src/server.js";

const token = () => randomBytes(32).toString("hex");
const bearer = (value: string) => ({ authorization: `Bearer ${value}` });

test("only approved actors can enroll, register and sign, and revocation changes public verification", async t => {
  const admin = token();
  const retailer = token();
  const buyer = token();
  const app = buildApp(new EvidenceStore(), { admin, retailer, buyer });
  t.after(() => app.close());
  const enroll = (value: string) => app.inject({
    method: "POST", url: "/v1/inspectors", headers: bearer(value), payload: { name: "Fictional Lab" },
  });
  const registration = { model: "Atlas", identifier: { type: "SERIAL", value: "DEMO-ROLE-01" } };
  assert.equal((await app.inject({ method: "POST", url: "/v1/devices", payload: registration })).statusCode, 401);
  assert.equal((await app.inject({
    method: "POST", url: "/v1/devices", headers: bearer(buyer), payload: registration,
  })).statusCode, 403);
  assert.equal((await app.inject({
    method: "POST", url: "/v1/device-passports", payload: { deviceIdentifier: "DEMO-ROLE-01" },
  })).statusCode, 401);
  assert.equal((await enroll(retailer)).statusCode, 403);
  const approved = await enroll(admin);
  assert.equal(approved.statusCode, 201);
  assert.equal(approved.headers["cache-control"], "no-store");
  const first = approved.json();
  const second = (await enroll(admin)).json();
  const device = await app.inject({ method: "POST", url: "/v1/devices", headers: bearer(retailer), payload: registration });
  assert.equal(device.statusCode, 201);
  const passportId = device.json().passportId;
  assert.equal((await app.inject({ method: "GET", url: `/v1/devices/${passportId}` })).statusCode, 200);

  const issue = (value: string, issuerId?: string) => app.inject({
    method: "POST", url: "/v1/inspection-credentials", headers: bearer(value),
    payload: { passportId, issuerId, inspection: { authenticity: "PASS", condition: "GOOD", notes: "Synthetic" } },
  });
  assert.equal((await issue(retailer, first.id)).statusCode, 403);
  assert.equal((await issue(first.accessToken, second.id)).statusCode, 403);
  const issued = await issue(first.accessToken);
  assert.equal(issued.statusCode, 201);
  assert.equal(issued.json().payload.issuerId, first.id);
  assert.equal(issued.json().payload.keyId, first.keyId);

  const revoke = (value: string) => app.inject({
    method: "POST", url: `/v1/inspectors/${first.id}/revoke`, headers: bearer(value),
  });
  assert.equal((await revoke(retailer)).statusCode, 403);
  assert.equal((await revoke(admin)).statusCode, 200);
  assert.equal((await issue(first.accessToken)).statusCode, 401);
  const publishedKey = await app.inject({ method: "GET", url: `/v1/inspectors/${first.id}` });
  assert.equal(publishedKey.json().status, "REVOKED");
  assert.equal(publishedKey.json().keyId, first.keyId);
  assert.ok(!publishedKey.body.includes(first.accessToken));
  const history = await app.inject({ method: "GET", url: `/v1/devices/${passportId}` });
  assert.equal(history.json().inspections[0].verificationStatus, "REVOKED_KEY");
});

test("admin enrollment accepts only distinct Ed25519 public keys", async t => {
  const admin = token();
  const app = buildApp(new EvidenceStore(), { admin });
  t.after(() => app.close());
  const pair = generateKeyPairSync("ed25519");
  const submit = (publicKey: string) => app.inject({
    method: "POST", url: "/v1/inspectors", headers: bearer(admin), payload: { name: "Fictional Lab", publicKey },
  });
  const pem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
  assert.equal((await submit(pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString())).statusCode, 400);
  const other = generateKeyPairSync("x25519").publicKey.export({ type: "spki", format: "pem" }).toString();
  assert.equal((await submit(other)).statusCode, 400);
  const approved = await submit(pem);
  assert.equal(approved.statusCode, 201);
  assert.match(approved.json().keyId, /^[0-9a-f]{64}$/);
  assert.equal((await submit(pem.replaceAll("\n", "\r\n"))).statusCode, 409);
});
