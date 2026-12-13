import {
  credentialToAddress, getAddressDetails, keyHashToCredential, networkToId,
  paymentCredentialOf, validatorToAddress, validatorToScriptHash,
} from "@lucid-evolution/lucid";
import {
  checkHex, checkPassport, collateral, constructor, decodeWarranty, encodeWarranty,
  inline, maxResolutionWindowMs, referenceData, referenceId,
} from "./data.js";
import { checkClaimEvidence } from "./evidence.js";
import { findPayoutReceipt } from "./settlement.js";

export { getClaimEvidence } from "./evidence.js";
export { createBlockfrostSettlementHistory } from "./settlement.js";

const validityMs = 120_000;

/**
 * Create a testnet warranty adapter with an injected Lucid provider and signer.
 * Load the compiled Aiken blueprint and select a CIP-30 wallet on Lucid before building.
 */
export function createWarrantyAdapter({ lucid, blueprint, settlementHistory }) {
  const { network } = lucid.config();
  if (!["Preview", "Preprod", "Custom"].includes(network)) {
    throw new Error("Use Cardano Preview, Preprod, or a local Cardano network");
  }
  if (settlementHistory && settlementHistory.network !== network) {
    throw new Error("Settlement history must use the same Cardano network as the warranty adapter");
  }

  const spend = blueprint.validators.find(({ title }) => title === "warranty.escrow.spend");
  const mint = blueprint.validators.find(({ title }) => title === "warranty.escrow.mint");
  if (!spend || mint?.compiledCode !== spend.compiledCode || mint?.hash !== spend.hash) {
    throw new Error("Expected the TrustNexus Aiken escrow blueprint");
  }
  const script = { type: "PlutusV3", script: spend.compiledCode };
  const policyId = validatorToScriptHash(script);
  if (policyId !== spend.hash) throw new Error("The warranty blueprint script hash does not match");
  const scriptAddress = validatorToAddress(network, script);

  const unit = (warrantyId) => policyId + warrantyId;
  const lock = (warrantyId) => ({ lovelace: collateral, [unit(warrantyId)]: 1n });
  const fromSlot = (slot) => lucid.slotToUnixTime(slot);
  const currentTime = () => fromSlot(lucid.currentSlot());

  function validityBefore(expiryMs) {
    const from = currentTime();
    const until = fromSlot(lucid.unixTimeToSlot(Math.min(expiryMs, from + validityMs)));
    if (until <= from) throw new Error("Warranty has expired or has no full slot before expiry");
    return { from, until };
  }

  async function requireWallet(key, role) {
    const wallet = lucid.wallet();
    if (!wallet) throw new Error(`Connect the ${role} wallet first`);
    const credential = paymentCredentialOf(await wallet.address());
    if (credential.type !== "Key" || credential.hash !== key) {
      throw new Error(`Connect the named ${role} wallet`);
    }
    return wallet;
  }

  function fromUtxo(utxo, warrantyId) {
    if (utxo.address !== scriptAddress || !utxo.datum || utxo.scriptRef ||
        utxo.assets[unit(warrantyId)] !== 1n || utxo.assets.lovelace !== collateral ||
        Object.keys(utxo.assets).length !== 2) {
      throw new Error("Invalid warranty escrow output");
    }
    const { warranty, claim } = decodeWarranty(utxo.datum);
    if (warranty.warrantyId !== warrantyId) throw new Error("Warranty datum does not match its token");
    const txHash = utxo.txHash;
    return {
      warranty: { ...warranty, txHash, utxoRef: `${txHash}#${utxo.outputIndex}` },
      claims: claim ? [{ ...claim, overdue: currentTime() >= claim.resolutionDeadlineMs }] : [],
    };
  }

  async function findWarranty(warrantyId) {
    checkHex(warrantyId, 32, "Warranty ID");
    const outputs = await lucid.utxosAtWithUnit(scriptAddress, unit(warrantyId));
    if (outputs.length === 0) return null;
    if (outputs.length !== 1) throw new Error("Expected exactly one warranty escrow output");
    const [utxo] = outputs;
    return { utxo, ...fromUtxo(utxo, warrantyId) };
  }

  async function requireWarranty(warrantyId, state) {
    const record = await findWarranty(warrantyId);
    if (!record || record.warranty.state !== state) throw new Error(`Warranty must be ${state}`);
    return record;
  }

  function spendFrom(utxo, redeemer, signer) {
    return lucid.newTx().collectFrom([utxo], redeemer).attach.SpendingValidator(script)
      .addSignerKey(signer);
  }

  function burn(tx, warrantyId) {
    return tx.mintAssets({ [unit(warrantyId)]: -1n }, constructor(1, warrantyId))
      .attach.MintingPolicy(script);
  }

  function payoutAddress(key, preferredAddress) {
    if (preferredAddress) {
      const { paymentCredential, networkId } = getAddressDetails(preferredAddress);
      if (paymentCredential?.type !== "Key" || paymentCredential.hash !== key ||
          networkId !== networkToId(network)) {
        throw new Error("Payout address must belong to the named recipient");
      }
      return preferredAddress;
    }
    return credentialToAddress(network, keyHashToCredential(key));
  }

  async function fundWarranty(terms) {
    checkPassport(terms.deviceId);
    if (terms.complianceStatus !== "DOCUMENTED") {
      throw new Error("Demo warranty funding requires a documented synthetic passport");
    }
    for (const role of ["sellerPkh", "buyerPkh", "inspectorPkh"]) checkHex(terms[role], 28, role);
    if (new Set([terms.sellerPkh, terms.buyerPkh, terms.inspectorPkh]).size !== 3) {
      throw new Error("Seller, buyer and adjudicator must use distinct payment keys");
    }
    checkHex(terms.policyHash, 32, "Policy hash");
    checkHex(terms.evidenceCommitment, 32, "Inspection evidence commitment");
    if (terms.collateralLovelace !== collateral.toString() ||
        !Number.isSafeInteger(terms.expiryMs) ||
        !Number.isSafeInteger(terms.resolutionWindowMs) || terms.resolutionWindowMs < 1 ||
        terms.resolutionWindowMs > maxResolutionWindowMs) {
      throw new Error("Invalid expiry, resolution window, or fixed demo collateral");
    }

    const wallet = await requireWallet(terms.sellerPkh, "seller");
    const seed = (await wallet.getUtxos()).find((utxo) => {
      const credential = paymentCredentialOf(utxo.address);
      return !utxo.scriptRef && credential.type === "Key" && credential.hash === terms.sellerPkh;
    });
    if (!seed) throw new Error("The named seller needs a funded spendable wallet output");
    const { from, until } = validityBefore(terms.expiryMs);
    const warrantyId = referenceId(seed);
    const transaction = await lucid.newTx().collectFrom([seed])
      .mintAssets({ [unit(warrantyId)]: 1n }, constructor(0, referenceData(seed)))
      .attach.MintingPolicy(script)
      .pay.ToContract(scriptAddress, inline(encodeWarranty({ ...terms, warrantyId })), lock(warrantyId))
      .addSignerKey(terms.sellerPkh).validFrom(from).validTo(until).complete();
    return { transaction, warrantyId, resultingState: "ACTIVE" };
  }

  async function openClaim({ warrantyId }) {
    const { utxo, warranty } = await requireWarranty(warrantyId, "ACTIVE");
    await requireWallet(warranty.buyerPkh, "buyer");
    const { from, until } = validityBefore(warranty.expiryMs);
    const claim = {
      claimId: referenceId(utxo),
      openedAt: until,
      resolutionDeadlineMs: until + warranty.resolutionWindowMs,
    };
    const transaction = await spendFrom(utxo, constructor(0), warranty.buyerPkh)
      .pay.ToContract(scriptAddress, inline(encodeWarranty(warranty, claim)), lock(warrantyId))
      .validFrom(from).validTo(until).complete();
    return { transaction, warrantyId, claimId: claim.claimId, resultingState: "CLAIM_OPEN" };
  }

  async function decideClaim({ warrantyId, claimId, decision, evidence, recipientAddress }) {
    const { utxo, warranty, claims: [claim] } = await requireWarranty(warrantyId, "CLAIM_OPEN");
    if (claimId !== claim.claimId) throw new Error("Only the current claim can be decided");
    await requireWallet(warranty.inspectorPkh, "adjudicator");
    const commitment = checkClaimEvidence(evidence, warranty, claim);

    if (decision === "APPROVE") {
      const tx = spendFrom(utxo, constructor(1, commitment), warranty.inspectorPkh);
      const transaction = await burn(tx, warrantyId).pay.ToAddressWithData(
        payoutAddress(warranty.buyerPkh, recipientAddress),
        inline(constructor(0, warrantyId, claimId, commitment)), { lovelace: collateral },
      ).complete();
      return { transaction, warrantyId, claimId, resultingState: "PAID" };
    }
    if (decision !== "REJECT") throw new Error("Decision must be APPROVE or REJECT");
    const transaction = await spendFrom(utxo, constructor(2, commitment), warranty.inspectorPkh)
      .pay.ToContract(scriptAddress, inline(encodeWarranty(warranty)), lock(warrantyId))
      .complete();
    return { transaction, warrantyId, claimId, resultingState: "ACTIVE" };
  }

  async function refundWarranty({ warrantyId, recipientAddress }) {
    const { utxo, warranty } = await requireWarranty(warrantyId, "ACTIVE");
    await requireWallet(warranty.sellerPkh, "seller");
    const from = currentTime();
    if (from < warranty.expiryMs) throw new Error("Seller refund is available at or after warranty expiry");
    const tx = spendFrom(utxo, constructor(3), warranty.sellerPkh).validFrom(from);
    const transaction = await burn(tx, warrantyId).pay.ToAddressWithData(
      payoutAddress(warranty.sellerPkh, recipientAddress),
      inline(constructor(1, warrantyId)), { lovelace: collateral },
    ).complete();
    return { transaction, warrantyId, resultingState: "REFUNDED" };
  }

  async function getWarrantyState(warrantyId) {
    const record = await findWarranty(warrantyId);
    if (record) return { warranty: record.warranty, claims: record.claims };
    return settlementHistory ? findSettlement(warrantyId) : null;
  }

  async function findSettlement(warrantyId) {
    const stateAsset = unit(warrantyId);
    const burn = await settlementHistory.getBurn(stateAsset);
    if (!burn) return null;
    checkHex(burn.txHash, 32, "Settlement transaction hash");
    const inputs = burn.inputs.filter((utxo) =>
      utxo.address === scriptAddress && utxo.assets[stateAsset] === 1n,
    );
    if (inputs.length !== 1 || burn.outputs.some((utxo) => utxo.assets[stateAsset] !== undefined)) {
      throw new Error("Settlement transaction is missing the spent warranty token");
    }
    const [escrow] = inputs;
    const { warranty, claims: [claim] } = fromUtxo(escrow, warrantyId);
    const settlement = findPayoutReceipt(
      burn.outputs.filter((utxo) => utxo.txHash === burn.txHash), warranty, claim,
    );
    const claims = claim ? [{
      warrantyId,
      claimId: claim.claimId,
      openedAt: claim.openedAt,
      resolutionDeadlineMs: claim.resolutionDeadlineMs,
      status: "APPROVED",
      decisionTxHash: burn.txHash,
    }] : [];
    return {
      warranty: { ...warranty, state: settlement.state, txHash: burn.txHash },
      claims,
      settlement,
    };
  }

  async function getSettlementReceipt(warrantyId) {
    checkHex(warrantyId, 32, "Warranty ID");
    if (!settlementHistory) throw new Error("Settlement history is not configured");
    return (await findSettlement(warrantyId))?.settlement ?? null;
  }

  async function listRecords() {
    const outputs = await lucid.utxosAtWithPolicy(scriptAddress, policyId);
    return outputs.map((utxo) => {
      const [stateUnit] = Object.keys(utxo.assets).filter((asset) => asset.startsWith(policyId));
      return fromUtxo(utxo, stateUnit.slice(policyId.length));
    });
  }

  return {
    policyId, scriptAddress, fundWarranty, openClaim, decideClaim, refundWarranty,
    getWarrantyState, getSettlementReceipt,
    listWarranties: async () => (await listRecords()).map(({ warranty }) => warranty),
    listClaims: async () => (await listRecords()).flatMap(({ claims }) => claims),
  };
}

export async function signAndSubmit({ transaction, ...details }) {
  const signed = await transaction.sign.withWallet().complete();
  const txHash = await signed.submit();
  return { ...details, txHash, state: "submitted" };
}

export async function getTransactionStatus(lucid, submission) {
  const status = await lucid.transactionStatus(submission.txHash);
  if (status.status === "confirmed") {
    return { ...submission, state: "confirmed", confirmation: status.confirmation };
  }
  if (status.status === "failed") {
    return { ...submission, state: "failed", error: String(status.reason ?? "Ledger rejection") };
  }
  return { ...submission, state: "submitted" };
}
