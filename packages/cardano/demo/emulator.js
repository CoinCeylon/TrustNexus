import { randomUUID } from "node:crypto";
import { makeEmulator } from "./emulator-setup.js";
import { demoTerms, runPayout } from "./scenario.js";

const context = await makeEmulator();
const terms = await demoTerms(context, context.emulator.now() + 600_000, randomUUID());
console.log("Local Cardano ledger emulator with synthetic devices, evidence and test funds");
await runPayout(
  context, terms,
  ({ resultingState, txHash, warrantyId, claimId }) =>
    console.log(JSON.stringify({ resultingState, txHash, warrantyId, claimId })),
  () => context.emulator.awaitBlock(),
);
