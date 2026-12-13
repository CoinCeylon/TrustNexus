# TrustNexus warranty escrow

The Cardano module locks 25 test ADA per synthetic warranty. The named buyer can open a claim before expiry. The named adjudicator can approve a fixed payout to the buyer or reject the claim and return the warranty to active status. The seller can reclaim an active warranty's collateral at or after expiry.

## Run the local demo

Install Aiken 1.1.24 and Node.js 22.9 or later. From the repository root, run the Aiken commands in `contracts/cardano`.

```sh
cd contracts/cardano
aiken fmt --check
aiken build --trace-level silent
cd ../../packages/cardano
npm ci
npm test
npm run demo
```

The workflow generates three in-memory wallets, runs the compiled Plutus V3 validator through a local Cardano ledger emulator, and prints the confirmed funding, claim and payout transaction IDs. The emulator IDs belong to that run's local ledger.

## Verified local Cardano node run

A disposable Cardano node 10.5.1 devnet with Kupo and Ogmios confirmed the same three-step flow. Each action used its own wallet. The adjudicator signed the final transaction, which paid the buyer 25 test ADA and burned the state token. These receipts belong to the local devnet.

| Action | Confirmed slot | Transaction hash |
| --- | ---: | --- |
| Seller funds warranty | 8 | `e917786b3248093ed47197116438380b00a45604bffa080fd38552726c49d89f` |
| Buyer opens claim | 11 | `88354eba3aa9112eab25eec01512a06ac82687e3ad79ede60a8ff1fb12e207b3` |
| Adjudicator approves payout | 14 | `f0a9e2abe4479345df5fee5bd9b89066c2c40849256f49ab809f6fd1403a0392` |

## Run on Cardano Preview

From `packages/cardano`, create three separate Preview demo wallets, or supply dedicated demo keys through the variables in [the environment example](../../packages/cardano/.env.example).

```sh
npm run demo:preview -- init
```

The command creates the ignored local `.env` file and prints the public wallet addresses. Fund all three from the [Cardano testnet faucet](https://docs.cardano.org/cardano-testnets/tools/faucet/). The seller needs more than 25 tADA. The buyer and adjudicator need test ADA for fees and script collateral. The CLI defaults to Preview Koios and accepts an optional Preview Blockfrost project ID.

```sh
npm run demo:preview -- run
```

Each submitted transaction prints its ID and explorer link before the command waits for confirmation. To run individual steps or resume from an existing warranty, use `fund`, `open <warranty-id>`, `approve <warranty-id>`, `reject <warranty-id>`, `refund <warranty-id>`, or `state <warranty-id>`. The standalone Preview and emulator demos use fictional devices and synthetic claim commitments. The Preview demo creates a warranty with a 15-minute term.

### Look up paid or refunded warranties

Set `BLOCKFROST_PREVIEW_PROJECT_ID` in the local environment and run `npm run demo:preview -- state <warranty-id>`. The read-only command works with a warranty ID and needs no wallet keys. It returns the last escrow details, the terminal state and the payout output reference once Blockfrost has indexed a valid burn and matching receipt. The transaction remains discoverable after the recipient spends the payout. With only the default Koios provider, the command reports `NO_LIVE_ESCROW` when it cannot find a live state token.

## Validator and state

| Action | On-chain conditions |
| --- | --- |
| Fund | The seller signs and spends a wallet UTxO. Its output reference determines a unique token name. The script verifies the initial inline datum, the exact deposit and one state token. The three roles use distinct payment keys. |
| Open claim | The buyer signs within a finite interval that ends at or before expiry. The claim ID is derived from the consumed state output. The interval's upper bound and the immutable resolution window determine the deadline. |
| Reject | The adjudicator signs. The exact collateral, state token and warranty terms are carried forward into an active output. The decision redeemer includes the claim evidence commitment. |
| Approve | The adjudicator signs. The transaction burns the state token and pays exactly 25 tADA to the bound buyer. The payment includes a receipt with the warranty ID, claim ID and claim commitment. |
| Refund | The seller signs once the active warranty has expired. The transaction burns the state token and returns exactly 25 tADA to the seller with a refund receipt. |

Fees and transaction collateral for phase-two validation come from the acting wallet. The warranty collateral remains locked while a claim is open, even when the deadline passes. An unavailable adjudicator can leave a claim unresolved indefinitely.

## Integration handoff

- [The adapter API](../../packages/cardano/src/index.d.ts) accepts a Lucid instance and the [generated Aiken blueprint](plutus.json). An app can select a CIP-30 wallet on Lucid and prepare a transaction, then call `signAndSubmit` and poll `getTransactionStatus`. The connected wallet's payment key determines its role. When paying a known wallet, supply its receiving address to support both base and enterprise addresses.
- Use the observed passport's opaque UUID as `deviceId` and pass the synthetic eligibility status `DOCUMENTED` after checking it in the evidence service. Send the inspection commitment separately from the policy hash. The chain binds these fields to the escrow, and the integration is responsible for device eligibility.
- After a claim opens and is confirmed, use its on-chain `claimId`, the `warrantyId` and the passport ID when creating the [Member 2 evidence assignment](../../docs/cardano-claim-evidence.md). The server can call `getClaimEvidence` using its integration token and pass the verified export to `decideClaim`. The contract enforces the named adjudicator's signature. The source service verifies report authenticity off-chain.
- For server-side terminal history, pass `createBlockfrostSettlementHistory({ network, projectId })` to `createWarrantyAdapter` as `settlementHistory`. Keep the project ID in server-only configuration. `getWarrantyState` returns live or settled details, and `getSettlementReceipt` returns the verified payout alone. Live lists still follow the escrow token. The contract issues a unique token per funding event. A one-warranty-per-purchase rule needs an application registry.

The public transaction data includes opaque passport IDs, payment credentials, policy and evidence digests, amounts and timing. Keep device identifiers, reports, evidence salts, signing keys and integration tokens outside the on-chain data.
