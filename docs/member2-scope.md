# Member 2: Evidence Service Contract

## Outcome

Deliver a small backend that lets a verifier answer: *is this device passport and inspection credential intact, issued by an approved demo issuer, and not a duplicate?*

## Owned work

1. **Device passports** — privacy-preserving device references, lifecycle state, and deterministic content hashes.
2. **Separate statuses** — independent authenticity/condition, warranty, and compliance fields. Compliance is never inferred from an inspection.
3. **Approved issuer registry** — demo inspectors with public verification keys and an active/revoked state.
4. **Signed inspection credentials** — canonical payloads signed with an ephemeral demo key; every response labels them `SIMULATED`.
5. **Verification and fraud signals** — signature and hash validation, tamper rejection, issuer revocation checks, and duplicate fingerprint/credential detection.
6. **HTTP API, fixtures, and tests** — stable JSON examples for the frontend and Cardano claim-evidence consumer.

## Explicit boundaries

- Do not publish raw serial numbers, IMEIs, customer identities, invoices, or private keys. Use server-side salted identifier digests and public demo keys only.
- Do not label a device legally imported, compliant, or official merely because it was inspected. `complianceStatus` is a separately sourced, nullable claim.
- Do not build Cardano escrow, funds transfer, claim settlement, or Midnight/privacy-proof logic.
- The Cardano integration receives a verification result plus an immutable `evidenceHash`; it decides what a warranty contract does with that result.
- All credentials and attestations in this prototype are simulated and must say so in API output and fixtures.

## API v1 acceptance surface

| Endpoint | Required result |
| --- | --- |
| `POST /v1/device-passports` | Creates a passport from a private identifier without returning that identifier. |
| `GET /v1/device-passports/:id` | Returns public passport data and separate status fields. |
| `POST /v1/inspectors` | Registers an approved demo issuer using a public key only. |
| `POST /v1/inspection-credentials` | Issues a signed simulated credential; rejects unknown/revoked issuers and duplicate evidence. |
| `POST /v1/evidence/verify` | Verifies canonical hash, signature, issuer state, and duplicate/tamper signals. |
| `GET /v1/claim-evidence/:credentialId` | Supplies Cardano-facing evidence: `credentialId`, `evidenceHash`, `verificationStatus`, and `verifiedAt`. |

## Definition of done

- A valid fixture verifies successfully.
- A one-character change to a signed payload fails hash/signature verification.
- Revoking an issuer makes its credentials fail verification.
- Registering an existing device fingerprint or credential hash returns a deterministic conflict.
- API responses never expose the raw device identifier or a signing private key.
- Automated tests cover the five cases above and the API contract is documented for teammates.

## Delivery sequence

1. Define types and canonical hashing rules.
2. Add in-memory repository plus issuer/device APIs.
3. Add signing, credential issuance, and verification.
4. Add duplicate detection, fixtures, and HTTP tests.
5. Hand the Cardano member the claim-evidence JSON fixture; Member 5 reviews before merge.
