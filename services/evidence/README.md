# Evidence API and fixtures

Draft for review by Members 1, 3 and 5. [contracts.ts](contracts.ts) defines proposed wire types, and [fixtures.ts](fixtures.ts) gives typed synthetic responses for mock consumers.

## Running the local demo

Use Node.js 24 and run `npm ci`. Set `DEVICE_IDENTIFIER_KEY_HEX` to a random 32-byte hex string and keep it in local secret storage for subsequent runs. For the first run in PowerShell, generate the key with:

```powershell
$env:DEVICE_IDENTIFIER_KEY_HEX = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
$env:EVIDENCE_ADMIN_TOKEN = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
$env:EVIDENCE_RETAILER_TOKEN = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
npm start
```

Reuse the same identifier key with the same database. The default database is `data/evidence.sqlite`, or set `EVIDENCE_DB_PATH` to a different path. The server binds to localhost. Use synthetic data in the demo and share demo tokens only with the actor assigned to that role. The buyer can use public reads without a token. An optional `EVIDENCE_BUYER_TOKEN` identifies a demo buyer in role checks. The private claim routes are a later step.

## Issuer approval and role checks

Pass the assigned demo token as `Authorization: Bearer <token>`. Registration on either device route requires the retailer role or an active inspector. Only an admin can call `POST /v1/inspectors` or `POST /v1/inspectors/:id/revoke`.

To approve an inspector, send `{ "name": "Fictional Lab" }` for a process-local demo signer, or add `publicKey` with an Ed25519 SPKI public PEM to enroll an external key. The admin receives an inspector access token once on enrollment. SQLite stores its digest. `GET /v1/inspectors/:id` publishes the public key, its SHA-256 SPKI fingerprint (`keyId`), and approval state. It does not return the token.

For the current demo signer route, submit `passportId` and `inspection` with the inspector token. If a client also sends an issuer ID, it must match the token's issuer. New signatures bind both issuer ID and key ID. Revoking an issuer disables its token and marks its persisted reports as `REVOKED_KEY` in public history.

## Submitting an inspector-signed report

1. Generate an Ed25519 key pair locally and have an admin enroll the public PEM. Keep the private key with the inspector. Use the enrolled issuer ID and key ID, the target passport UUID, and an evidence ID of up to 100 ASCII letters, digits, hyphens or underscores.
2. Build the [inspection payload](contracts.ts) with schema version 1, UTC Unix milliseconds, structured findings and `simulated: true`. Submissions accept observation times up to five minutes ahead of the API clock. The envelope rejects unknown fields, including free-text notes.
3. Sign the 32 raw bytes returned by `inspectionDigest` from [inspection.ts](inspection.ts) with Ed25519. Send the payload, lowercase hex digest (`evidenceHash`), and padded base64 signature (`signatureBase64`) to `POST /v1/inspections` with the inspector token. A successful write returns its evidence ID. A reused ID, or the same issuer, passport, observation time and findings, returns `409`.
4. Read the findings in `GET /v1/devices/:passportId` and download the public signed envelope from `GET /v1/inspections/:evidenceId`. The raw envelope is also the request body for `POST /v1/evidence/verify`. Verification checks current key trust and integrity and can be used before submission. The passport lists stored reports only.

For example, a local Node client that already has the payload and private key can build the request body with:

```ts
import { sign } from "node:crypto";
import { inspectionDigest } from "./inspection.js";

const digest = inspectionDigest(payload);
const envelope = {
  payload,
  evidenceHash: digest.toString("hex"),
  signatureBase64: sign(null, digest, privateKey).toString("base64"),
};
```

Step 2 wires `POST /v1/devices` and `GET /v1/devices/:passportId` and keeps the existing demo routes available. Register with a public `model` and a private `identifier` containing `type` and `value`. IMEIs are 15 digits after removing spaces and hyphens. Demo serials are ASCII, case-insensitive and trimmed, with hyphens and underscores retained. Duplicate matching is scoped to identifier type, with serials treated as globally unique within the demo. A duplicate returns `409` without disclosing the existing passport ID. Compliance starts as `NOT_VERIFIED` and is independent of inspections.

