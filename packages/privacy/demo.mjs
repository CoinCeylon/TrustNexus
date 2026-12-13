import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { deployContract, submitCallTx } from "@midnightntwrk/midnight-js-contracts";
import { httpClientProofProvider } from "@midnightntwrk/midnight-js-http-client-proof-provider";
import { indexerPublicDataProvider } from "@midnightntwrk/midnight-js-indexer-public-data-provider";
import { NodeZkConfigProvider } from "@midnightntwrk/midnight-js-node-zk-config-provider";
import { LedgerParameters } from "@midnightntwrk/midnight-js-protocol/v9";
import { ContractState } from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import { FluentWalletBuilder, inMemoryPrivateStateProvider, MidnightWalletProvider, syncWallet } from "@midnightntwrk/testkit-js";
import pino from "pino";
import { filter, firstValueFrom, timeout } from "rxjs";
import { WebSocket } from "ws";
import { ledger } from "./dist/battery/contract/index.js";
import {
  BATTERY_POLICY_HASH, batteryArtifactsPath, batteryCommitment, compiledBatteryContract as compiledContract,
  createBatteryProofAdapter,
} from "./adapter.mjs";

globalThis.WebSocket = WebSocket;

const environment = {
  networkId: "undeployed",
  walletNetworkId: "undeployed",
  indexer: "http://127.0.0.1:8088/api/v4/graphql",
  indexerWS: "ws://127.0.0.1:8088/api/v4/graphql/ws",
  node: "http://127.0.0.1:9944",
  nodeWS: "ws://127.0.0.1:9944",
  proofServer: "http://127.0.0.1:6300",
  faucet: "",
};
const logger = pino({ level: "warn" });

// Public genesis test seed funded by the local devnet image.
const localSeed = "1".padStart(64, "0");
const { wallet, seeds, keystore } = await FluentWalletBuilder.forEnvironment(environment)
  .withDustOptions({
    ledgerParams: LedgerParameters.initialParameters(),
    additionalFeeOverhead: 1_000n,
    feeBlocksMargin: 5,
  })
  .withSeed(localSeed)
  .buildWithoutStarting();
const walletProvider = await MidnightWalletProvider.withWallet(logger, environment, wallet, seeds, keystore);

async function run() {
  await walletProvider.start(false);
  await syncWallet(wallet, 1_000, 120_000);
  await firstValueFrom(wallet.state().pipe(
    filter((state) => state.dust.availableCoins.length > 0),
    timeout({ first: 120_000 }),
  ));
  console.log("Local wallet is funded and synced");

  const zkConfigProvider = new NodeZkConfigProvider(batteryArtifactsPath);
  const providers = {
    privateStateProvider: inMemoryPrivateStateProvider(),
    publicDataProvider: indexerPublicDataProvider(environment.indexer, environment.indexerWS),
    zkConfigProvider,
    proofProvider: httpClientProofProvider(environment.proofServer, zkConfigProvider),
    walletProvider,
    midnightProvider: walletProvider,
    config: { networkId: environment.networkId, ttlSeconds: 3600 },
  };

  async function deployReading(reading, salt) {
    const commitment = batteryCommitment(reading, salt);
    const deployed = await deployContract(providers, {
      compiledContract, args: [Uint8Array.from(Buffer.from(commitment, "hex"))],
    });
    const { contractAddress, txId } = deployed.deployTxData.public;
    const state = await readLedger(contractAddress);
    assert.equal(Buffer.from(state.reportCommitment).toString("hex"), commitment);
    assert.equal(state.eligibilityProven, false);
    return { contractAddress, commitment, deployTxId: txId };
  }

  async function readLedger(address) {
    const state = await providers.publicDataProvider.queryContractState(address);
    assert.ok(state, "Indexer did not return the contract state");
    return ledger(state.contractState.deserialize({ v9: ContractState }).data);
  }

  function prove(address, reading, salt) {
    return submitCallTx(providers, {
      compiledContract, contractAddress: address,
      circuitId: "proveEligibility", args: [reading, salt],
    });
  }

  const salt = randomBytes(32);
  const eligible = await deployReading(80, salt);
  const { contractAddress: eligibleAddress, commitment } = eligible;
  await assert.rejects(() => prove(eligibleAddress, 81n, salt), /Battery report commitment mismatch/);
  const changedSalt = Uint8Array.from(salt);
  changedSalt[0] ^= 1;
  await assert.rejects(() => prove(eligibleAddress, 80n, changedSalt), /Battery report commitment mismatch/);
  assert.equal((await readLedger(eligibleAddress)).eligibilityProven, false);
  console.log("PASS: changed reading and salt were rejected");

  const config = { publicDataProvider: providers.publicDataProvider, trustedReports: [eligible] };
  const prover = createBatteryProofAdapter({ ...config, provingProviders: providers });
  const verifier = createBatteryProofAdapter(config);
  const proofRef = await prover.proveEligibility({
    contractAddress: eligibleAddress, batteryPercent: 80, salt,
  }, BATTERY_POLICY_HASH);
  assert.equal((await readLedger(eligibleAddress)).eligibilityProven, true);
  assert.equal(await verifier.verifyProof(proofRef, commitment, BATTERY_POLICY_HASH), true);
  assert.equal(await verifier.verifyProof(proofRef, "00".repeat(32), BATTERY_POLICY_HASH), false);
  assert.equal(await verifier.verifyProof(proofRef, commitment, "00".repeat(32)), false);
  assert.equal(await verifier.verifyProof(
    { ...proofRef, txId: eligible.deployTxId }, commitment, BATTERY_POLICY_HASH,
  ), false);
  assert.equal(await createBatteryProofAdapter({ ...config, trustedReports: [] })
    .verifyProof(proofRef, commitment, BATTERY_POLICY_HASH), false);
  console.log("PASS: adapter verified the confirmed proof and rejected mismatched references", {
    ...proofRef, commitment, policyHash: BATTERY_POLICY_HASH,
  });

  const belowSalt = randomBytes(32);
  const { contractAddress: belowAddress } = await deployReading(79, belowSalt);
  await assert.rejects(() => prove(belowAddress, 79n, belowSalt), /Battery reading must be between 80 and 100/);
  assert.equal((await readLedger(belowAddress)).eligibilityProven, false);
  console.log("PASS: a matching commitment to a below-threshold reading was rejected");
}

try {
  await run();
} finally {
  await walletProvider.stop();
}
