import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../../apps/web/src/app/api/privacy/battery/verify/route.ts";
import {
  BATTERY_POLICY_HASH,
  verifyMidnightBatteryProof,
} from "../../apps/web/src/lib/privacy/midnight-battery.ts";

const TRUSTED_CONTRACT =
  "f69e1ac608331ed7d077e8b21720129ab57f227cc601390236ae095408eae544";
const UNTRUSTED_CONTRACT = "c".repeat(64);
const TRUSTED_COMMITMENT =
  "32372e57b611405f24f09f4a224a996bd9dbafb8b44d9eafa70053473ae8c788";
const VALID_TX =
  "005cfa3c1a50b1b05bc420f4b2188c7527a25f3538bed78381c238a2071c06dc17";

test("Midnight verification rejects untrusted contracts, bad commitments, bad policies, and private inputs", async () => {
  const deps = {
    publicDataProvider: {},
    createBatteryProofAdapter: () => ({
      async verifyProof(proofRef, commitment, policyHash) {
        return (
          proofRef.contractAddress === TRUSTED_CONTRACT &&
          proofRef.txId === VALID_TX &&
          commitment === TRUSTED_COMMITMENT &&
          policyHash === BATTERY_POLICY_HASH
        );
      },
    }),
  };

  const trustedReportsOverride = [
    { contractAddress: TRUSTED_CONTRACT, commitment: TRUSTED_COMMITMENT },
  ];

  // Untrusted contract rejected even with valid tx & policy
  const untrusted = await verifyMidnightBatteryProof(
    {
      contractAddress: UNTRUSTED_CONTRACT,
      txId: VALID_TX,
      policyHash: BATTERY_POLICY_HASH,
    },
    { trustedReportsOverride, depsOverride: deps }
  );
  assert.equal(untrusted.body.verified, false);
  assert.equal(untrusted.body.code, "UNTRUSTED_INSPECTOR_DEPLOYMENT");

  // Wrong commitment rejected
  const wrongCommit = await verifyMidnightBatteryProof(
    {
      contractAddress: TRUSTED_CONTRACT,
      txId: VALID_TX,
      policyHash: BATTERY_POLICY_HASH,
      expectedCommitment: "d".repeat(64),
    },
    { trustedReportsOverride, depsOverride: deps }
  );
  assert.equal(wrongCommit.body.verified, false);
  assert.equal(wrongCommit.body.code, "COMMITMENT_MISMATCH");

  // Wrong policy rejected
  const wrongPolicy = await verifyMidnightBatteryProof(
    {
      contractAddress: TRUSTED_CONTRACT,
      txId: VALID_TX,
      policyHash: "e".repeat(64),
    },
    { trustedReportsOverride, depsOverride: deps }
  );
  assert.equal(wrongPolicy.body.verified, false);
  assert.equal(wrongPolicy.body.code, "POLICY_HASH_MISMATCH");

  // Private fields (top-level and nested) rejected by HTTP route
  for (const secretField of [
    { batteryPercent: 90 },
    { salt: "00".repeat(32) },
    { witness: "secret" },
    { privateKey: "secret" },
    { nested: { batteryPercent: 95, salt: "ff".repeat(32) } },
  ]) {
    const res = await POST(
      new Request("http://localhost:3000/api/privacy/battery/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contractAddress: TRUSTED_CONTRACT,
          txId: VALID_TX,
          ...secretField,
        }),
      })
    );
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.verified, false);
    assert.equal(json.code, "PRIVATE_DATA_REJECTED");
  }

  // Device and inspection report binding enforced strictly
  const boundReports = [
    {
      contractAddress: TRUSTED_CONTRACT,
      commitment: TRUSTED_COMMITMENT,
      deviceId: "11111111-1111-4111-8111-111111111101",
      evidenceId: "insp-demo-01",
    },
  ];
  const wrongDevice = await verifyMidnightBatteryProof(
    {
      deviceId: "22222222-2222-4222-8222-222222222202",
      evidenceId: "insp-demo-01",
      contractAddress: TRUSTED_CONTRACT,
      txId: VALID_TX,
      policyHash: BATTERY_POLICY_HASH,
    },
    { trustedReportsOverride: boundReports, depsOverride: deps }
  );
  assert.equal(wrongDevice.body.verified, false);
  assert.equal(wrongDevice.body.code, "DEVICE_DEPLOYMENT_MISMATCH");

  const wrongReport = await verifyMidnightBatteryProof(
    {
      deviceId: "11111111-1111-4111-8111-111111111101",
      evidenceId: "insp-demo-99",
      contractAddress: TRUSTED_CONTRACT,
      txId: VALID_TX,
      policyHash: BATTERY_POLICY_HASH,
    },
    { trustedReportsOverride: boundReports, depsOverride: deps }
  );
  assert.equal(wrongReport.body.verified, false);
  assert.equal(wrongReport.body.code, "INSPECTION_REPORT_MISMATCH");

  // Unavailable infrastructure never fabricates a verified proof
  const unavailable = await verifyMidnightBatteryProof(
    {
      contractAddress: TRUSTED_CONTRACT,
      txId: VALID_TX,
      policyHash: BATTERY_POLICY_HASH,
    },
    { trustedReportsOverride, privacyRootOverride: null }
  );
  assert.equal(unavailable.httpStatus, 503);
  assert.equal(unavailable.body.verified, false);
  assert.equal(unavailable.body.outcome, "unavailable");
});
