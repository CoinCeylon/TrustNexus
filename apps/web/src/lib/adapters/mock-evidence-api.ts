/**
 * Deterministic mock implementation of EvidenceApiClient for Phases 1–3.
 *
 * Uses shared mock-store state so Inspector, Retailer, Buyer, and Claims views
 * stay synchronized without introducing a backend or database.
 * Private fault intake descriptions remain strictly inside the private claim
 * evidence store and are NEVER returned by public getDevice() passport views.
 */

import type {
  CreateDeviceInput,
  CreateInspectionInput,
  DeviceDetailsResult,
  EvidenceApiClient,
  PrivateClaimEvidence,
  SubmitClaimEvidenceInput,
  VerifyEvidenceInput,
  VerifyEvidenceResult,
} from "@/lib/adapters/types";
import {
  appendMockDevice,
  appendMockEvidence,
  appendPrivateClaimEvidence,
  clearMockAdditions,
  countMockAdditions,
  getAllMockDevices,
  getAllMockEvidences,
  getAllPrivateClaimEvidences,
  getMockClockNowMs,
  getMockWarrantiesForDevice,
} from "@/lib/mock/mock-store";
import type { DevicePassport, InspectionEvidence } from "@/types/shared.temp";

const SHORT_MOCK_DELAY_MS = 100;

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Generates a deterministic-shape 64-char lowercase hex placeholder string.
 * Clearly fictional and NOT a cryptographic SHA-256 commitment.
 */
function buildSimulatedCommitmentHex(seedText: string, sequence: number): string {
  let acc = 0x811c9dc5;
  for (let i = 0; i < seedText.length; i += 1) {
    acc ^= seedText.charCodeAt(i);
    acc = Math.imul(acc, 0x01000193);
  }
  const partA = (acc >>> 0).toString(16).padStart(8, "0");
  const partB = sequence.toString(16).padStart(8, "0");
  const repeated = `${partA}${partB}`.repeat(4);
  return repeated.slice(0, 64).toLowerCase();
}

export class MockEvidenceApiClient implements EvidenceApiClient {
  async listDevices(): Promise<DevicePassport[]> {
    return getAllMockDevices();
  }

  async getDevice(deviceId: string): Promise<DeviceDetailsResult | null> {
    const trimmed = deviceId.trim();
    if (!trimmed) {
      return null;
    }

    const devices = getAllMockDevices();
    const passport = devices.find((item) => item.deviceId === trimmed);
    if (!passport) {
      return null;
    }

    const evidences = getAllMockEvidences()
      .filter((ev) => ev.deviceId === trimmed)
      .map((ev) => ({
        ...ev,
        // Never expose private/commitment salts in public passport views
        salt: "",
      }));

    const warranties = getMockWarrantiesForDevice(trimmed);

    return {
      passport,
      evidences,
      warranties,
    };
  }

  async createDevice(input: CreateDeviceInput): Promise<DevicePassport> {
    await pause(SHORT_MOCK_DELAY_MS);

    if (input.simulateError) {
      throw new Error(
        "SIMULATED — Mock Evidence API rejected device registration (simulated adapter error)."
      );
    }

    const { addedDeviceCount } = countMockAdditions();
    const seq = addedDeviceCount + 1;
    // Use 66666666-... prefix so dynamically registered devices never collide with
    // the 5 baseline fixtures (11111111-... through 55555555-...05).
    const deviceId = `66666666-6666-4666-8666-${String(seq).padStart(12, "0")}`;

    const cleanModel = input.model.trim();
    const displayModel = cleanModel.toUpperCase().includes("SIMULATED")
      ? cleanModel
      : `${cleanModel} (SIMULATED)`;

    const created: DevicePassport = {
      deviceId,
      model: displayModel,
      identityStatus: input.identityStatus,
      complianceStatus: input.complianceStatus,
      evidenceIds: [],
      provenanceNote:
        input.provenanceNote?.trim() ||
        "SIMULATED — Registered via MockEvidenceApiClient in browser mock storage.",
      simulated: true,
    };

    appendMockDevice(created);
    return created;
  }

  async createInspection(
    input: CreateInspectionInput
  ): Promise<InspectionEvidence> {
    await pause(SHORT_MOCK_DELAY_MS);

    if (input.simulateError) {
      throw new Error(
        "SIMULATED — Mock Evidence API rejected inspection submission (simulated adapter error)."
      );
    }

    const devices = getAllMockDevices();
    const targetDevice = devices.find((d) => d.deviceId === input.deviceId);
    if (!targetDevice) {
      throw new Error(
        `SIMULATED — Cannot attach inspection: device UUID "${input.deviceId}" was not found.`
      );
    }

    const { addedEvidenceCount } = countMockAdditions();
    const seq = addedEvidenceCount + 1;
    const evidenceId = `ev-sim-insp-${String(seq).padStart(4, "0")}`;
    const issuerId = input.issuerId.trim();
    const scope =
      input.scope?.trim() || "SIMULATED — Independent bench inspection.";

    const created: InspectionEvidence = {
      evidenceId,
      deviceId: input.deviceId,
      issuerId,
      issuerLabel: `SIMULATED — ${issuerId}`,
      issuedAt: getMockClockNowMs(),
      scope,
      limitations:
        input.limitations && input.limitations.length > 0
          ? input.limitations
          : [
              "SIMULATED Phase 2–3 inspection record. Reflects bench observations only and does not guarantee physical authenticity.",
            ],
      findings: input.findings.map((f) => ({
        ...f,
        claimKey: f.claimKey.trim(),
        label: f.label.trim(),
        detail: f.detail.trim(),
        limitations: f.limitations?.trim() || undefined,
      })),
      salt: "sim-salt-withheld-from-public-view",
      commitment: buildSimulatedCommitmentHex(
        `${evidenceId}:${input.deviceId}:${issuerId}`,
        seq
      ),
      signature: `sim_ed25519_placeholder_${String(seq).padStart(4, "0")}_not_cryptographic`,
      keyId: "key-sim-inspector-phase2-2026",
      schemaVersion: "0.1.0-temp",
      simulated: true,
    };

    appendMockEvidence(created);
    return created;
  }

