import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Constr, Data } from "@lucid-evolution/lucid";
import { makeEmulator } from "../demo/emulator-setup.js";
import { adapter, demoTerms, syntheticEvidence } from "../demo/scenario.js";
import { constructor, inline } from "../src/data.js";
import { getTransactionStatus, signAndSubmit } from "../src/index.js";

const { validators } = JSON.parse(readFileSync(
  new URL("../../../contracts/cardano/plutus.json", import.meta.url), "utf8",
));
const code = validators.find(({ title }) => title === "warranty.escrow.spend").compiledCode;
const script = { type: "PlutusV3", script: code };

async function setup(expiryInMs = 600_000) {
  const { emulator, seller, buyer, adjudicator } = await makeEmulator();
  const sellerAdapter = adapter(seller);
  const buyerAdapter = adapter(buyer);
  const inspectorAdapter = adapter(adjudicator);
  const terms = await demoTerms({ seller, buyer, adjudicator }, emulator.now() + expiryInMs, randomUUID());
  const submit = async (lucid, prepared) => {
    const submission = await signAndSubmit(await prepared);
    assert.equal(submission.state, "submitted");
    assert.equal((await getTransactionStatus(lucid, submission)).state, "submitted");
    emulator.awaitBlock();
    const result = await getTransactionStatus(lucid, submission);
    assert.equal(result.state, "confirmed");
    return result;
  };
  const funded = await submit(seller, sellerAdapter.fundWarranty(terms));
  const { warrantyId } = funded;
  return {
    emulator, terms, seller, buyer, adjudicator, sellerAdapter, buyerAdapter, inspectorAdapter,
    warrantyId, submit,
    open: () => submit(buyer, buyerAdapter.openClaim({ warrantyId })),
    read: () => buyerAdapter.getWarrantyState(warrantyId),
  };
}

test("approval pays the buyer exactly 25 tADA, burns the state token, and needs only the adjudicator", async () => {
  const env = await setup();
  const { warrantyId, terms, sellerAdapter, buyerAdapter, inspectorAdapter, buyer, adjudicator } = env;
  assert.equal((await sellerAdapter.listWarranties())[0].warrantyId, warrantyId);
  await assert.rejects(sellerAdapter.openClaim({ warrantyId }), /named buyer/);
  const { claimId } = await env.open();
  const { warranty, claims: [claim] } = await env.read();
  assert.equal(warranty.state, "CLAIM_OPEN");
  assert.equal((await buyerAdapter.listClaims())[0].claimId, claimId);
  const evidence = syntheticEvidence(warranty, claim, env.emulator.now());
  const input = { warrantyId, claimId, decision: "APPROVE", evidence };
  await assert.rejects(sellerAdapter.decideClaim(input), /named adjudicator/);
  await assert.rejects(inspectorAdapter.decideClaim({
    ...input, evidence: { ...evidence, passportId: randomUUID() },
  }), /expected a verified synthetic evidence export/i);
  await assert.rejects(env.open(), /must be ACTIVE/);

  const buyerAddress = await buyer.wallet().address();
  const prepared = await inspectorAdapter.decideClaim({ ...input, recipientAddress: buyerAddress });
  const signers = prepared.transaction.toTransaction().body().required_signers();
  assert.equal(signers.len(), 1);
  assert.equal(signers.get(0).to_hex(), terms.inspectorPkh);
  const paid = await env.submit(adjudicator, prepared);

  const outputs = await buyer.utxosAt(buyerAddress);
  const [payment] = outputs.filter((utxo) => utxo.txHash === paid.txHash);
  assert.deepEqual(payment.assets, { lovelace: 25_000_000n });
  assert.deepEqual(Data.from(payment.datum), new Constr(0, [warrantyId, claimId, evidence.commitmentHex]));
  assert.equal(await env.read(), null);
  assert.deepEqual(await sellerAdapter.listWarranties(), []);
  await assert.rejects(inspectorAdapter.decideClaim(input), /must be CLAIM_OPEN/);
});

test("an overdue claim still blocks refund; rejection preserves collateral and permits a new claim", async () => {
  const env = await setup();
  const { warrantyId, sellerAdapter, inspectorAdapter, adjudicator } = env;
  const active = await env.read();
  const { claimId } = await env.open();
  env.emulator.awaitSlot(200);
  const { warranty, claims: [claim] } = await env.read();
  assert.equal(claim.overdue, true);
  assert.equal(claim.resolutionDeadlineMs - claim.openedAt, env.terms.resolutionWindowMs);
  await assert.rejects(sellerAdapter.refundWarranty({ warrantyId }), /must be ACTIVE/);
  const evidence = syntheticEvidence(warranty, claim, env.emulator.now());
  await env.submit(adjudicator, inspectorAdapter.decideClaim({
    warrantyId, claimId, decision: "REJECT", evidence,
  }));
  const reopened = await env.read();
  assert.equal(reopened.warranty.collateralLovelace, "25000000");
  assert.equal(reopened.warranty.policyHash, active.warranty.policyHash);
  assert.equal(reopened.warranty.expiryMs, active.warranty.expiryMs);
  assert.deepEqual(reopened.claims, []);
  const next = await env.open();
  assert.notEqual(next.claimId, claimId);
});

test("ledger rejects an early refund; after expiry the seller receives the full escrow", async () => {
  const { emulator, terms, seller, buyerAdapter, sellerAdapter, warrantyId, submit } = await setup(90_000);
  const sellerAddress = await seller.wallet().address();
  const unit = sellerAdapter.policyId + warrantyId;
  const [utxo] = await seller.utxosAtWithUnit(sellerAdapter.scriptAddress, unit);
  const early = seller.newTx().collectFrom([utxo], constructor(3))
    .attach.SpendingValidator(script).addSignerKey(terms.sellerPkh)
    .mintAssets({ [unit]: -1n }, constructor(1, warrantyId)).attach.MintingPolicy(script)
    .pay.ToAddressWithData(sellerAddress, inline(constructor(1, warrantyId)), { lovelace: 25_000_000n })
    .validFrom(emulator.now());
  await assert.rejects(early.complete(), /evaluat|validation|failure/i);
  assert.equal((await sellerAdapter.getWarrantyState(warrantyId)).warranty.state, "ACTIVE");

  emulator.awaitSlot(100);
  await assert.rejects(buyerAdapter.openClaim({ warrantyId }), /expired/);
  const result = await submit(seller, sellerAdapter.refundWarranty({ warrantyId, recipientAddress: sellerAddress }));
  const [payment] = (await seller.utxosAt(sellerAddress)).filter((utxo) => utxo.txHash === result.txHash && utxo.datum);
  assert.deepEqual(payment.assets, { lovelace: 25_000_000n });
  assert.deepEqual(Data.from(payment.datum), new Constr(1, [warrantyId]));
  assert.equal(await sellerAdapter.getWarrantyState(warrantyId), null);
});
