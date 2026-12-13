import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { RealCardanoChainAdapter } from "@/lib/adapters/real-cardano-adapter";
import { getChainAdapter, isChainAdapterIntegrated } from "@/lib/adapters/index";
import {
  getCardanoStatus,
  getCardanoWarrantyDetails,
  getPrivateClaimForInspector,
  listCardanoWarrantiesAndClaims,
  fundCardanoWarranty,
  openCardanoClaim,
  decideCardanoClaim,
  refundCardanoWarranty,
  advanceEmulatorLedger,
  resetCardanoEmulatorForTests,
} from "@/lib/cardano/server-service";
import { ConfigurationError, getAppConfig } from "@/lib/config";
import { buildRealTxExplorerUrl } from "@/lib/explorer";

const VALID_TX = "ab".repeat(32);

function withEnv(
  vars: Record<string, string | undefined>,
  fn: () => Promise<void> | void
) {
  const prev: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    prev[k] = process.env[k];
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k];
  }
  const restore = () => {
    for (const k of Object.keys(vars)) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  };
  try {
    const res = fn();
    if (res && typeof (res as Promise<void>).then === "function") {
      return (res as Promise<void>).finally(restore);
    }
    restore();
    return Promise.resolve();
  } catch (err) {
    restore();
    return Promise.reject(err);
  }
}

