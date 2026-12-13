import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { GET, POST } from "@/app/api/privacy/battery/verify/route";
import {
  verifyMidnightBatteryOnServer,
} from "@/lib/privacy/client";
import {
  BATTERY_POLICY_HASH,
  getMidnightInfrastructureStatus,
  parseMidnightIndexerConfig,
  parseTrustedBatteryReports,
  verifyMidnightBatteryProof,
} from "@/lib/privacy/midnight-battery";

const CONTRACT_ADDR =
  "f69e1ac608331ed7d077e8b21720129ab57f227cc601390236ae095408eae544";
const OTHER_CONTRACT_ADDR = "a".repeat(64);
const COMMITMENT =
  "32372e57b611405f24f09f4a224a996bd9dbafb8b44d9eafa70053473ae8c788";
const OTHER_COMMITMENT = "b".repeat(64);
const VALID_TX_ID =
  "005cfa3c1a50b1b05bc420f4b2188c7527a25f3538bed78381c238a2071c06dc17";
const WRONG_TX_ID =
  "00" + "f".repeat(64);
const DEVICE_UUID = "11111111-1111-4111-8111-111111111101";
const OTHER_DEVICE_UUID = "22222222-2222-4222-8222-222222222202";
const EVIDENCE_ID = "insp-demo-01";
const OTHER_EVIDENCE_ID = "insp-demo-99";

