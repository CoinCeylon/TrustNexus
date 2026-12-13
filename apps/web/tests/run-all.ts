import assert from "node:assert/strict";
import {
  getChainAdapter,
  getEvidenceApiClient,
  getSimulatedDemoClockMs,
  resetSimulatedEvidenceData,
  setSimulatedDemoClockOverrideMs,
} from "@/lib/adapters/index";
import { NotIntegratedError } from "@/lib/config";
import { DEMO_ACTOR_PRESETS, DEMO_POLICY_DEFAULTS } from "@/lib/demo-presets";
import { evaluateRefundEligibility } from "@/lib/warranty-rules";
import {
  validateDeviceRegistration,
  validateInspectionForm,
} from "@/features/inspection/validation";
import {
  validateClaimCreationForm,
  validateClaimDecisionInput,
  validateWarrantyFundingForm,
} from "@/features/warranty/validation";
import { runPhase4ATests } from "./phase4a.test";
import { runPhase4B1Tests } from "./phase4b1.test";
import { runMidnightPrivacyTests } from "./midnight-privacy.test";
import { runCardanoIntegrationTests } from "./cardano-integration.test";

const FIXTURE_1_ID = "11111111-1111-4111-8111-111111111101";
const FIXTURE_2_ID = "22222222-2222-4222-8222-222222222202";
const FIXTURE_3_ID = "33333333-3333-4333-8333-333333333303";
const FIXTURE_5_ID = "55555555-5555-4555-8555-555555555505";
const COMMIT_5 =
  "5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c05";

