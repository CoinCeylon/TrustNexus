import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { paymentCredentialOf } from "@lucid-evolution/lucid";
import { createWarrantyAdapter, getTransactionStatus, signAndSubmit } from "../src/index.js";

const blueprint = JSON.parse(readFileSync(
  new URL("../../../contracts/cardano/plutus.json", import.meta.url), "utf8",
));

export function adapter(lucid, settlementHistory) {
  return createWarrantyAdapter({ lucid, blueprint, settlementHistory });
}

export async function demoTerms({ seller, buyer, adjudicator }, expiryMs, deviceId) {
  const paymentKey = async (lucid) => paymentCredentialOf(await lucid.wallet().address()).hash;
  return {
    deviceId,
    sellerPkh: await paymentKey(seller),
    buyerPkh: await paymentKey(buyer),
    inspectorPkh: await paymentKey(adjudicator),
    policyHash: createHash("sha256").update("trustnexus:demo:fixed-payout:power-failure:v1").digest("hex"),
    evidenceCommitment: createHash("sha256")
      .update(`trustnexus:demo:synthetic-inspection:${deviceId}`).digest("hex"),
    collateralLovelace: "25000000",
    complianceStatus: "DOCUMENTED",
    expiryMs,
    resolutionWindowMs: 60_000,
  };
}

// Standalone ledger demo input. Integrated clients should fetch their export from Member 2.
export function syntheticEvidence(warranty, claim, time) {
  const report = {
    claimId: claim.claimId,
    evidenceId: "demo-power-failure",
    faultCode: "POWER_FAILURE",
    observedAtMs: time,
    passportId: warranty.deviceId,
    saltHex: randomBytes(32).toString("hex"),
    warrantyId: warranty.warrantyId,
  };
  const commitmentHex = createHash("sha256").update("trustnexus.claim-evidence.v1\0")
    .update(JSON.stringify(report)).digest("hex");
  return {
    commitmentVersion: 1,
    warrantyId: report.warrantyId,
    claimId: report.claimId,
    passportId: report.passportId,
    evidenceId: report.evidenceId,
    commitmentHex,
    verifiedAtMs: time,
    simulated: true,
  };
}

export async function confirm(lucid, submission) {
  await lucid.awaitTxConfirmation(submission.txHash, { timeout: 180_000 });
  const result = await getTransactionStatus(lucid, submission);
  if (result.state !== "confirmed") throw new Error(`Transaction ${submission.txHash} is unconfirmed`);
  return result;
}

export async function runPayout({ seller, buyer, adjudicator }, terms, onConfirmed, beforeConfirm) {
  const sellerAdapter = adapter(seller);
  const buyerAdapter = adapter(buyer);
  const adjudicatorAdapter = adapter(adjudicator);

  async function submitStep(lucid, transaction) {
    const submission = await signAndSubmit(await transaction);
    await beforeConfirm?.(submission);
    const result = await confirm(lucid, submission);
    await onConfirmed(result);
    return result;
  }

  const { warrantyId } = await submitStep(seller, sellerAdapter.fundWarranty(terms));
  const recipientAddress = await buyer.wallet().address();
  await submitStep(buyer, buyerAdapter.openClaim({ warrantyId }));
  const { warranty, claims: [claim] } = await adjudicatorAdapter.getWarrantyState(warrantyId);
  const evidence = syntheticEvidence(warranty, claim, adjudicator.slotToUnixTime(adjudicator.currentSlot()));
  return submitStep(adjudicator, adjudicatorAdapter.decideClaim({
    warrantyId, claimId: claim.claimId, decision: "APPROVE", evidence, recipientAddress,
  }));
}
