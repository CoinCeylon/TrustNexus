import { createHash, generateKeyPairSync, sign, verify } from "node:crypto";

export type ComplianceStatus = "UNKNOWN" | "DOCUMENTED" | "UNVERIFIED";
export type VerificationStatus = "VERIFIED" | "TAMPERED" | "REVOKED_ISSUER" | "UNKNOWN_ISSUER" | "DUPLICATE";
export interface Passport { id: string; identifierDigest: string; authenticityStatus: "UNASSESSED" | "INSPECTED"; conditionStatus: "UNASSESSED" | "ASSESSED"; warrantyStatus: "NONE" | "PENDING" | "ACTIVE" | "EXPIRED"; complianceStatus: ComplianceStatus; createdAt: string; }
export interface Issuer { id: string; name: string; publicKey: string; status: "ACTIVE" | "REVOKED"; }
export interface CredentialPayload { credentialId: string; passportId: string; issuerId: string; inspection: { authenticity: "PASS" | "FAIL" | "INCONCLUSIVE"; condition: "GOOD" | "FAIR" | "POOR"; notes: string }; issuedAt: string; simulated: true; }
export interface Credential { payload: CredentialPayload; evidenceHash: string; signature: string; }

const canonicalize = (value: unknown): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalize(record[key])}`).join(",")}}`;
};
export const hash = (value: unknown) => createHash("sha256").update(canonicalize(value)).digest("hex");
export const identifierDigest = (identifier: string) => hash({ pepper: process.env.DEVICE_IDENTIFIER_PEPPER ?? "DEMO_ONLY_CHANGE_ME", identifier });

export class EvidenceStore {
  private passports = new Map<string, Passport>();
  private passportByDigest = new Map<string, string>();
  private issuers = new Map<string, Issuer>();
  private credentials = new Map<string, Credential>();
  private credentialByHash = new Map<string, string>();
  private credentialByFingerprint = new Map<string, string>();
  private signingKeys = new Map<string, string>();

  createPassport(identifier: string, complianceStatus: ComplianceStatus = "UNKNOWN") {
    const digest = identifierDigest(identifier);
    if (this.passportByDigest.has(digest)) throw new Error("DUPLICATE_DEVICE");
    const passport: Passport = { id: crypto.randomUUID(), identifierDigest: digest, authenticityStatus: "UNASSESSED", conditionStatus: "UNASSESSED", warrantyStatus: "NONE", complianceStatus, createdAt: new Date().toISOString() };
    this.passports.set(passport.id, passport); this.passportByDigest.set(digest, passport.id); return passport;
  }
  getPassport(id: string) { return this.passports.get(id); }
  createDemoIssuer(name: string) {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519"); const id = crypto.randomUUID();
    const issuer: Issuer = { id, name, publicKey: publicKey.export({ type: "spki", format: "pem" }).toString(), status: "ACTIVE" };
    this.issuers.set(id, issuer); this.signingKeys.set(id, privateKey.export({ type: "pkcs8", format: "pem" }).toString()); return issuer;
  }
  revokeIssuer(id: string) { const issuer = this.issuers.get(id); if (issuer) issuer.status = "REVOKED"; return issuer; }
  issueCredential(passportId: string, issuerId: string, inspection: CredentialPayload["inspection"]) {
    if (!this.passports.has(passportId)) throw new Error("UNKNOWN_PASSPORT"); const issuer = this.issuers.get(issuerId); const key = this.signingKeys.get(issuerId);
    if (!issuer || !key) throw new Error("UNKNOWN_ISSUER"); if (issuer.status !== "ACTIVE") throw new Error("REVOKED_ISSUER");
    const fingerprint = hash({ passportId, issuerId, inspection });
    if (this.credentialByFingerprint.has(fingerprint)) throw new Error("DUPLICATE_EVIDENCE");
    const payload: CredentialPayload = { credentialId: crypto.randomUUID(), passportId, issuerId, inspection, issuedAt: new Date().toISOString(), simulated: true };
    const evidenceHash = hash(payload); if (this.credentialByHash.has(evidenceHash)) throw new Error("DUPLICATE_EVIDENCE");
    const signature = sign(null, Buffer.from(evidenceHash), key).toString("base64"); const credential = { payload, evidenceHash, signature };
    this.credentials.set(payload.credentialId, credential); this.credentialByHash.set(evidenceHash, payload.credentialId); this.credentialByFingerprint.set(fingerprint, payload.credentialId); return credential;
  }
  getCredential(id: string) { return this.credentials.get(id); }
  verify(credential: Credential): VerificationStatus {
    const issuer = this.issuers.get(credential.payload.issuerId); if (!issuer) return "UNKNOWN_ISSUER"; if (issuer.status !== "ACTIVE") return "REVOKED_ISSUER";
    if (hash(credential.payload) !== credential.evidenceHash) return "TAMPERED";
    if (!verify(null, Buffer.from(credential.evidenceHash), issuer.publicKey, Buffer.from(credential.signature, "base64"))) return "TAMPERED";
    if (this.credentialByHash.get(credential.evidenceHash) !== credential.payload.credentialId) return "DUPLICATE"; return "VERIFIED";
  }
}
