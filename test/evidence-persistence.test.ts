import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { EvidenceStore } from "../src/evidence.js";
import { buildApp } from "../src/server.js";

test("SQLite preserves passport, private matching and conflicting signed history across restart", async () => {
  const dir = mkdtempSync(join(tmpdir(), "trustnexus-evidence-"));
  const path = join(dir, "test.sqlite");
  const key = randomBytes(32);
  const raw = "  Demo-Unit-4242 ";
  const note = "Private synthetic diagnostic note";
  const admin = randomBytes(32).toString("hex");
  const retailer = randomBytes(32).toString("hex");
  let app = buildApp(new EvidenceStore(path, key), { admin, retailer });
  try {
    const register = (value: string) => app.inject({
      method: "POST", url: "/v1/devices",
      headers: { authorization: `Bearer ${retailer}` },
      payload: { model: "Fictional Atlas", identifier: { type: "SERIAL", value } },
    });
    const created = await register(raw);
    assert.equal(created.statusCode, 201);
    const { passportId } = created.json();
    const issuer = await app.inject({
      method: "POST", url: "/v1/inspectors",
      headers: { authorization: `Bearer ${admin}` }, payload: { name: "Demo Lab" },
    });
    assert.equal(issuer.statusCode, 201);
    const issuerId = issuer.json().id;
    const inspect = (identity: "CONSISTENT" | "CONFLICT") => app.inject({
      method: "POST", url: "/v1/inspection-credentials",
      headers: { authorization: `Bearer ${issuer.json().accessToken}` },
      payload: { passportId, issuerId, inspection: { authenticity: "PASS", condition: "GOOD", identity, notes: note } },
    });
    const conflict = await inspect("CONFLICT");
    assert.equal(conflict.statusCode, 201);
    assert.equal((await inspect("CONSISTENT")).statusCode, 201);
    await app.close();

    assert.throws(() => new EvidenceStore(path, randomBytes(32)), /does not match/);
    app = buildApp(new EvidenceStore(path, key), { admin, retailer });
    const duplicate = await register("DEMO-UNIT-4242");
    assert.equal(duplicate.statusCode, 409);
    assert.deepEqual(duplicate.json().error, { code: "DUPLICATE_DEVICE", message: "Device already registered." });
    const read = await app.inject({ method: "GET", url: `/v1/devices/${passportId}` });
    assert.equal(read.statusCode, 200);
    assert.equal(read.json().identityStatus, "CONFLICT");
    assert.deepEqual(read.json().warnings, ["QR_LOOKUP_ONLY", "IDENTITY_CONFLICT"]);
    assert.deepEqual(read.json().compliance, { status: "NOT_VERIFIED" });
    assert.equal(read.json().inspections.length, 2);
    assert.ok(read.json().inspections.every((entry: { verificationStatus: string }) => entry.verificationStatus === "VERIFIED"));
    const verification = await app.inject({
      method: "POST", url: "/v1/evidence/verify", payload: { credential: conflict.json() },
    });
    assert.equal(verification.json().verificationStatus, "VERIFIED");
    const legacy = await app.inject({ method: "GET", url: `/v1/device-passports/${passportId}` });

    const db = new DatabaseSync(path, { readOnly: true });
    try {
      const row = db.prepare("SELECT * FROM passports").get()!;
      const digest = String(row.identifier_digest);
      assert.match(digest, /^[0-9a-f]{64}$/);
      assert.doesNotMatch(JSON.stringify(row), /demo-unit-4242/i);
      for (const response of [created, duplicate, read, legacy]) {
        assert.doesNotMatch(response.body, /demo-unit-4242|identifier_digest|identifierDigest/i);
        assert.ok(!response.body.includes(note));
        assert.ok(!response.body.includes(digest));
      }
    } finally {
      db.close();
    }
  } finally {
    await app.close();
    rmSync(dir, { recursive: true });
  }
});

test("IMEI matching ignores spaces and hyphens, with a distinct serial namespace", () => {
  const store = new EvidenceStore();
  try {
    const register = (type: "IMEI" | "SERIAL", value: string) =>
      store.registerDevice({ model: "Fictional Atlas", identifier: { type, value } });
    const imei = register("IMEI", "000000-00-000000-0");
    assert.throws(() => register("IMEI", "000000000000000"), /DUPLICATE_DEVICE/);
    assert.notEqual(register("SERIAL", "000000000000000"), imei);
    assert.throws(() => register("IMEI", "123"), /INVALID_REQUEST/);
  } finally {
    store.close();
  }
});
