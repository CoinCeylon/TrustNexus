import { createHash, createHmac, createPublicKey, generateKeyPairSync, randomBytes, randomUUID, sign, verify } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { CreateDeviceRequest, IdentityStatus, PublicPassport, VerificationStatus as PublicVerificationStatus } from "../services/evidence/contracts.js";
import { openEvidenceDatabase } from "../services/evidence/sqlite.js";

export type VerificationStatus = "VERIFIED" | "TAMPERED" | "REVOKED_ISSUER" | "UNKNOWN_ISSUER" | "DUPLICATE";
export interface Issuer { id: string; keyId: string; name: string; publicKey: string; status: "ACTIVE" | "REVOKED"; }
export interface CredentialPayload {
  credentialId: string;
  passportId: string;
  issuerId: string;
  keyId?: string;
  inspection: {
    authenticity: "PASS" | "FAIL" | "INCONCLUSIVE";
    condition: "GOOD" | "FAIR" | "POOR";
    notes: string;
    identity?: Exclude<IdentityStatus, "UNASSESSED">;
  };
  issuedAt: string;
  simulated: true;
}
export interface Credential { payload: CredentialPayload; evidenceHash: string; signature: string; }

const canonicalize = (value: unknown): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalize(record[key])}`).join(",")}}`;
};
export const hash = (value: unknown) => createHash("sha256").update(canonicalize(value)).digest("hex");

function normalizeIdentifier(type: "IMEI" | "SERIAL", raw: string) {
  if (typeof raw !== "string" || raw.length > 128) throw new Error("INVALID_REQUEST");
  if (type === "IMEI") {
    const digits = raw.replace(/[ -]/g, "");
    if (!/^[0-9]{15}$/.test(digits)) throw new Error("INVALID_REQUEST");
    return digits;
  }
  const serial = raw.trim();
  if (type !== "SERIAL" || !/^[A-Za-z0-9_-]{1,64}$/.test(serial)) throw new Error("INVALID_REQUEST");
  return serial.toUpperCase();
}

const legacyVerification = {
  VERIFIED: "VERIFIED",
  HASH_MISMATCH: "TAMPERED",
  INVALID_SIGNATURE: "TAMPERED",
  REVOKED_KEY: "REVOKED_ISSUER",
  UNKNOWN_KEY: "UNKNOWN_ISSUER",
} as const;

export class EvidenceStore {
  private readonly db: DatabaseSync;
  private readonly matchingKey: Buffer;
  private readonly signingKeys = new Map<string, string>();

  constructor(path = ":memory:", matchingKey?: Buffer) {
    if (path !== ":memory:" && !matchingKey) throw new Error("Persistent evidence storage requires an identifier matching key.");
    this.matchingKey = Buffer.from(matchingKey ?? randomBytes(32));
    this.db = openEvidenceDatabase(path, this.matchingKey);
  }

  close() { this.db.close(); }

  createPassport(raw: string) {
    const looksLikeImei = typeof raw === "string" && /^[0-9]{15}$/.test(raw.replace(/[ -]/g, ""));
    const id = this.registerDevice({ model: "Unknown model", identifier: { type: looksLikeImei ? "IMEI" : "SERIAL", value: raw } });
    return this.getPassport(id)!;
  }

  registerDevice({ identifier, model }: CreateDeviceRequest) {
    if (!identifier || typeof model !== "string" || !model.trim() || model.length > 100) throw new Error("INVALID_REQUEST");
    const normalized = normalizeIdentifier(identifier.type, identifier.value);
    if (model.trim().toUpperCase() === normalized) throw new Error("INVALID_REQUEST");
    const digest = createHmac("sha256", this.matchingKey)
      .update(`trustnexus.identifier.v1\0${identifier.type}\0${normalized}`)
      .digest("hex");
    const id = randomUUID();
    const result = this.db.prepare(`
      INSERT INTO passports VALUES (?, ?, ?, ?) ON CONFLICT(identifier_digest) DO NOTHING
    `).run(id, digest, model.trim(), Date.now());
    if (!result.changes) throw new Error("DUPLICATE_DEVICE");
    return id;
  }

