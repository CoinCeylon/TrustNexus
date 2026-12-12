import { createHash } from "node:crypto";
import type { InspectionPayload, SignedInspection } from "./contracts.js";

export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalize(record[key])}`).join(",")}}`;
}

export function inspectionDigest(payload: InspectionPayload) {
  return createHash("sha256").update("trustnexus.inspection.v1\0", "utf8")
    .update(canonicalize(payload), "utf8").digest();
}

export function exactObject(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

export function matches(value: unknown, pattern: RegExp) {
  return typeof value === "string" && pattern.exec(value)?.[0] === value;
}

function enumSet(value: unknown, allowed: readonly string[]) {
  return Array.isArray(value) && value.length <= allowed.length && new Set(value).size === value.length &&
    value.every(item => typeof item === "string" && allowed.includes(item));
}

const id = /^[A-Za-z0-9_-]{1,100}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const hex = /^[0-9a-f]{64}$/;

export function isEd25519Signature(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9+/]{86}==$/.test(value) &&
    Buffer.from(value, "base64").toString("base64") === value;
}

export function isSignedInspection(value: unknown): value is SignedInspection {
  if (!exactObject(value, ["payload", "evidenceHash", "signatureBase64"])) return false;
  const { payload, evidenceHash, signatureBase64 } = value;
  if (!matches(evidenceHash, hex) || !isEd25519Signature(signatureBase64)) return false;
  if (!exactObject(payload, ["schemaVersion", "evidenceId", "passportId", "issuerId", "keyId", "observedAtMs", "findings", "simulated"])) return false;
  const { findings, observedAtMs } = payload;
  return payload.schemaVersion === 1 && payload.simulated === true && matches(payload.evidenceId, id) &&
    matches(payload.passportId, uuid) && matches(payload.issuerId, uuid) && matches(payload.keyId, hex) &&
    typeof observedAtMs === "number" && Number.isSafeInteger(observedAtMs) && observedAtMs >= 0 &&
    exactObject(findings, ["identity", "condition", "checks", "limitations"]) &&
    matches(findings.identity, /^(CONSISTENT|INCONCLUSIVE|CONFLICT)$/) &&
    matches(findings.condition, /^(GOOD|FAIR|POOR|NOT_ASSESSED)$/) &&
    enumSet(findings.checks, ["MODEL_MATCH", "IDENTIFIER_MATCH", "POWER_ON"]) &&
    enumSet(findings.limitations, ["NO_IMPORT_REVIEW", "NO_INTERNAL_EXAMINATION"]);
}