  async verifyEvidence(
    input: VerifyEvidenceInput
  ): Promise<VerifyEvidenceResult> {
    await pause(SHORT_MOCK_DELAY_MS);

    const checkedAtMs = getMockClockNowMs();

    if (input.simulateOutcome === "unavailable") {
      return {
        evidenceId: input.evidenceId,
        verified: false,
        outcome: "unavailable",
        simulated: true,
        reason:
          "SIMULATED — Evidence record unavailable or unknown in mock registry.",
        checkedAtMs,
      };
    }

    const match = getAllMockEvidences().find(
      (ev) => ev.evidenceId === input.evidenceId
    );
    if (!match) {
      return {
        evidenceId: input.evidenceId,
        verified: false,
        outcome: "unavailable",
        simulated: true,
        reason:
          "SIMULATED — Evidence record unavailable or unknown in mock registry.",
        checkedAtMs,
      };
    }

    if (input.simulateOutcome === "fail") {
      return {
        evidenceId: match.evidenceId,
        verified: false,
        outcome: "failed",
        simulated: true,
        reason:
          "SIMULATED — Evidence integrity check failed (simulated commitment/signature mismatch; not cryptographic).",
        checkedAtMs,
      };
    }

    const commitmentMatches =
      !input.expectedCommitment ||
      input.expectedCommitment === match.commitment;

    if (!commitmentMatches) {
      return {
        evidenceId: match.evidenceId,
        verified: false,
        outcome: "failed",
        simulated: true,
        reason:
          "SIMULATED — Evidence integrity check failed (expected commitment did not match record).",
        checkedAtMs,
      };
    }

    return {
      evidenceId: match.evidenceId,
      verified: true,
      outcome: "passed",
      simulated: true,
      reason:
        "SIMULATED — Evidence integrity check passed (mock digest check only; not a cryptographic signature check or authenticity proof).",
      checkedAtMs,
    };
  }

  async submitClaimEvidence(
    input: SubmitClaimEvidenceInput
  ): Promise<InspectionEvidence> {
    await pause(SHORT_MOCK_DELAY_MS);

    if (input.simulateError) {
      throw new Error(
        "SIMULATED — Mock Evidence API rejected claim intake evidence submission."
      );
    }

    const faultSummary = input.faultSummary.trim();
    if (faultSummary.length < 10) {
      throw new Error(
        "SIMULATED — Fault description must be at least 10 characters."
      );
    }

    if (input.supportingBaselineEvidenceId) {
      const baseline = getAllMockEvidences().find(
        (ev) => ev.evidenceId === input.supportingBaselineEvidenceId
      );
      if (!baseline) {
        throw new Error(
          `SIMULATED — Supporting baseline evidence "${input.supportingBaselineEvidenceId}" was not found.`
        );
      }
      if (baseline.deviceId !== input.deviceId) {
        throw new Error(
          `SIMULATED — Evidence "${baseline.evidenceId}" belongs to device "${baseline.deviceId}", not "${input.deviceId}".`
        );
      }
    }

    const existingPrivate = getAllPrivateClaimEvidences();
    const seq = existingPrivate.length + 1;
    const evidenceId = `ev-sim-claim-${String(seq).padStart(4, "0")}`;
    const submittedAtMs = getMockClockNowMs();
    const commitment = buildSimulatedCommitmentHex(
      `${evidenceId}:${input.warrantyId}:${input.deviceId}`,
      seq
    );

    // Fault description is stored ONLY in private off-chain evidence storage.
    appendPrivateClaimEvidence({
      evidenceId,
      warrantyId: input.warrantyId,
      deviceId: input.deviceId,
      submittedAtMs,
      faultSummary,
      supportingBaselineEvidenceId: input.supportingBaselineEvidenceId,
      commitment,
      simulated: true,
    });

    return {
      evidenceId,
      deviceId: input.deviceId,
      issuerId: "issuer-sim-claim-intake",
      issuerLabel: "SIMULATED — Private Claim Intake Evidence",
      issuedAt: submittedAtMs,
      scope: "Private claim intake evidence (fault details restricted to named adjudicator).",
      limitations: [
        "SIMULATED private claim intake evidence. Does not determine coverage automatically.",
      ],
      findings: input.findings.map((f) => ({ ...f })),
      salt: "",
      commitment,
      signature: `sim_ed25519_claim_intake_${String(seq).padStart(4, "0")}_not_cryptographic`,
      keyId: "key-sim-claim-intake-2026",
      schemaVersion: "0.1.0-temp",
      simulated: true,
    };
  }

  async getPrivateClaimEvidence(
    evidenceId: string
  ): Promise<PrivateClaimEvidence | null> {
    const match = getAllPrivateClaimEvidences().find(
      (p) => p.evidenceId === evidenceId
    );
    return match ? { ...match } : null;
  }

  resetSimulatedState(): void {
    clearMockAdditions();
  }

  getSimulatedAdditionCounts() {
    return countMockAdditions();
  }
}