  getPublicPassport(id: string): PublicPassport | undefined {
    const passport = this.db.prepare("SELECT model FROM passports WHERE id = ?").get(id);
    if (!passport) return undefined;
    const rows = this.db.prepare(`
      SELECT i.credential_json, u.name AS issuer_name, i.observed_at_ms
      FROM inspection_history i JOIN demo_issuers u ON i.issuer_id = u.id
      WHERE i.passport_id = ? ORDER BY i.observed_at_ms DESC, i.rowid DESC
    `).all(id);
    const inspections = rows.map(row => {
      const credential = JSON.parse(String(row.credential_json)) as Credential;
      const { inspection, credentialId } = credential.payload;
      return {
        evidenceId: credentialId,
        issuerLabel: String(row.issuer_name),
        observedAtMs: Number(row.observed_at_ms),
        findings: { identity: inspection.identity ?? "INCONCLUSIVE", condition: inspection.condition, checks: [], limitations: ["NO_IMPORT_REVIEW"] },
        verificationStatus: this.checkSignature(credential),
      } satisfies PublicPassport["inspections"][number];
    });
    const verified = inspections.filter(entry => entry.verificationStatus === "VERIFIED");
    const conflict = verified.some(entry => entry.findings.identity === "CONFLICT");
    return {
      passportId: id, model: String(passport.model), simulated: true,
      compliance: { status: "NOT_VERIFIED" },
      identityStatus: conflict ? "CONFLICT" : verified[0]?.findings.identity ?? "UNASSESSED",
      warnings: conflict ? ["QR_LOOKUP_ONLY", "IDENTITY_CONFLICT"] : ["QR_LOOKUP_ONLY"],
      inspections,
    };
  }

  getPassport(id: string) {
    const passport = this.getPublicPassport(id);
    if (!passport) return undefined;
    const row = this.db.prepare("SELECT created_at_ms FROM passports WHERE id = ?").get(id)!;
    const assessed = passport.inspections.some(entry => entry.verificationStatus === "VERIFIED");
    return {
      ...passport, id, createdAt: new Date(Number(row.created_at_ms)).toISOString(),
      authenticityStatus: assessed ? "INSPECTED" : "UNASSESSED",
      conditionStatus: assessed ? "ASSESSED" : "UNASSESSED",
      warrantyStatus: "NONE", complianceStatus: "UNKNOWN",
    };
  }

  private getIssuer(id: string) {
    const row = this.db.prepare("SELECT id, name, public_key AS publicKey, status FROM demo_issuers WHERE id = ?")
      .get(id) as Omit<Issuer, "keyId"> | undefined;
    if (!row) return undefined;
    const der = createPublicKey(row.publicKey).export({ type: "spki", format: "der" });
    return { ...row, keyId: createHash("sha256").update(der).digest("hex") };
  }

  private insertIssuer(name: string, publicPem: string) {
    const id = randomUUID();
    const result = this.db.prepare(`
      INSERT INTO demo_issuers VALUES (?, ?, ?, 'ACTIVE') ON CONFLICT(public_key) DO NOTHING
    `).run(id, name, publicPem);
    if (!result.changes) throw new Error("DUPLICATE_ISSUER_KEY");
    return this.getIssuer(id)!;
  }

  createDemoIssuer(name: string) {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();
    const issuer = this.insertIssuer(name, publicPem);
    this.signingKeys.set(issuer.id, privateKey.export({ type: "pkcs8", format: "pem" }).toString());
    return issuer;
  }

