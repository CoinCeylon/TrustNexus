# Member 2 demo and review

Use Node.js 24. After `npm ci`, run:

```text
npm run check
npm test
npm run demo:evidence
```

The demo runs requests through the Fastify routes with a temporary SQLite database. It enrolls a fictional inspector, generates demo credentials at runtime, and reopens the database during the walkthrough. The process uses no listening port, reuses no existing data, and removes its temporary database on exit. Run the same command again for a fresh demo.

## Reviewer checklist

- **Registration.** A retailer creates one passport. A second submission of the same normalized serial returns `409`. The response contains an opaque passport ID.
- **Inspection.** A report signed by an approved inspector appears in the passport history. A retailer's submission returns `403`, malformed verification input returns `400`, and an edited signed report yields `HASH_MISMATCH` and fails submission.
- **Buyer view after restart.** The passport still shows the dated inspection, `IDENTITY_CONFLICT`, and `NOT_VERIFIED` compliance. The identifier, matching digest, and private claim fields are absent.
- **Private claim after restart.** The assigned inspector submits a signed report. The integration role receives the commitment and references. Anonymous and retailer reads fail. The live commitment recomputes from the report, and the separate committed fixture offers a fixed hash and signature for independent checks.
- **Revocation.** The public history shows `REVOKED_KEY`. A subsequent claim export returns `422`.

## Integration handoff

- **Member 3:** Use the [API routes and setup guide](../services/evidence/README.md) and [typed passport fixtures](../services/evidence/fixtures.ts). The [demo source](../services/evidence/demo.ts) shows the actual API request bodies and status codes. Display the issuer, observation time, findings, verification status, compliance and conflict warnings independently.
- **Member 1:** Use the [claim export contract and signed fixture](cardano-claim-evidence.md). The evidence demo uses local admin-assigned claim records. Confirm reference mapping and digest encoding alongside the Cardano adapter.
- **Member 5:** Review the checklist and run the three commands above on `rash`. The scope of this demo is the Member 2 evidence API. Frontend rendering and live Cardano behavior require their own integrated checks.
