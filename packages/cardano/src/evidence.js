import { checkHex } from "./data.js";

// Call this from a trusted server. The integration token grants access to the private export route.
export async function getClaimEvidence({ baseUrl, token, claimId, evidenceId, signal }) {
  if (!token || !claimId || !evidenceId) throw new Error("Missing evidence export configuration");
  const path = `/v1/claims/${encodeURIComponent(claimId)}/evidence/${encodeURIComponent(evidenceId)}`;
  const response = await fetch(new URL(path, baseUrl), {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    signal,
  });
  if (!response.ok) throw new Error(`Claim evidence export failed (HTTP ${response.status})`);
  const result = await response.json();
  if (result.claimId !== claimId || result.evidenceId !== evidenceId) {
    throw new Error("The evidence service returned an unrelated claim or evidence ID");
  }
  return result;
}

export function checkClaimEvidence(evidence, warranty, claim) {
  if (evidence?.commitmentVersion !== 1 || evidence.simulated !== true ||
      evidence.warrantyId !== warranty.warrantyId || evidence.claimId !== claim.claimId ||
      evidence.passportId !== warranty.deviceId ||
      typeof evidence.evidenceId !== "string" || evidence.evidenceId.length === 0 ||
      !Number.isSafeInteger(evidence.verifiedAtMs) || evidence.verifiedAtMs <= 0) {
    throw new Error("Expected a verified synthetic evidence export for this warranty and open claim");
  }
  checkHex(evidence.commitmentHex, 32, "Claim evidence commitment");
  return evidence.commitmentHex;
}