  enrollInspector(name: string, publicKeyPem?: string) {
    let canonicalKey: string | undefined;
    if (publicKeyPem !== undefined) {
      try {
        if (!/^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END PUBLIC KEY-----\s*$/.test(publicKeyPem)) {
          throw new Error();
        }
        const key = createPublicKey(publicKeyPem);
        if (key.asymmetricKeyType !== "ed25519") throw new Error();
        canonicalKey = key.export({ type: "spki", format: "pem" }).toString();
      } catch {
        throw new Error("INVALID_REQUEST");
      }
    }
    const accessToken = randomBytes(32).toString("hex");
    this.db.exec("BEGIN IMMEDIATE");
    let issuer: Issuer | undefined;
    try {
      issuer = canonicalKey ? this.insertIssuer(name, canonicalKey) : this.createDemoIssuer(name);
      this.db.prepare("INSERT INTO inspector_access VALUES (?, ?)").run(issuer.id, hash(accessToken));
      this.db.exec("COMMIT");
      return { issuer, accessToken };
    } catch (error) {
      this.db.exec("ROLLBACK");
      if (issuer) this.signingKeys.delete(issuer.id);
      throw error;
    }
  }

  authenticateInspector(token: string): string | undefined {
    const row = this.db.prepare(`
      SELECT issuer_id FROM inspector_access JOIN demo_issuers ON demo_issuers.id = inspector_access.issuer_id
      WHERE token_digest = ? AND status = 'ACTIVE'
    `).get(hash(token));
    return row ? String(row.issuer_id) : undefined;
  }

  getPublicIssuer(id: string) {
    return this.getIssuer(id);
  }

  revokeIssuer(id: string) {
    this.db.prepare("UPDATE demo_issuers SET status = 'REVOKED' WHERE id = ?").run(id);
    this.signingKeys.delete(id);
    return this.getIssuer(id);
  }

  issueCredential(passportId: string, issuerId: string, inspection: CredentialPayload["inspection"]) {
    if (!this.db.prepare("SELECT id FROM passports WHERE id = ?").get(passportId)) throw new Error("UNKNOWN_PASSPORT");
    const issuer = this.getIssuer(issuerId);
    if (!issuer) throw new Error("UNKNOWN_ISSUER");
    if (issuer.status !== "ACTIVE") throw new Error("REVOKED_ISSUER");
    const key = this.signingKeys.get(issuerId);
    if (!key) throw new Error("SIGNER_UNAVAILABLE");
    const now = Date.now();
    const payload: CredentialPayload = {
      credentialId: randomUUID(), passportId, issuerId, keyId: issuer.keyId, inspection, issuedAt: new Date(now).toISOString(), simulated: true,
    };
    const evidenceHash = hash(payload);
    const signature = sign(null, Buffer.from(evidenceHash), key).toString("base64");
    const credential = { payload, evidenceHash, signature };
    const result = this.db.prepare(`
      INSERT INTO inspection_history VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(fingerprint) DO NOTHING
    `).run(payload.credentialId, passportId, issuerId, evidenceHash, hash({ passportId, issuerId, inspection }), now, JSON.stringify(credential));
    if (!result.changes) throw new Error("DUPLICATE_EVIDENCE");
    return credential;
  }

  getCredential(id: string): Credential | undefined {
    const row = this.db.prepare("SELECT credential_json FROM inspection_history WHERE id = ?").get(id);
    return row ? JSON.parse(String(row.credential_json)) as Credential : undefined;
  }

  private checkSignature(credential: Credential): PublicVerificationStatus {
    const issuer = this.getIssuer(credential.payload.issuerId);
    if (!issuer) return "UNKNOWN_KEY";
    if (credential.payload.keyId !== undefined && credential.payload.keyId !== issuer.keyId) return "UNKNOWN_KEY";
    if (issuer.status !== "ACTIVE") return "REVOKED_KEY";
    if (hash(credential.payload) !== credential.evidenceHash) return "HASH_MISMATCH";
    if (!verify(null, Buffer.from(credential.evidenceHash), issuer.publicKey, Buffer.from(credential.signature, "base64"))) return "INVALID_SIGNATURE";
    return "VERIFIED";
  }

  verify(credential: Credential): VerificationStatus {
    const status = this.checkSignature(credential);
    if (status !== "VERIFIED") return legacyVerification[status];
    const existing = this.db.prepare("SELECT id FROM inspection_history WHERE evidence_hash = ?").get(credential.evidenceHash);
    return existing?.id === credential.payload.credentialId ? "VERIFIED" : "DUPLICATE";
  }
}
