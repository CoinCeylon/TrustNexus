import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Constr, Data } from "@lucid-evolution/lucid";
import { makeEmulator } from "../demo/emulator-setup.js";
import { adapter, demoTerms, syntheticEvidence } from "../demo/scenario.js";
import { constructor, inline } from "../src/data.js";
import { createBlockfrostSettlementHistory, getTransactionStatus, signAndSubmit } from "../src/index.js";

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
  const [spentEscrow] = await buyer.utxosAtWithUnit(
    buyerAdapter.scriptAddress, buyerAdapter.policyId + warrantyId,
  );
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

  const reads = adapter(buyer, {
    network: "Custom",
    async getBurn(unit) {
      if (unit !== buyerAdapter.policyId + warrantyId) return null;
      return { txHash: paid.txHash, inputs: [spentEscrow], outputs };
    },
  });
  const details = await reads.getWarrantyState(warrantyId);
  assert.equal(details.warranty.state, "PAID");
  assert.equal(details.warranty.txHash, paid.txHash);
  assert.equal(details.settlement.recipientAddress, buyerAddress);
  assert.equal(details.settlement.claimEvidenceCommitment, evidence.commitmentHex);
  assert.equal(details.claims[0].status, "APPROVED");
  assert.equal(details.claims[0].decisionTxHash, paid.txHash);

  const transfer = await buyer.newTx().collectFrom([payment])
    .pay.ToAddress(buyerAddress, { lovelace: 2_000_000n }).complete();
  await env.submit(buyer, { transaction: transfer });
  assert.equal((await buyer.utxosAt(buyerAddress)).some(
    (utxo) => utxo.txHash === payment.txHash && utxo.outputIndex === payment.outputIndex,
  ), false);
  assert.deepEqual(await reads.getSettlementReceipt(warrantyId), details.settlement);
  assert.equal(await reads.getWarrantyState("00".repeat(32)), null);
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

  const reads = adapter(seller, {
    network: "Custom",
    getBurn: async () => ({ txHash: result.txHash, inputs: [utxo], outputs: [payment] }),
  });
  const details = await reads.getWarrantyState(warrantyId);
  assert.equal(details.warranty.state, "REFUNDED");
  assert.deepEqual(details.claims, []);
  assert.deepEqual(details.settlement, {
    state: "REFUNDED", warrantyId, txHash: result.txHash, outputIndex: payment.outputIndex,
    recipientAddress: sellerAddress, collateralLovelace: "25000000",
  });

  const incompleteHistory = adapter(seller, {
    network: "Custom",
    getBurn: async () => ({ txHash: result.txHash, inputs: [], outputs: [payment] }),
  });
  await assert.rejects(incompleteHistory.getSettlementReceipt(warrantyId), /spent warranty token/);
  assert.throws(() => adapter(seller, { network: "Preview", getBurn: async () => null }), /same Cardano network/);
});

test("settlement history reads the successful burn and separates ordinary inputs from references", async (t) => {
  const unit = "ab".repeat(60);
  const burn = "cd".repeat(32);
  const previous = "ef".repeat(32);
  const row = {
    address: "unused-address-for-transport-test",
    output_index: 0,
    amount: [{ unit: "lovelace", quantity: "25000000" }],
    inline_datum: constructor(1, "ab".repeat(32)),
  };
  const api = "https://cardano-preview.blockfrost.io/api/v0";
  const validTxPath = `${api}/txs/${burn}`;
  const historyPath = `${api}/assets/${unit}/history?order=desc&count=1`;
  const paths = [];
  let validContract = true;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    paths.push(url);
    assert.equal(options.headers.project_id, "preview-test-project-id");
    if (url === historyPath) {
      return Response.json([{ tx_hash: burn, action: "burned", amount: "1" }]);
    }
    if (url === validTxPath) return Response.json({ hash: burn, valid_contract: validContract });
    if (url === `${validTxPath}/utxos`) {
      const input = { ...row, tx_hash: previous };
      return Response.json({
        hash: burn,
        inputs: [input, { ...input, reference: true }, { ...input, collateral: true }],
        outputs: [row, { ...row, collateral: true }],
      });
    }
    return Response.json({}, { status: 404 });
  });

  const history = createBlockfrostSettlementHistory({ network: "Preview", projectId: "preview-test-project-id" });
  const result = await history.getBurn(unit);
  assert.equal(result.inputs.length, 1);
  assert.equal(result.inputs[0].txHash, previous);
  assert.equal(result.outputs.length, 1);
  assert.equal(result.outputs[0].txHash, burn);
  assert.equal(result.outputs[0].assets.lovelace, 25_000_000n);
  assert.deepEqual(new Set(paths), new Set([historyPath, validTxPath, `${validTxPath}/utxos`]));
  assert.equal(await history.getBurn("01".repeat(60)), null);
  validContract = false;
  await assert.rejects(history.getBurn(unit), /did not confirm a valid warranty settlement/);
});