async function runPhase2And3Regression() {
  resetSimulatedEvidenceData();
  const evidenceApi = getEvidenceApiClient();
  const chain = getChainAdapter();

  // Phase 2 regression
  const d1 = await evidenceApi.getDevice(FIXTURE_1_ID);
  assert.equal(d1?.passport.identityStatus, "consistent");
  assert.equal(d1?.passport.complianceStatus, "documented");
  assert.equal(await evidenceApi.getDevice("test-unknown"), null);
  assert.equal(
    (await evidenceApi.getDevice(FIXTURE_2_ID))?.passport.complianceStatus,
    "not_verified"
  );
  assert.equal(
    (await evidenceApi.getDevice(FIXTURE_3_ID))?.passport.identityStatus,
    "conflict"
  );

  assert.equal(
    validateInspectionForm({
      deviceId: "",
      issuerId: " ",
      scope: "short",
      findings: [],
      limitationsText: "",
    }).valid,
    false
  );
  assert.ok(
    validateDeviceRegistration({
      model: "123456789012345",
      identityStatus: "unknown",
      complianceStatus: "not_verified",
      provenanceNote: "",
    }).model
  );

  const createdEv = await evidenceApi.createInspection({
    deviceId: FIXTURE_1_ID,
    issuerId: "issuer-sim-regression",
    scope: "Phase 4A regression bench inspection scope.",
    findings: [
      {
        claimKey: "battery_condition",
        label: "Battery condition",
        status: "supported",
        detail: "Battery capacity at 95% (SIMULATED).",
      },
    ],
  });
  const d1Updated = await evidenceApi.getDevice(FIXTURE_1_ID);
  assert.ok(d1Updated?.evidences.some((e) => e.evidenceId === createdEv.evidenceId));

  const newDev = await evidenceApi.createDevice({
    model: "RegressionPhone",
    identityStatus: "unknown",
    complianceStatus: "not_verified",
  });
  assert.match(newDev.deviceId, /^66666666-6666-4666-8666-/);

  // Phase 3 regression
  assert.equal(
    validateWarrantyFundingForm(
      {
        deviceId: "",
        actorPkh: "bad",
        buyerPkh: "bad",
        sellerPkh: "bad",
        inspectorPkh: "bad",
        policyHash: "bad",
        evidenceCommitment: "bad",
        collateralLovelace: "100",
        expiryDateInput: "2020-01-01",
        policySummary: "short",
      },
      getSimulatedDemoClockMs()
    ).valid,
    false
  );
  assert.equal(
    validateClaimCreationForm({
      warrantyId: "",
      actorPkh: "short",
      evidenceId: "",
      claimReason: "x",
      faultDescription: "short",
    }).valid,
    false
  );
  assert.ok(validateClaimDecisionInput("short", "no").decisionReason);

  const fundOk = await chain.fundWarranty({
    deviceId: FIXTURE_5_ID,
    actorPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
    buyerPkh: DEMO_ACTOR_PRESETS.buyers[0].pkh,
    sellerPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
    inspectorPkh: DEMO_ACTOR_PRESETS.inspectors[0].pkh,
    policyHash: DEMO_POLICY_DEFAULTS.POLICY_HASH,
    evidenceCommitment: COMMIT_5,
    collateralLovelace: DEMO_POLICY_DEFAULTS.COLLATERAL_LOVELACE,
    expiryMs: Date.UTC(2027, 2, 31, 23, 59, 59),
  });
  assert.equal(fundOk.state, "confirmed");
  const w5 = (await evidenceApi.getDevice(FIXTURE_5_ID))?.warranties[0];
  assert.ok(w5);

  const privEv = await evidenceApi.submitClaimEvidence({
    warrantyId: w5.warrantyId,
    deviceId: FIXTURE_5_ID,
    supportingBaselineEvidenceId: "ev-sim-0005-01",
    faultSummary: "PRIVATE_REGRESSION_FAULT_DETAIL",
    findings: [],
  });
  const openRes = await chain.openClaim({
    warrantyId: w5.warrantyId,
    evidenceId: privEv.evidenceId,
    actorPkh: DEMO_ACTOR_PRESETS.buyers[0].pkh,
    resolutionDeadlineMs: getSimulatedDemoClockMs() + 100000,
  });
  assert.equal(openRes.state, "confirmed");
  const w5Claim = (await chain.getWarrantyState(w5.warrantyId))!.claims[0];

  const rejectRes = await chain.decideClaim({
    claimId: w5Claim.claimId,
    warrantyId: w5.warrantyId,
    actorPkh: DEMO_ACTOR_PRESETS.inspectors[0].pkh,
    decision: "REJECT",
    decisionReason: "Physical drop damage outside policy",
  });
  assert.equal(rejectRes.state, "confirmed");
  assert.equal(
    (await chain.getWarrantyState(w5.warrantyId))?.warranty.state,
    "ACTIVE"
  );

  setSimulatedDemoClockOverrideMs(DEMO_POLICY_DEFAULTS.POST_EXPIRY_DEMO_MS);
  const w1 = (await chain.getWarrantyState("warr-sim-0001-active-demo"))!;
  assert.equal(
    evaluateRefundEligibility(w1.warranty, w1.claims, getSimulatedDemoClockMs())
      .eligible,
    true
  );
  assert.equal(
    (
      await chain.refundWarranty({
        warrantyId: "warr-sim-0001-active-demo",
        actorPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
      })
    ).state,
    "confirmed"
  );

  resetSimulatedEvidenceData();
  assert.equal((await evidenceApi.listDevices()).length, 5);
  assert.equal((await chain.listWarranties()).length, 2);
  assert.equal((await chain.listClaims()).length, 1);

  process.env.NEXT_PUBLIC_ADAPTER_MODE = "real";
  assert.throws(() => resetSimulatedEvidenceData(), NotIntegratedError);
  delete process.env.NEXT_PUBLIC_ADAPTER_MODE;
  console.log("PASS REGRESSION: Phase 2 & Phase 3 regression suite passed");
}

async function main() {
  await runPhase2And3Regression();
  await runPhase4ATests();
  await runPhase4B1Tests();
  await runMidnightPrivacyTests();
  await runCardanoIntegrationTests();
  console.log("ALL PHASE 4A, 4B.1, MIDNIGHT PRIVACY & CARDANO INTEGRATION TESTS PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
