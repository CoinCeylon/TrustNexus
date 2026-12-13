import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { Blockfrost, CML, Koios, Lucid, credentialToAddress, generatePrivateKey,
  keyHashToCredential } from "@lucid-evolution/lucid";
import { createBlockfrostSettlementHistory, signAndSubmit } from "../src/index.js";
import { adapter, confirm, demoTerms, runPayout, syntheticEvidence } from "./scenario.js";

const roles = ["seller", "buyer", "adjudicator"];
const envName = (role) => `CARDANO_${role.toUpperCase()}_KEY`;

function printAddresses(keys) {
  const addresses = roles.map((role) => {
    const hash = CML.PrivateKey.from_bech32(keys[role]).to_public().hash().to_hex();
    return [role, credentialToAddress("Preview", keyHashToCredential(hash))];
  });
  console.log(JSON.stringify(Object.fromEntries(addresses), null, 2));
}

function printResult({ resultingState, warrantyId, claimId, txHash, state }) {
  console.log(JSON.stringify({
    state, resultingState, warrantyId, claimId, txHash,
    explorer: `https://preview.cardanoscan.io/transaction/${txHash}`,
  }));
}

async function run(action, warrantyId) {
  if (action === "init") {
    const keys = Object.fromEntries(roles.map((role) => [role, generatePrivateKey()]));
    const env = roles.map((role) => `${envName(role)}=${keys[role]}\n`).join("");
    writeFileSync(".env", env, { encoding: "utf8", mode: 0o600, flag: "wx" });
    console.log("Created the local Preview demo wallet file");
    printAddresses(keys);
    return;
  }
  if (!["addresses", "run", "fund", "open", "approve", "reject", "refund", "state"].includes(action)) {
    throw new Error("Choose init, addresses, run, fund, open, approve, reject, refund, or state");
  }
  if (["open", "approve", "reject", "refund", "state"].includes(action) && !warrantyId) {
    throw new Error(`Supply the warranty ID for ${action}`);
  }

  const { provider, settlementHistory } = previewProvider();
  if (action === "state") {
    const lucid = await Lucid(provider, "Preview");
    const client = adapter(lucid, settlementHistory);
    const record = await client.getWarrantyState(warrantyId);
    const result = !record && !settlementHistory ? {
      warrantyId, state: "NO_LIVE_ESCROW",
      next: "Set BLOCKFROST_PREVIEW_PROJECT_ID to look up confirmed settlements",
    } : record;
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const keys = Object.fromEntries(roles.map((role) => [role, process.env[envName(role)]]));
  if (Object.values(keys).some((key) => !key)) {
    throw new Error("Configure three dedicated Preview keys or run the init command");
  }
  if (action === "addresses") {
    printAddresses(keys);
    return;
  }
  const context = Object.fromEntries(await Promise.all(roles.map(async (role) => {
    const lucid = await Lucid(provider, "Preview");
    lucid.selectWallet.fromPrivateKey(keys[role]);
    return [role, lucid];
  })));
  const { seller, buyer, adjudicator } = context;
  const client = adapter(seller);
  const clock = (lucid) => lucid.slotToUnixTime(lucid.currentSlot());

  if (action === "run" || action === "fund") {
    const terms = await demoTerms(context, clock(seller) + 900_000, randomUUID());
    if (action === "run") {
      await runPayout(context, terms, printResult, printResult);
      return;
    }
    await submit(seller, client.fundWarranty(terms));
    return;
  }
  if (action === "open") {
    await submit(buyer, adapter(buyer).openClaim({ warrantyId }));
    return;
  }
  if (action === "refund") {
    await submit(seller, client.refundWarranty({ warrantyId }));
    return;
  }

  const record = await client.getWarrantyState(warrantyId);
  if (!record?.claims.length) throw new Error("The warranty has no open claim");
  const { warranty, claims: [claim] } = record;
  await submit(adjudicator, adapter(adjudicator).decideClaim({
    warrantyId, claimId: claim.claimId, decision: action.toUpperCase(),
    evidence: syntheticEvidence(warranty, claim, clock(adjudicator)),
  }));
}

function previewProvider() {
  const projectId = process.env.BLOCKFROST_PREVIEW_PROJECT_ID?.trim();
  if (projectId) {
    return {
      provider: new Blockfrost("https://cardano-preview.blockfrost.io/api/v0", projectId),
      settlementHistory: createBlockfrostSettlementHistory({ network: "Preview", projectId }),
    };
  }
  return { provider: new Koios("https://preview.koios.rest/api/v1") };
}

async function submit(lucid, prepared) {
  const submission = await signAndSubmit(await prepared);
  printResult(submission);
  printResult(await confirm(lucid, submission));
}

await run(...process.argv.slice(2));