export async function runMidnightPrivacyTests() {
  // 1. Policy hash matches exact Member 4 sha256 specification
  const expectedPolicy = createHash("sha256")
    .update("trustnexus.midnight.battery.v1:80<=percentage<=100", "utf8")
    .digest("hex");
  assert.equal(BATTERY_POLICY_HASH, expectedPolicy);
  assert.equal(
    BATTERY_POLICY_HASH,
    "498ea5d08b4993fba880dc5206d187ffa97817a57a608876d1b998c9a09959f9"
  );
  console.log("PASS MIDNIGHT-01: Policy hash matches Member 4 specification");

  // 2. Trusted allowlist & indexer config validation
  const badTrusted = parseTrustedBatteryReports("not-json");
  assert.ok(badTrusted.error);
  const dupTrusted = parseTrustedBatteryReports(
    JSON.stringify([
      { contractAddress: CONTRACT_ADDR, commitment: COMMITMENT },
      { contractAddress: CONTRACT_ADDR, commitment: OTHER_COMMITMENT },
    ])
  );
  assert.ok(dupTrusted.error);
  const badIndexer = parseMidnightIndexerConfig({
    MIDNIGHT_INDEXER_URL: "ftp://127.0.0.1:8088",
  });
  assert.equal(badIndexer.valid, false);
  console.log("PASS MIDNIGHT-02: Server allowlist and indexer validation");

  // 3. Real verifier delegation: valid proof succeeds ONLY when adapter returns true
  let verifyCalls = 0;
  let observedCommitment = "";
  const validDeps = {
    publicDataProvider: {},
    createBatteryProofAdapter: ({ trustedReports }: { trustedReports: readonly { contractAddress: string; commitment: string }[] }) => ({
      async verifyProof(proofRef: { contractAddress: string; txId: string }, commitment: string, policyHash: string) {
        verifyCalls += 1;
        observedCommitment = commitment;
        assert.equal(trustedReports.length, 1);
        return (
          proofRef.contractAddress === CONTRACT_ADDR &&
          proofRef.txId === VALID_TX_ID &&
          commitment === COMMITMENT &&
          policyHash === BATTERY_POLICY_HASH
        );
      },
    }),
  };

  const okRes = await verifyMidnightBatteryProof(
    {
      deviceId: DEVICE_UUID,
      evidenceId: EVIDENCE_ID,
      contractAddress: CONTRACT_ADDR,
      txId: VALID_TX_ID,
      policyHash: BATTERY_POLICY_HASH,
    },
    {
      trustedReportsOverride: [
        {
          contractAddress: CONTRACT_ADDR,
          commitment: COMMITMENT,
          deviceId: DEVICE_UUID,
          evidenceId: EVIDENCE_ID,
          inspectorLabel: "Colombo Trusted Lab",
        },
      ],
      depsOverride: validDeps,
    }
  );
  assert.equal(okRes.httpStatus, 200);
  assert.equal(okRes.body.outcome, "verified");
  assert.equal(okRes.body.verified, true);
  assert.equal(okRes.body.deviceId, DEVICE_UUID);
  assert.equal(okRes.body.evidenceId, EVIDENCE_ID);
  assert.equal(verifyCalls, 1);
  assert.equal(observedCommitment, COMMITMENT);
  assert.equal(
    okRes.body.label,
    "Battery threshold proof verified on Midnight devnet"
  );
  console.log("PASS MIDNIGHT-03: Valid Midnight proof verifies through adapter");

  // 4. Invalid proof tx rejected by adapter
  const badProofRes = await verifyMidnightBatteryProof(
    {
      deviceId: DEVICE_UUID,
      contractAddress: CONTRACT_ADDR,
      txId: WRONG_TX_ID,
      policyHash: BATTERY_POLICY_HASH,
    },
    {
      trustedReportsOverride: [
        { contractAddress: CONTRACT_ADDR, commitment: COMMITMENT },
      ],
      depsOverride: validDeps,
    }
  );
  assert.equal(badProofRes.httpStatus, 200);
  assert.equal(badProofRes.body.outcome, "rejected");
  assert.equal(badProofRes.body.verified, false);
  assert.equal(badProofRes.body.code, "PROOF_VERIFICATION_FAILED");
  console.log("PASS MIDNIGHT-04: Invalid Midnight proof rejected");

  // 5. Invalid policy hash, invalid proof format, commitment mismatch, untrusted inspector, device mismatch
  const wrongPolicyRes = await verifyMidnightBatteryProof({
    contractAddress: CONTRACT_ADDR,
    txId: VALID_TX_ID,
    policyHash: "00".repeat(32),
  });
  assert.equal(wrongPolicyRes.body.outcome, "rejected");
  assert.equal(wrongPolicyRes.body.code, "POLICY_HASH_MISMATCH");

  const badFormatRes = await verifyMidnightBatteryProof({
    contractAddress: "bad",
    txId: "short",
    policyHash: BATTERY_POLICY_HASH,
  });
  assert.equal(badFormatRes.body.outcome, "rejected");
  assert.equal(badFormatRes.body.code, "INVALID_PROOF_REFERENCE");

  const untrustedRes = await verifyMidnightBatteryProof(
    {
      contractAddress: OTHER_CONTRACT_ADDR,
      txId: VALID_TX_ID,
      policyHash: BATTERY_POLICY_HASH,
    },
    {
      trustedReportsOverride: [
        { contractAddress: CONTRACT_ADDR, commitment: COMMITMENT },
      ],
      depsOverride: validDeps,
    }
  );
  assert.equal(untrustedRes.body.outcome, "rejected");
  assert.equal(untrustedRes.body.code, "UNTRUSTED_INSPECTOR_DEPLOYMENT");

  const wrongCommitmentRes = await verifyMidnightBatteryProof(
    {
      contractAddress: CONTRACT_ADDR,
      txId: VALID_TX_ID,
      policyHash: BATTERY_POLICY_HASH,
      expectedCommitment: OTHER_COMMITMENT,
    },
    {
      trustedReportsOverride: [
        { contractAddress: CONTRACT_ADDR, commitment: COMMITMENT },
      ],
      depsOverride: validDeps,
    }
  );
  assert.equal(wrongCommitmentRes.body.outcome, "rejected");
  assert.equal(wrongCommitmentRes.body.code, "COMMITMENT_MISMATCH");

  const wrongDeviceRes = await verifyMidnightBatteryProof(
    {
      deviceId: OTHER_DEVICE_UUID,
      contractAddress: CONTRACT_ADDR,
      txId: VALID_TX_ID,
      policyHash: BATTERY_POLICY_HASH,
    },
    {
      trustedReportsOverride: [
        {
          contractAddress: CONTRACT_ADDR,
          commitment: COMMITMENT,
          deviceId: DEVICE_UUID,
        },
      ],
      depsOverride: validDeps,
    }
  );
  assert.equal(wrongDeviceRes.body.outcome, "rejected");
  assert.equal(wrongDeviceRes.body.code, "DEVICE_DEPLOYMENT_MISMATCH");

  const missingDeviceRes = await verifyMidnightBatteryProof(
    {
      contractAddress: CONTRACT_ADDR,
      txId: VALID_TX_ID,
      policyHash: BATTERY_POLICY_HASH,
    },
    {
      trustedReportsOverride: [
        {
          contractAddress: CONTRACT_ADDR,
          commitment: COMMITMENT,
          deviceId: DEVICE_UUID,
        },
      ],
      depsOverride: validDeps,
    }
  );
  assert.equal(missingDeviceRes.body.outcome, "rejected");
  assert.equal(missingDeviceRes.body.code, "DEVICE_DEPLOYMENT_MISMATCH");

  const wrongReportRes = await verifyMidnightBatteryProof(
    {
      deviceId: DEVICE_UUID,
      evidenceId: OTHER_EVIDENCE_ID,
      contractAddress: CONTRACT_ADDR,
      txId: VALID_TX_ID,
      policyHash: BATTERY_POLICY_HASH,
    },
    {
      trustedReportsOverride: [
        {
          contractAddress: CONTRACT_ADDR,
          commitment: COMMITMENT,
          deviceId: DEVICE_UUID,
          evidenceId: EVIDENCE_ID,
        },
      ],
      depsOverride: validDeps,
    }
  );
  assert.equal(wrongReportRes.body.outcome, "rejected");
  assert.equal(wrongReportRes.body.code, "INSPECTION_REPORT_MISMATCH");
  console.log(
    "PASS MIDNIGHT-05: Policy, proof format, commitment, untrusted inspector, device, and report mismatch rejected"
  );

  // 6. Unavailable states: missing artifacts, missing allowlist, indexer outage
  const noAllowlistRes = await verifyMidnightBatteryProof(
    {
      contractAddress: CONTRACT_ADDR,
      txId: VALID_TX_ID,
      policyHash: BATTERY_POLICY_HASH,
    },
    { env: {}, privacyRootOverride: null }
  );
  assert.equal(noAllowlistRes.httpStatus, 503);
  assert.equal(noAllowlistRes.body.outcome, "unavailable");
  assert.equal(noAllowlistRes.body.verified, false);

  const missingArtifactsRes = await verifyMidnightBatteryProof(
    {
      contractAddress: CONTRACT_ADDR,
      txId: VALID_TX_ID,
      policyHash: BATTERY_POLICY_HASH,
    },
    {
      trustedReportsOverride: [
        { contractAddress: CONTRACT_ADDR, commitment: COMMITMENT },
      ],
      privacyRootOverride: null,
    }
  );
  assert.equal(missingArtifactsRes.httpStatus, 503);
  assert.equal(missingArtifactsRes.body.outcome, "unavailable");
  assert.equal(missingArtifactsRes.body.code, "ARTIFACTS_MISSING");

  const indexerOutageRes = await verifyMidnightBatteryProof(
    {
      contractAddress: CONTRACT_ADDR,
      txId: VALID_TX_ID,
      policyHash: BATTERY_POLICY_HASH,
    },
    {
      trustedReportsOverride: [
        { contractAddress: CONTRACT_ADDR, commitment: COMMITMENT },
      ],
      depsOverride: {
        publicDataProvider: {},
        createBatteryProofAdapter: () => ({
          async verifyProof() {
            throw new Error("Indexer ECONNREFUSED 127.0.0.1:8088");
          },
        }),
      },
    }
  );
  assert.equal(indexerOutageRes.httpStatus, 503);
  assert.equal(indexerOutageRes.body.outcome, "unavailable");
  assert.equal(indexerOutageRes.body.code, "INDEXER_UNAVAILABLE");
  console.log("PASS MIDNIGHT-06: Unavailable Midnight infrastructure handled safely");

  // 7. Route handlers (GET / POST) + private reading/salt rejection + client wrapper
  const getRes = await GET();
  assert.equal(getRes.status, 200);
  assert.equal(getRes.headers.get("cache-control"), "no-store");
  const statusJson = await getRes.json();
  assert.equal(statusJson.policyHash, BATTERY_POLICY_HASH);
  assert.equal(statusJson.status, "unavailable");
  assert.equal(
    JSON.stringify(statusJson).includes(COMMITMENT),
    false,
    "Status endpoint must not expose commitment secrets or allowlist commitments"
  );

  const privatePostRes = await POST(
    new Request("http://localhost:3000/api/privacy/battery/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contractAddress: CONTRACT_ADDR,
        txId: VALID_TX_ID,
        batteryPercent: 85,
        salt: "00".repeat(32),
      }),
    })
  );
  assert.equal(privatePostRes.status, 400);
  const privateBody = await privatePostRes.json();
  assert.equal(privateBody.code, "PRIVATE_DATA_REJECTED");
  assert.equal(privateBody.verified, false);

  const clientOut = await verifyMidnightBatteryOnServer(
    {
      deviceId: DEVICE_UUID,
      contractAddress: CONTRACT_ADDR,
      txId: VALID_TX_ID,
    },
    async (_url, init) => {
      const req = new Request("http://localhost:3000/api/privacy/battery/verify", {
        method: "POST",
        headers: init?.headers,
        body: init?.body,
      });
      return POST(req);
    }
  );
  assert.equal(clientOut.verified, false);
  assert.equal(clientOut.outcome, "unavailable");
  assert.equal(
    getMidnightInfrastructureStatus({}, null).artifactsAvailable,
    false
  );
  console.log(
    "PASS MIDNIGHT-07: HTTP route & client wrapper enforce privacy and unavailable state"
  );
}
