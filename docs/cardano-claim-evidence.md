# Cardano claim-evidence handoff

The evidence service exports a verified commitment for a specific demo claim. The Cardano module owns eligibility, adjudication, escrow and on-chain actions.

1. Configure a random 32-byte lowercase hex `EVIDENCE_INTEGRATION_TOKEN` on the evidence server. Keep it on the integration server.
2. An admin registers a local demo assignment with `POST /v1/claims/assignments`, supplying `claimId`, `warrantyId`, `passportId` and the approved inspector's `issuerId`. Assignments are immutable in this demo. This local record is the source of the binding until a chain-backed assignment adapter exists.
3. The assigned inspector uses their bearer token to call `POST /v1/claims/evidence` with `{ report, keyId, signatureBase64 }`. The report contains the claim, warranty, passport and evidence references, fault code, UTC observation time in milliseconds, and a fresh random 32-byte salt in lowercase hex. Sign the raw bytes from `claimDigest(report)` using the enrolled Ed25519 key. The private report is stored locally in SQLite, so use synthetic data in the demo.
4. Call `GET /v1/claims/:claimId/evidence/:evidenceId` with the integration token. A `200` contains only the export below. The API checks the signature, binding, stored commitment and current issuer approval before returning it. A failed trust check returns `422`. The `verifiedAtMs` field records original acceptance.

```json
{
  "commitmentVersion": 1,
  "claimId": "claim-demo-001",
  "warrantyId": "warranty-demo-001",
  "passportId": "00000000-0000-4000-8000-000000000004",
  "evidenceId": "evidence-demo-004",
  "commitmentHex": "a67ea98d1a1af27c1511fe1b0f8ebb45d2c024cca90d6aaf05ca2b39b193c4b0",
  "verifiedAtMs": 1797076801000,
  "simulated": true
}
```

[Consumer fixture](../fixtures/claim-evidence.simulated.json) · [Signed synthetic test vector and public key](../services/evidence/fixtures.ts) · [Encoding rules](../services/evidence/README.md#claim-commitment-v1)

Decode `commitmentHex` to 32 bytes if the Cardano adapter expects bytes. The export is off-chain API metadata. Keep fault details, salt, signatures, tokens and private keys out of the adapter payload. The repository's legacy `GET /v1/claim-evidence/:credentialId` only serves prototype inspection metadata. Use the claim-scoped endpoint for new integrations.