export async function runCardanoIntegrationTests() {
  // 1. Network / provider config consistency & emulator explorer suppression
  await withEnv(
    {
      NEXT_PUBLIC_ADAPTER_MODE: "real",
      NEXT_PUBLIC_CARDANO_PROVIDER: "preview",
      NEXT_PUBLIC_CARDANO_NETWORK: "preprod",
    },
    () => {
      assert.throws(() => getAppConfig(), ConfigurationError);
    }
  );
  await withEnv(
    {
      NEXT_PUBLIC_ADAPTER_MODE: "real",
      NEXT_PUBLIC_CARDANO_PROVIDER: "mainnet",
    },
    () => {
      assert.throws(() => getAppConfig(), ConfigurationError);
    }
  );
  await withEnv(
    {
      NEXT_PUBLIC_ADAPTER_MODE: "real",
      NEXT_PUBLIC_CARDANO_PROVIDER: "emulator",
      NEXT_PUBLIC_EVIDENCE_MODE: "http",
    },
    () => {
      assert.equal(isChainAdapterIntegrated(), true);
      assert.ok(getChainAdapter() instanceof RealCardanoChainAdapter);
    }
  );
  const emuExplorer = buildRealTxExplorerUrl({
    txHash: VALID_TX,
    isMockRecord: false,
    isMockMode: false,
    isEmulator: true,
    network: "preview",
    explorerBaseUrl: "https://preview.cardanoscan.io",
  });
  assert.equal(emuExplorer.available, false);
  console.log("PASS CARDANO-01: Network mismatch rejected & emulator explorer suppressed");

  // 2. End-to-end M1 Cardano Emulator + M2 Evidence API + M3 Adapter integration
  const repoRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
    ".."
  );
  const evidenceModUrl = pathToFileURL(path.join(repoRoot, "src", "evidence.ts")).href;
  const serverModUrl = pathToFileURL(path.join(repoRoot, "src", "server.ts")).href;
  const inspModUrl = pathToFileURL(
    path.join(repoRoot, "services", "evidence", "inspection.ts")
  ).href;
  const { EvidenceStore } = await import(evidenceModUrl);
  const { buildApp } = await import(serverModUrl);
  const { inspectionDigest } = await import(inspModUrl);

  const adminToken = randomBytes(32).toString("hex");
  const retailerToken = randomBytes(32).toString("hex");
  const integrationToken = randomBytes(32).toString("hex");
  const backend = buildApp(new EvidenceStore(undefined, randomBytes(32)), {
    admin: adminToken,
    retailer: retailerToken,
    integration: integrationToken,
  });
  await backend.listen({ port: 0, host: "127.0.0.1" });
  const addr = backend.server.address();
  const port = typeof addr === "object" && addr ? addr.port : 3002;
  const upstream = `http://127.0.0.1:${port}`;

  await withEnv(
    {
      NEXT_PUBLIC_ADAPTER_MODE: "real",
      NEXT_PUBLIC_CARDANO_PROVIDER: "emulator",
      NEXT_PUBLIC_EVIDENCE_MODE: "http",
      NEXT_PUBLIC_CARDANO_NETWORK: "preview",
      EVIDENCE_API_UPSTREAM: upstream,
      EVIDENCE_ADMIN_TOKEN: adminToken,
      EVIDENCE_INTEGRATION_TOKEN: integrationToken,
    },
    async () => {
      try {
        resetCardanoEmulatorForTests();
        const status = await getCardanoStatus();
        assert.equal(status.configured, true);
        assert.equal(status.isEmulator, true);
        assert.equal(status.emulatorActors.length, 3);
        assert.ok(status.policyId && status.scriptAddress);
        const seller = status.emulatorActors.find((a) => a.role === "seller")!;
        const buyer = status.emulatorActors.find((a) => a.role === "buyer")!;
        const adjudicator = status.emulatorActors.find((a) => a.role === "adjudicator")!;

        // Register device in Member 2
        const regRes = await fetch(`${upstream}/v1/devices`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${retailerToken}`,
          },
          body: JSON.stringify({
            model: "Fictional Atlas Pro",
            identifier: { type: "SERIAL", value: "M1234-EMU-001" },
          }),
        });
        assert.equal(regRes.status, 201);
        const dev = (await regRes.json()) as { passportId: string };

        const policyHash = createHash("sha256")
          .update("trustnexus:demo:fixed-payout:power-failure:v1")
          .digest("hex");
        const expiryMs = (status.emulatorNowMs ?? Date.now()) + 120_000;

        // Uninspected device cannot be funded
        await assert.rejects(
          () =>
            fundCardanoWarranty({
              deviceId: dev.passportId,
              actorPkh: seller.pkh,
              buyerPkh: buyer.pkh,
              sellerPkh: seller.pkh,
              inspectorPkh: adjudicator.pkh,
              policyHash,
              evidenceCommitment: "aa".repeat(32),
              collateralLovelace: "25000000",
              expiryMs,
            }),
          /VERIFIED signed inspection/i
        );

        // Enroll inspector & submit signed inspection in Member 2
        const { publicKey, privateKey } = generateKeyPairSync("ed25519");
        const enrollRes = await fetch(`${upstream}/v1/inspectors`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            name: "Colombo Bench Lab",
            publicKey: publicKey.export({ type: "spki", format: "pem" }).toString(),
          }),
        });
        assert.equal(enrollRes.status, 201);
        const inspector = (await enrollRes.json()) as {
          id: string;
          keyId: string;
          accessToken: string;
        };

        const inspPayload = {
          schemaVersion: 1 as const,
          evidenceId: "emu-insp-01",
          passportId: dev.passportId,
          issuerId: inspector.id,
          keyId: inspector.keyId,
          observedAtMs: Date.now(),
          simulated: true as const,
          findings: {
            identity: "CONSISTENT" as const,
            condition: "GOOD" as const,
            checks: ["MODEL_MATCH" as const, "POWER_ON" as const],
            limitations: ["NO_IMPORT_REVIEW" as const],
          },
        };
        const inspDigest = inspectionDigest(inspPayload);
        const signedInsp = {
          payload: inspPayload,
          evidenceHash: inspDigest.toString("hex"),
          signatureBase64: sign(null, inspDigest, privateKey).toString("base64"),
        };
        const subInspRes = await fetch(`${upstream}/v1/inspections`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${inspector.accessToken}`,
          },
          body: JSON.stringify(signedInsp),
        });
        assert.equal(subInspRes.status, 201);

        // Fund warranty on real Cardano Emulator Plutus V3 validator
        const funded = await fundCardanoWarranty({
          deviceId: dev.passportId,
          actorPkh: seller.pkh,
          buyerPkh: buyer.pkh,
          sellerPkh: seller.pkh,
          inspectorPkh: adjudicator.pkh,
          policyHash,
          evidenceCommitment: signedInsp.evidenceHash,
          collateralLovelace: "25000000",
          expiryMs,
          policySummary: "Power failure covered for 25 tADA",
        });
        assert.equal(funded.mode, "executed");
        if (funded.mode !== "executed") throw new Error("Expected executed");
        assert.equal(funded.tx.state, "confirmed");
        assert.equal(funded.tx.isEmulator, true);
        const warrantyId = funded.warrantyId;

        // Duplicate funding blocked
        await assert.rejects(
          () =>
            fundCardanoWarranty({
              deviceId: dev.passportId,
              actorPkh: seller.pkh,
              buyerPkh: buyer.pkh,
              sellerPkh: seller.pkh,
              inspectorPkh: adjudicator.pkh,
              policyHash,
              evidenceCommitment: signedInsp.evidenceHash,
              collateralLovelace: "25000000",
              expiryMs,
            }),
          /already has warranty/i
        );

        // Early refund rejected by Aiken validator
        await assert.rejects(
          () => refundCardanoWarranty({ warrantyId, actorPkh: seller.pkh }),
          /expiry/i
        );

        // Buyer opens claim + private fault stored off-chain
        const privateFaultText = "SECRET_BATTERY_SHORT_CIRCUIT_FAULT";
        const opened = await openCardanoClaim({
          warrantyId,
          actorPkh: buyer.pkh,
          baselineEvidenceId: "emu-insp-01",
          faultCode: "POWER_FAILURE",
          faultSummary: privateFaultText,
        });
        assert.equal(opened.mode, "executed");
        if (opened.mode !== "executed") throw new Error("Expected executed");
        assert.equal(opened.tx.state, "confirmed");
        const claimId = opened.claimId;

        // Public listings must NEVER expose private fault text
        const pubList = await listCardanoWarrantiesAndClaims();
        assert.equal(JSON.stringify(pubList).includes(privateFaultText), false);
        const pubDetails = await getCardanoWarrantyDetails(warrantyId);
        assert.equal(JSON.stringify(pubDetails).includes(privateFaultText), false);

        // Unauthorized seller cannot read private claim or adjudicate
        await assert.rejects(
          () => getPrivateClaimForInspector(claimId, seller.pkh),
          /Forbidden/i
        );
        await assert.rejects(
          () =>
            decideCardanoClaim({
              claimId,
              warrantyId,
              actorPkh: seller.pkh,
              decision: "APPROVE",
              decisionReason: "Unauthorized attempt",
            }),
          /named inspector/i
        );

        // Assigned adjudicator reads private fault and REJECTS claim -> warranty returns ACTIVE
        const privForInspector = await getPrivateClaimForInspector(
          claimId,
          adjudicator.pkh
        );
        assert.ok(privForInspector?.faultSummary.includes(privateFaultText));

        const rejected = await decideCardanoClaim({
          claimId,
          warrantyId,
          actorPkh: adjudicator.pkh,
          decision: "REJECT",
          decisionReason: "Liquid indicator triggered; outside warranty",
        });
        assert.equal(rejected.mode, "executed");
        if (rejected.mode !== "executed") throw new Error("Expected executed");
        assert.equal(rejected.tx.state, "confirmed");
        assert.equal(
          (await getCardanoWarrantyDetails(warrantyId))?.warranty.state,
          "ACTIVE"
        );

        // Buyer opens second claim -> Adjudicator APPROVES -> 25 tADA paid to buyer
        const opened2 = await openCardanoClaim({
          warrantyId,
          actorPkh: buyer.pkh,
          baselineEvidenceId: "emu-insp-01",
          faultCode: "POWER_FAILURE",
          faultSummary: "Confirmed motherboard power rail fault",
        });
        if (opened2.mode !== "executed") throw new Error("Expected executed");
        const approved = await decideCardanoClaim({
          claimId: opened2.claimId,
          warrantyId,
          actorPkh: adjudicator.pkh,
          decision: "APPROVE",
          decisionReason: "Verified power rail failure under coverage",
        });
        assert.equal(approved.mode, "executed");
        if (approved.mode !== "executed") throw new Error("Expected executed");
        assert.equal(approved.tx.state, "confirmed");
        assert.equal(approved.claimExport.claimId, opened2.claimId);

        const settledPaid = await getCardanoWarrantyDetails(warrantyId);
        assert.equal(settledPaid?.warranty.state, "PAID");
        assert.equal(settledPaid?.warranty.settlementReceipt?.state, "PAID");

        // Second device warranty -> advance emulator slots past expiry -> Seller REFUNDED
        const regRes2 = await fetch(`${upstream}/v1/devices`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${retailerToken}`,
          },
          body: JSON.stringify({
            model: "Fictional Atlas Mini",
            identifier: { type: "SERIAL", value: "M1234-EMU-002" },
          }),
        });
        const dev2 = (await regRes2.json()) as { passportId: string };
        const inspPayload2 = {
          ...inspPayload,
          evidenceId: "emu-insp-02",
          passportId: dev2.passportId,
        };
        const inspDigest2 = inspectionDigest(inspPayload2);
        await fetch(`${upstream}/v1/inspections`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${inspector.accessToken}`,
          },
          body: JSON.stringify({
            payload: inspPayload2,
            evidenceHash: inspDigest2.toString("hex"),
            signatureBase64: sign(null, inspDigest2, privateKey).toString("base64"),
          }),
        });

        const st2 = await getCardanoStatus();
        const funded2 = await fundCardanoWarranty({
          deviceId: dev2.passportId,
          actorPkh: seller.pkh,
          buyerPkh: buyer.pkh,
          sellerPkh: seller.pkh,
          inspectorPkh: adjudicator.pkh,
          policyHash,
          evidenceCommitment: inspDigest2.toString("hex"),
          collateralLovelace: "25000000",
          expiryMs: (st2.emulatorNowMs ?? Date.now()) + 30_000,
        });
        if (funded2.mode !== "executed") throw new Error("Expected executed");
        await advanceEmulatorLedger(100);
        const refunded = await refundCardanoWarranty({
          warrantyId: funded2.warrantyId,
          actorPkh: seller.pkh,
        });
        assert.equal(refunded.mode, "executed");
        if (refunded.mode !== "executed") throw new Error("Expected executed");
        assert.equal(refunded.tx.state, "confirmed");
        const settledRefund = await getCardanoWarrantyDetails(funded2.warrantyId);
        assert.equal(settledRefund?.warranty.state, "REFUNDED");
        assert.equal(settledRefund?.warranty.settlementReceipt?.state, "REFUNDED");

        console.log(
          "PASS CARDANO-02: End-to-end M1 Cardano Emulator + M2 Evidence Export + M3 Adapter verified"
        );
      } finally {
        resetCardanoEmulatorForTests();
        await backend.close();
      }
    }
  );
}
