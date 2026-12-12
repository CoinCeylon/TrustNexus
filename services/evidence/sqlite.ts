import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

export function openEvidenceDatabase(path: string, matchingKey: Buffer) {
  if (matchingKey.length !== 32) throw new Error("The identifier matching key must be 32 bytes.");
  const db = new DatabaseSync(path);
  try {
    db.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS evidence_metadata (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS passports (
        id TEXT PRIMARY KEY, identifier_digest TEXT UNIQUE NOT NULL,
        model TEXT NOT NULL, created_at_ms INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS demo_issuers (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, public_key TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'REVOKED'))
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS issuer_public_key ON demo_issuers(public_key);
      CREATE TABLE IF NOT EXISTS inspector_access (
        issuer_id TEXT PRIMARY KEY REFERENCES demo_issuers(id),
        token_digest TEXT UNIQUE NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS inspection_history (
        id TEXT PRIMARY KEY, passport_id TEXT NOT NULL REFERENCES passports(id),
        issuer_id TEXT NOT NULL REFERENCES demo_issuers(id),
        evidence_hash TEXT UNIQUE NOT NULL, fingerprint TEXT UNIQUE NOT NULL,
        observed_at_ms INTEGER NOT NULL, credential_json TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS passport_history ON inspection_history(passport_id, observed_at_ms, id);
      CREATE TABLE IF NOT EXISTS claim_assignments (
        claim_id TEXT PRIMARY KEY, warranty_id TEXT NOT NULL,
        passport_id TEXT NOT NULL REFERENCES passports(id),
        issuer_id TEXT NOT NULL REFERENCES demo_issuers(id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS private_claim_evidence (
        claim_id TEXT NOT NULL REFERENCES claim_assignments(claim_id),
        evidence_id TEXT NOT NULL,
        commitment_hex TEXT UNIQUE NOT NULL,
        salt_hex TEXT UNIQUE NOT NULL,
        verified_at_ms INTEGER NOT NULL,
        submission_json TEXT NOT NULL,
        PRIMARY KEY (claim_id, evidence_id)
      ) STRICT;
    `);
    const keyCheck = createHmac("sha256", matchingKey).update("trustnexus.identifier-key-check.v1").digest("hex");
    db.prepare("INSERT INTO evidence_metadata VALUES ('matching-key-v1', ?) ON CONFLICT DO NOTHING").run(keyCheck);
    const stored = db.prepare("SELECT value FROM evidence_metadata WHERE name = 'matching-key-v1'").get();
    if (stored?.value !== keyCheck) throw new Error("Identifier matching key does not match this database.");
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
