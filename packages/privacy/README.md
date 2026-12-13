# TrustNexus Midnight battery proof

This local devnet demo proves that a synthetic battery reading is between 80% and 100%. Every deployment seals one report commitment and uses the same threshold. The circuit checks that the private reading and salt open that commitment before setting a public eligibility flag. The demo client generates a fresh 32-byte salt for each report and keeps its witnesses in memory.

The verifier must get the contract address from a trusted demo inspector. Anyone can deploy their own instance, so accepting an arbitrary address would allow self-attested readings. The separate Midnight commitment has its own format. The Evidence API, Cardano settlement and frontend are outside this demo.

The [M3 handoff](HANDOFF.md) explains how to call the adapter from the web app's server and check a proof reference.

## Run locally

Use Node.js 22 or 24, Docker Compose, and Compact 0.37.0. On Windows, [install Compact in Ubuntu WSL](https://docs.midnight.network/guides/windows-compact-setup). The compiler emits portable JavaScript and proof artifacts, so you can compile in WSL and run the demo with Node on Windows against the same checkout.

Start the [Midnight proof server](https://docs.midnight.network/guides/run-proof-server) if it is not already answering at `http://127.0.0.1:6300/version`.

```sh
docker run -d --name trustnexus-midnight-proof -p 127.0.0.1:6300:6300 midnightntwrk/proof-server:9.0.2
```

From the repository root:

```sh
docker compose -f packages/privacy/compose.yml up -d --wait
npm --prefix packages/privacy ci
npm --prefix packages/privacy run compile
npm --prefix packages/privacy run demo
```

Run the compile command from the shell with Compact on its PATH, or run `compact compile contracts/midnight/battery.compact packages/privacy/dist/battery` directly there. The demo uses the public genesis wallet on the local network. It waits for spendable DUST, deploys two contracts, and prints the accepted proof transaction ID. The other cases check that a changed reading or salt fails to open the original commitment and that an honestly committed 79% reading fails the threshold.

Stop the node and indexer with `docker compose -f packages/privacy/compose.yml stop`. Stop the separately started proof server with `docker stop trustnexus-midnight-proof`.

## Verified local run

On 13 December 2026, Compact 0.37.0 compiled the circuit and Node.js 24.24.0 ran the demo against the local Midnight devnet and proof server 9.0.2. The 80% case produced a confirmed proof transaction and the indexer reported `eligibilityProven = true`. Changing the reading or salt under that commitment failed before submission. A separate commitment opened correctly at 79% and failed the threshold check. Both rejection paths left the relevant eligibility flag unset.

| Local devnet record | ID |
| --- | --- |
| Eligible contract address | `1c4cebdd8b01c7191c76666619ffb433f31710b90bd1611461863f55632f8da6` |
| Confirmed proof transaction | `00801eaa379dbc7d5eaed1065667e0fc0a06faa1433ec26fded56db89ef0d36fec` |