The existing `POST /v1/inspection-credentials` accepts an optional `inspection.identity` of `CONSISTENT`, `INCONCLUSIVE` or `CONFLICT`. A verified conflict remains visible in the public projection even after a later consistent observation. Older reports and reports with a revoked issuer key remain in the history with their current verification status. The public projection omits the identifier, its internal matching digest, and inspection notes. SQLite persists the signed report, issuer public key and revocation state. Demo signer private keys are process-local, so a restart requires a fresh demo issuer for new signatures.

## Proposed routes

| Route | Caller | Success |
| --- | --- | --- |
| `POST /v1/devices` | Authorized retailer or inspector | `201` with public passport. Compliance starts as `NOT_VERIFIED`. |
| `GET /v1/devices/:passportId` | Public | `200` with public passport, dated findings, and warnings. |
| `POST /v1/inspections` | Approved inspector matching the payload issuer | `201` with evidence reference after signature verification and storage. |
| `GET /v1/inspections/:evidenceId` | Public | `200` with the stored, inspector-signed public envelope. |
| `POST /v1/evidence/verify` | Public verifier of a public inspection envelope | `200` with verification status for structurally valid input. |
| `POST /v1/claims/evidence` | Inspector assigned to the claim | `201` with commitment export after checking claim, warranty, and passport binding and verifying the signature. |
| `GET /v1/claims/:claimId/evidence/:evidenceId` | Authorized claim integration consumer | `200` with commitment export. |

The resource names come from the project plan and retain the prototype’s `/v1` prefix. The table describes the intended access rules. The device data path and issuer registry are live for the local demo. Claim assignment will be defined with the private claim workflow.

Structured errors use `{ error: { code, message }, simulated: true }`. Use `400` for malformed input, `401` for missing or invalid credentials, `403` for insufficient permission, `404` for missing resources, `409` for duplicates or inconsistent claim references, and `422` for evidence rejected on an authorized write. An unsuccessful verification of a well-formed public envelope returns a verification status. Duplicate writes are distinct from signature validity. Error messages should omit submitted identifiers and private report contents.

All timestamps are UTC Unix milliseconds. Status values are case-sensitive. Public passport IDs are opaque UUIDs. A verified signature can accompany an identity conflict, and a valid inspection leaves missing compliance evidence as `NOT_VERIFIED`. Treat the fixture’s `DOCUMENTED` status as a fictional source review.

## Draft commitment v1

Use the exact fields in `ClaimReportV1`. Sort the flat object's ASCII field names lexically, then serialize as JSON without whitespace. IDs use ASCII letters, digits, hyphens or underscores, the salt is 64 lowercase hex characters, the timestamp is a nonnegative safe integer in milliseconds, and the fault code is an enum. Reject unknown or missing fields. Encode the JSON as UTF-8. Prefix it with the UTF-8 bytes of `trustnexus.claim-evidence.v1` followed by one zero byte. Hash the combined bytes with SHA-256. Export a 64-character lowercase hex digest with no prefix. For the proposed Ed25519 claim signature, sign the 32 raw digest bytes. Resolve the key using the authorized inspector's identity and the submitted key ID.

Public inspection envelopes use the domain `trustnexus.inspection.v1` followed by one zero byte. Apply the same encoding rule recursively to object keys, preserving array order, and sign the resulting 32 digest bytes. Public findings are limited to the structured fields in the inspection payload. The claim encoding remains a draft for integration review.

The covered-fault fixture yields `a67ea98d1a1af27c1511fe1b0f8ebb45d2c024cca90d6aaf05ca2b39b193c4b0`. The fixed salt is for this test vector. Running claim submissions require a fresh random 32-byte salt kept with the private report. The export contains the claim, warranty, passport and evidence references, commitment version, digest and verification time. Member 1 should confirm identifier mappings and whether the adapter accepts hex or converts it to bytes. The digest binds a report to its references, while adjudication and warranty eligibility are separate decisions.

The passport and export fixtures are static consumer mocks. The verification labels show expected UI states, and the covered-fault digest is a reproducible commitment vector. Step 1 does not provide signed report fixtures or configure real issuer trust. The repository-root claim fixture is a legacy placeholder and should not be used for new integration.
