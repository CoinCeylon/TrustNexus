import { Constr, Data, datumToHash, fromText, toText } from "@lucid-evolution/lucid";

export const collateral = 25_000_000n;
export const maxResolutionWindowMs = 604_800_000;

const passportPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function checkHex(value, bytes, label) {
  if (typeof value !== "string" || value.length !== bytes * 2 || /[^a-f0-9]/.test(value)) {
    throw new Error(`${label} must be ${bytes} bytes of lowercase hex`);
  }
}

export function checkPassport(value) {
  if (typeof value !== "string" || !passportPattern.test(value)) {
    throw new Error("Device ID must be an opaque lowercase UUID");
  }
}

export function constructor(index, ...fields) {
  return Data.to(new Constr(index, fields));
}

export function referenceData({ txHash, outputIndex }) {
  return new Constr(0, [txHash, BigInt(outputIndex)]);
}

export function referenceId(reference) {
  return datumToHash(Data.to(referenceData(reference)));
}

export function encodeWarranty(terms, claim) {
  return constructor(
    0, terms.warrantyId, fromText(terms.deviceId), terms.sellerPkh, terms.buyerPkh,
    terms.inspectorPkh, terms.policyHash, terms.evidenceCommitment,
    BigInt(terms.expiryMs), BigInt(terms.resolutionWindowMs),
    claim ? new Constr(1, [claim.claimId, BigInt(claim.openedAt), BigInt(claim.resolutionDeadlineMs)])
      : new Constr(0, []),
  );
}

export function decodeWarranty(datum) {
  const { index, fields } = Data.from(datum);
  if (index !== 0 || fields?.length !== 10) throw new Error("Invalid warranty datum");
  const [warrantyId, passport, sellerPkh, buyerPkh, inspectorPkh, policyHash,
    evidenceCommitment, expiry, resolutionWindow, state] = fields;
  if (!(state instanceof Constr) ||
      !((state.index === 0 && state.fields.length === 0) ||
        (state.index === 1 && state.fields.length === 3))) {
    throw new Error("Invalid warranty state");
  }
  const deviceId = toText(passport);
  const expiryMs = Number(expiry);
  const resolutionWindowMs = Number(resolutionWindow);
  const warranty = {
    warrantyId, deviceId, sellerPkh, buyerPkh, inspectorPkh, policyHash,
    evidenceCommitment, expiryMs, resolutionWindowMs,
    collateralLovelace: collateral.toString(),
    state: state.index === 0 ? "ACTIVE" : "CLAIM_OPEN",
  };
  const claim = state.index === 0 ? undefined : {
    warrantyId, claimId: state.fields[0], openedAt: Number(state.fields[1]),
    resolutionDeadlineMs: Number(state.fields[2]), status: "OPEN",
  };
  return { warranty, claim };
}

export function decodeReceipt(datum) {
  if (!datum) return null;
  try {
    const { index, fields } = Data.from(datum);
    if (index === 1 && fields?.length === 1) {
      const [warrantyId] = fields;
      checkHex(warrantyId, 32, "Warranty ID");
      return { state: "REFUNDED", warrantyId };
    }
    if (index === 0 && fields?.length === 3) {
      const [warrantyId, claimId, claimEvidenceCommitment] = fields;
      checkHex(warrantyId, 32, "Warranty ID");
      checkHex(claimId, 32, "Claim ID");
      checkHex(claimEvidenceCommitment, 32, "Claim evidence commitment");
      return { state: "PAID", warrantyId, claimId, claimEvidenceCommitment };
    }
    return null;
  } catch {
    return null;
  }
}

export function inline(value) {
  return { kind: "inline", value };
}
