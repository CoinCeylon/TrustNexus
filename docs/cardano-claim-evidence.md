# Cardano Claim-Evidence Interface

Member 2 exposes `GET /v1/claim-evidence/:credentialId` for claim evaluation. Its response has this stable, minimal shape:

```json
{
  "credentialId": "string",
  "evidenceHash": "sha256 hex string",
  "verificationStatus": "VERIFIED | TAMPERED | REVOKED_ISSUER | UNKNOWN_ISSUER | DUPLICATE",
  "verifiedAt": "ISO-8601 timestamp",
  "simulated": true
}
```

The Cardano module must treat `VERIFIED` as an evidence-service result only. Warranty eligibility, claim rules, collateral, payouts, and all on-chain actions remain entirely in Member 1's module.

For the UniHack demo, use `fixtures/claim-evidence.simulated.json` until the API is running. Do not put device identifiers, personal data, signing keys, or real asset/fund data on-chain or in this interface.
