# Midnight proof adapter handoff for M3

Use `createBatteryProofAdapter` from `@trustnexus/privacy-demo` in a Node server route or worker with the compiled Compact artifacts available. See the [setup and devnet demo](README.md) and the [TypeScript interface](adapter.d.mts).

## Prove and verify

- `proveEligibility({ contractAddress, batteryPercent, salt }, BATTERY_POLICY_HASH)` runs with the local test wallet and proof server. It returns `{ contractAddress, txId }` after confirmation. Keep the battery reading and the 32-byte salt on the proving side.
- `verifyProof(proofRef, commitment, BATTERY_POLICY_HASH)` needs only the public indexer and a server-configured allowlist of trusted inspector deployments. Each allowlist entry binds the contract address to the expected Midnight commitment. Populate it from the demo inspector's deployment records. The browser can send the proof reference. Resolve the expected report and commitment on the server.
- The verifier checks the finalized transaction for a successful `proveEligibility` call to that address. It reads the contract at the transaction's block and checks the circuit verifier key, sealed commitment and eligibility flag. A mismatch returns `false`. An indexer error or lookup timeout throws, so the UI can show verification as unavailable.

```js
import { BATTERY_POLICY_HASH, createBatteryProofAdapter } from "@trustnexus/privacy-demo";
import { indexerPublicDataProvider } from "@midnightntwrk/midnight-js-indexer-public-data-provider";

const publicDataProvider = indexerPublicDataProvider(
  "http://127.0.0.1:8088/api/v4/graphql",
  "ws://127.0.0.1:8088/api/v4/graphql/ws",
);
const verifier = createBatteryProofAdapter({ publicDataProvider, trustedReports });
const verified = await verifier.verifyProof(proofRef, expectedReport.commitment, BATTERY_POLICY_HASH);
```

The commitment format is the lowercase 64-character hex output from `batteryCommitment(percent, salt)`. The policy is fixed to 80–100% under `BATTERY_POLICY_HASH`. Keep the allowlist on the server and configure it for the same devnet as the indexer. If the local chain is reset, redeploy and refresh the allowlist and proof references.

Keep the 66-character Midnight transaction ID exactly as returned, including its leading type byte.

Run `npm --prefix packages/privacy run demo` to generate a fresh proof reference, commitment and policy hash for the devnet handoff.

Suggested display label is **Battery threshold proof verified on Midnight devnet**. The proof attests to the committed synthetic reading. Inspector trust comes from the deployment allowlist. The Evidence API's signed inspection digest and Cardano settlement use separate data and rules.

## Verified local example

This example is from the adapter run on 13 December 2026. It resolves on the devnet that produced it.

```json
{
  "contractAddress": "f69e1ac608331ed7d077e8b21720129ab57f227cc601390236ae095408eae544",
  "txId": "005cfa3c1a50b1b05bc420f4b2188c7527a25f3538bed78381c238a2071c06dc17",
  "commitment": "32372e57b611405f24f09f4a224a996bd9dbafb8b44d9eafa70053473ae8c788",
  "policyHash": "498ea5d08b4993fba880dc5206d187ffa97817a57a608876d1b998c9a09959f9"
}
```

The adapter accepted the confirmed proof. It rejected the deployment transaction as a proof reference, a wrong commitment, a wrong policy and a report missing from the server allowlist.
