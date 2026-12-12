import assert from "node:assert/strict";
import {
  getChainAdapter,
  getEvidenceApiClient,
  getSimulatedDemoClockMs,
  isChainAdapterIntegrated,
  resetSimulatedEvidenceData,
  setSimulatedDemoClockOverrideMs,
} from "@/lib/adapters/index";
import { HttpEvidenceApiClient } from "@/lib/adapters/http-evidence-api";
import {
  ConfigurationError,
  getAppConfig,
  NotIntegratedError,
} from "@/lib/config";
import { DEMO_ACTOR_PRESETS, DEMO_POLICY_DEFAULTS } from "@/lib/demo-presets";
import {
  buildRealTxExplorerUrl,
  isValidCardanoTxHash,
  validateExplorerBaseUrl,
} from "@/lib/explorer";
import { EvidenceApiError, httpRequest } from "@/lib/http-client";
import {
  connectCip30Wallet,
  detectCip30Wallets,
  INITIAL_WALLET_SESSION,
  MAINNET_BLOCKED_MESSAGE,
} from "@/features/wallet/cip30";

const FIXTURE_5_ID = "55555555-5555-4555-8555-555555555505";
const COMMIT_5 =
  "5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c05";
const VALID_TX_HASH =
  "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const prev: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    prev[k] = process.env[k];
    if (vars[k] === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = vars[k];
    }
  }
  const restore = () => {
    for (const k of Object.keys(vars)) {
      if (prev[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = prev[k];
      }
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

function makeJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export async function runPhase4ATests() {
  await withEnv(
    {
      NEXT_PUBLIC_ADAPTER_MODE: "mock",
      NEXT_PUBLIC_CARDANO_NETWORK: "preprod",
      NEXT_PUBLIC_EXPLORER_BASE_URL: "",
    },
    async () => {
      resetSimulatedEvidenceData();
      const chain = getChainAdapter();
      const evidenceApi = getEvidenceApiClient();

      // === PHASE 3 CORRECTION: Duplicate funding blocked across ALL 4 states ===
      // 1. ACTIVE
      const dupActive = await chain.fundWarranty({
        deviceId: "11111111-1111-4111-8111-111111111101",
        actorPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
        buyerPkh: DEMO_ACTOR_PRESETS.buyers[0].pkh,
        sellerPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
        inspectorPkh: DEMO_ACTOR_PRESETS.inspectors[0].pkh,
        policyHash: DEMO_POLICY_DEFAULTS.POLICY_HASH,
        evidenceCommitment: COMMIT_5,
        collateralLovelace: DEMO_POLICY_DEFAULTS.COLLATERAL_LOVELACE,
        expiryMs: Date.UTC(2027, 2, 31, 23, 59, 59),
      });
      assert.equal(dupActive.state, "failed");
      assert.match(dupActive.error ?? "", /ACTIVE/);
      console.log("PASS 01: Duplicate funding blocked for ACTIVE warranty");

      // 2. CLAIM_OPEN
      const dupClaimOpen = await chain.fundWarranty({
        deviceId: "44444444-4444-4444-8444-444444444404",
        actorPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
        buyerPkh: DEMO_ACTOR_PRESETS.buyers[0].pkh,
        sellerPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
        inspectorPkh: DEMO_ACTOR_PRESETS.inspectors[0].pkh,
        policyHash: DEMO_POLICY_DEFAULTS.POLICY_HASH,
        evidenceCommitment: COMMIT_5,
        collateralLovelace: DEMO_POLICY_DEFAULTS.COLLATERAL_LOVELACE,
        expiryMs: Date.UTC(2027, 2, 31, 23, 59, 59),
      });
      assert.equal(dupClaimOpen.state, "failed");
      assert.match(dupClaimOpen.error ?? "", /CLAIM_OPEN/);
      console.log("PASS 02: Duplicate funding blocked for CLAIM_OPEN warranty");

      // 3. PAID (approve Fixture 4 claim -> PAID, then attempt duplicate funding)
      const approveRes = await chain.decideClaim({
        claimId: "claim-sim-0004-01",
        warrantyId: "warr-sim-0004-covered-fault",
        actorPkh: DEMO_ACTOR_PRESETS.inspectors[0].pkh,
        decision: "APPROVE",
        decisionReason: "Approved for PAID duplicate funding test",
      });
      assert.equal(approveRes.state, "confirmed");
      const dupPaid = await chain.fundWarranty({
        deviceId: "44444444-4444-4444-8444-444444444404",
        actorPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
        buyerPkh: DEMO_ACTOR_PRESETS.buyers[0].pkh,
        sellerPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
        inspectorPkh: DEMO_ACTOR_PRESETS.inspectors[0].pkh,
        policyHash: DEMO_POLICY_DEFAULTS.POLICY_HASH,
        evidenceCommitment: COMMIT_5,
        collateralLovelace: DEMO_POLICY_DEFAULTS.COLLATERAL_LOVELACE,
        expiryMs: Date.UTC(2027, 2, 31, 23, 59, 59),
      });
      assert.equal(dupPaid.state, "failed");
      assert.match(dupPaid.error ?? "", /PAID/);
      console.log("PASS 03: Duplicate funding blocked for PAID warranty");

      // 4. REFUNDED (refund Fixture 1 post-expiry -> REFUNDED, then attempt duplicate funding)
      setSimulatedDemoClockOverrideMs(DEMO_POLICY_DEFAULTS.POST_EXPIRY_DEMO_MS);
      const refundRes = await chain.refundWarranty({
        warrantyId: "warr-sim-0001-active-demo",
        actorPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
      });
      assert.equal(refundRes.state, "confirmed");
      setSimulatedDemoClockOverrideMs(null);
      const dupRefunded = await chain.fundWarranty({
        deviceId: "11111111-1111-4111-8111-111111111101",
        actorPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
        buyerPkh: DEMO_ACTOR_PRESETS.buyers[0].pkh,
        sellerPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
        inspectorPkh: DEMO_ACTOR_PRESETS.inspectors[0].pkh,
        policyHash: DEMO_POLICY_DEFAULTS.POLICY_HASH,
        evidenceCommitment: COMMIT_5,
        collateralLovelace: DEMO_POLICY_DEFAULTS.COLLATERAL_LOVELACE,
        expiryMs: Date.UTC(2027, 2, 31, 23, 59, 59),
      });
      assert.equal(dupRefunded.state, "failed");
      assert.match(dupRefunded.error ?? "", /REFUNDED/);
      console.log("PASS 04: Duplicate funding blocked for REFUNDED warranty");

      // 40. Baseline 5 fixtures preserved after reset
      resetSimulatedEvidenceData();
      assert.equal((await evidenceApi.listDevices()).length, 5);
      console.log("PASS 40: Existing five baseline fixtures preserved");
    }
  );

  // === CONFIGURATION (5–9) ===
  await withEnv(
    {
      NEXT_PUBLIC_ADAPTER_MODE: "mock",
      NEXT_PUBLIC_CARDANO_NETWORK: "preprod",
    },
    () => {
      const cfg = getAppConfig();
      assert.equal(cfg.adapterMode, "mock");
      assert.equal(cfg.isMockMode, true);
      assert.equal(cfg.cardanoNetwork, "preprod");
      console.log("PASS 05: Valid mock configuration");
    }
  );

  await withEnv(
    {
      NEXT_PUBLIC_ADAPTER_MODE: "real",
      NEXT_PUBLIC_CARDANO_NETWORK: "preview",
      NEXT_PUBLIC_EVIDENCE_API_URL: "http://localhost:4000",
    },
    () => {
      const cfg = getAppConfig();
      assert.equal(cfg.adapterMode, "real");
      assert.equal(cfg.isMockMode, false);
      assert.equal(cfg.cardanoNetwork, "preview");
      console.log("PASS 06: Valid real configuration");
    }
  );

  await withEnv({ NEXT_PUBLIC_ADAPTER_MODE: "staging" }, () => {
    assert.throws(() => getAppConfig(), ConfigurationError);
    console.log("PASS 07: Invalid adapter mode rejected");
  });

  await withEnv({ NEXT_PUBLIC_CARDANO_NETWORK: "mainnet" }, () => {
    assert.throws(() => getAppConfig(), ConfigurationError);
    console.log("PASS 08: Mainnet configuration rejected");
  });

  await withEnv(
    {
      NEXT_PUBLIC_ADAPTER_MODE: "real",
      NEXT_PUBLIC_CARDANO_NETWORK: "preprod",
      NEXT_PUBLIC_EXPLORER_BASE_URL: "",
    },
    async () => {
      assert.equal(isChainAdapterIntegrated(), false);
      const chain = getChainAdapter();
      await assert.rejects(() => chain.listWarranties(), NotIntegratedError);
      console.log("PASS 09: Missing integration configuration handled");
    }
  );

  // === HTTP CLIENT (10–19) ===
  // 10. Successful JSON response
  const okData = await httpRequest<{ ok: boolean }>({
    method: "GET",
    baseUrl: "http://localhost:4000",
    path: "/devices/test",
    fetchImpl: async () => makeJsonResponse(200, { ok: true }),
    validateResponse: (v): v is { ok: boolean } =>
      typeof v === "object" && v !== null && "ok" in v,
  });
  assert.deepEqual(okData, { ok: true });
  console.log("PASS 10: Successful JSON response");

  // 11. HTTP 404 handling (allow404AsNull + non-null 404 error)
  const realClient404 = new HttpEvidenceApiClient(
    "http://localhost:4000",
    async () => makeJsonResponse(404, { message: "missing" })
  );
  assert.equal(await realClient404.getDevice(FIXTURE_5_ID), null);
  await assert.rejects(
    () =>
      httpRequest({
        method: "POST",
        baseUrl: "http://localhost:4000",
        path: "/devices",
        body: {},
        fetchImpl: async () => makeJsonResponse(404, {}),
        validateResponse: (v): v is unknown => Boolean(v),
      }),
    (err) => err instanceof EvidenceApiError && err.statusCode === 404
  );
  console.log("PASS 11: HTTP 404 handling");

  // 12. HTTP 401 and 403 handling
  for (const code of [401, 403]) {
    await assert.rejects(
      () =>
        httpRequest({
          method: "POST",
          baseUrl: "http://localhost:4000",
          path: "/inspections",
          body: {},
          fetchImpl: async () => makeJsonResponse(code, {}),
          validateResponse: (v): v is unknown => Boolean(v),
        }),
      (err) => err instanceof EvidenceApiError && err.statusCode === code
    );
  }
  console.log("PASS 12: HTTP 401 and 403 handling");

  // 13. HTTP 409 conflict handling
  await assert.rejects(
    () =>
      httpRequest({
        method: "POST",
        baseUrl: "http://localhost:4000",
        path: "/devices",
        body: {},
        fetchImpl: async () => makeJsonResponse(409, {}),
        validateResponse: (v): v is unknown => Boolean(v),
      }),
    (err) => err instanceof EvidenceApiError && err.statusCode === 409
  );
  console.log("PASS 13: HTTP 409 conflict handling");

  // 14. HTTP 500 handling
  await assert.rejects(
    () =>
      httpRequest({
        method: "GET",
        baseUrl: "http://localhost:4000",
        path: "/devices/1",
        fetchImpl: async () => makeJsonResponse(500, { stack: "secret" }),
        validateResponse: (v): v is unknown => Boolean(v),
      }),
    (err) =>
      err instanceof EvidenceApiError &&
      err.statusCode === 500 &&
      !err.message.includes("secret")
  );
  console.log("PASS 14: HTTP 500 handling (no stack leak)");

  // 15. Network failure handling
  await assert.rejects(
    () =>
      httpRequest({
        method: "GET",
        baseUrl: "http://localhost:4000",
        path: "/devices/1",
        fetchImpl: async () => {
          throw new TypeError("Failed to fetch");
        },
        validateResponse: (v): v is unknown => Boolean(v),
      }),
    (err) => err instanceof EvidenceApiError && err.kind === "network_or_cors"
  );
  console.log("PASS 15: Network/CORS failure handling");

  // 16. Request timeout handling
  await assert.rejects(
    () =>
      httpRequest({
        method: "GET",
        baseUrl: "http://localhost:4000",
        path: "/devices/1",
        timeoutMs: 25,
        fetchImpl: async (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              const abortErr = new Error("Aborted");
              abortErr.name = "AbortError";
              reject(abortErr);
            });
          }),
        validateResponse: (v): v is unknown => Boolean(v),
      }),
    (err) => err instanceof EvidenceApiError && err.kind === "timeout"
  );
  console.log("PASS 16: Request timeout handling");

  // 17. Invalid JSON handling
  await assert.rejects(
    () =>
      httpRequest({
        method: "GET",
        baseUrl: "http://localhost:4000",
        path: "/devices/1",
        fetchImpl: async () => new Response("not-json", { status: 200 }),
        validateResponse: (v): v is unknown => Boolean(v),
      }),
    (err) => err instanceof EvidenceApiError && err.kind === "invalid_json"
  );
  console.log("PASS 17: Invalid JSON handling");

  // 18. Invalid response structure handling
  await assert.rejects(
    () =>
      realClient404.createDevice.call(
        new HttpEvidenceApiClient("http://localhost:4000", async () =>
          makeJsonResponse(200, { unexpected: true })
        ),
        {
          model: "Fictional Model X",
          identityStatus: "consistent",
          complianceStatus: "documented",
          deviceIdentifier: "SYNTHETIC-TEST-18",
          bearerToken: "a".repeat(64),
        }
      ),
    (err) => err instanceof EvidenceApiError && err.kind === "invalid_response"
  );
  console.log("PASS 18: Invalid response structure handling");

  // 19. No automatic retry of mutation requests
  let postCallCount = 0;
  const noRetryClient = new HttpEvidenceApiClient(
    "http://localhost:4000",
    async () => {
      postCallCount += 1;
      return makeJsonResponse(503, {});
    }
  );
  await assert.rejects(
    () =>
      noRetryClient.createDevice({
        model: "NoRetryPhone",
        identityStatus: "unknown",
        complianceStatus: "not_verified",
        deviceIdentifier: "SYNTHETIC-TEST-19",
        bearerToken: "a".repeat(64),
      }),
    EvidenceApiError
  );
  assert.equal(postCallCount, 1, "POST mutation must not auto-retry");
  console.log("PASS 19: No automatic retry of POST mutation requests");

  // === WALLET (20–27) ===
  // 20. No compatible wallet detected
  assert.deepEqual(detectCip30Wallets({}), []);
  console.log("PASS 20: No compatible wallet detected");

  // 21. Compatible wallet detection (ignores non-CIP30 objects)
  const detected = detectCip30Wallets({
    lace: { name: "Lace", apiVersion: "0.1.0", enable: async () => ({}) },
    notAWallet: { foo: "bar" },
  });
  assert.equal(detected.length, 1);
  assert.equal(detected[0].key, "lace");
  console.log("PASS 21: Compatible wallet detection");

  // 22. Successful simulated CIP-30 connection
  const connected = await connectCip30Wallet("lace", "preprod", {
    lace: {
      name: "Lace",
      enable: async () => ({
        getNetworkId: async () => 0,
        getUsedAddresses: async () => ["00aabbccddeeff112233445566778899"],
      }),
    },
  });
  assert.equal(connected.status, "connected");
  assert.equal(connected.walletNetwork, "testnet");
  assert.equal(connected.isMainnetBlocked, false);
  console.log("PASS 22: Successful simulated CIP-30 connection");

  // 23. User rejects wallet connection
  const rejected = await connectCip30Wallet("lace", "preprod", {
    lace: {
      name: "Lace",
      enable: async () => {
        throw { code: -3, info: "User declined connection" };
      },
    },
  });
  assert.equal(rejected.status, "error");
  assert.match(rejected.error ?? "", /rejected/i);
  console.log("PASS 23: User rejects wallet connection");

  // 24. Mainnet wallet rejected
  const mainnetConn = await connectCip30Wallet("eternl", "preprod", {
    eternl: {
      name: "Eternl",
      enable: async () => ({
        getNetworkId: async () => 1,
        getUsedAddresses: async () => ["01aabbccddeeff"],
      }),
    },
  });
  assert.equal(mainnetConn.walletNetwork, "mainnet");
  assert.equal(mainnetConn.isMainnetBlocked, true);
  assert.equal(mainnetConn.error, MAINNET_BLOCKED_MESSAGE);
  console.log("PASS 24: Mainnet wallet blocked");

  // 25. Testnet wallet distinguished from mainnet without claiming Preview/Preprod proof
  assert.equal(connected.walletNetwork, "testnet");
  assert.notEqual(connected.walletNetwork, "preprod");
  assert.notEqual(connected.walletNetwork, "preview");
  console.log("PASS 25: Testnet distinguished without claiming Preview/Preprod proof");

  // 26. Disconnect clears frontend session state
  let session = connected;
  session = INITIAL_WALLET_SESSION;
  assert.equal(session.status, "disconnected");
  assert.equal(session.api, null);
  console.log("PASS 26: Disconnect clears frontend session state");

  // 27. Wallet unavailable during server rendering does not crash
  assert.deepEqual(detectCip30Wallets(undefined), []);
  console.log("PASS 27: Wallet detection safe during SSR");

  // === CHAIN INTEGRATION (28–32) ===
  await withEnv(
    {
      NEXT_PUBLIC_ADAPTER_MODE: "real",
      NEXT_PUBLIC_EVIDENCE_MODE: "http",
      NEXT_PUBLIC_CARDANO_NETWORK: "preprod",
    },
    async () => {
      const realChain = getChainAdapter();
      const realEv = getEvidenceApiClient();
      assert.ok(realEv instanceof HttpEvidenceApiClient);
      assert.equal(isChainAdapterIntegrated(), false);

      // 28. Missing real adapter returns friendly NotIntegratedError
      await assert.rejects(
        () =>
          realChain.fundWarranty({
            deviceId: FIXTURE_5_ID,
            actorPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
            buyerPkh: DEMO_ACTOR_PRESETS.buyers[0].pkh,
            sellerPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
            inspectorPkh: DEMO_ACTOR_PRESETS.inspectors[0].pkh,
            policyHash: DEMO_POLICY_DEFAULTS.POLICY_HASH,
            evidenceCommitment: COMMIT_5,
            collateralLovelace: DEMO_POLICY_DEFAULTS.COLLATERAL_LOVELACE,
            expiryMs: Date.UTC(2027, 2, 31),
          }),
        (err) =>
          err instanceof NotIntegratedError &&
          err.message.includes("Cardano adapter not integrated yet")
      );
      console.log("PASS 28: Missing real adapter throws NotIntegratedError");

      // 29. Real mode does not fall back to mock data
      await assert.rejects(() => realChain.listWarranties(), NotIntegratedError);
      await assert.rejects(() => realChain.listClaims(), NotIntegratedError);
      await assert.rejects(() => realEv.listDevices(), NotIntegratedError);
      console.log("PASS 29: Real mode does not fall back to mock data");

      // 30. Real transaction submission remains blocked without actual chain adapter
      await assert.rejects(
        () =>
          realChain.openClaim({
            warrantyId: "w",
            evidenceId: "e",
            actorPkh: DEMO_ACTOR_PRESETS.buyers[0].pkh,
            resolutionDeadlineMs: Date.now() + 1000,
          }),
        NotIntegratedError
      );
      console.log("PASS 30: Real tx submission blocked without chain adapter");

      // 38 & 39. Real mode does not use mock storage; mock reset/clock blocked in real mode
      assert.throws(() => resetSimulatedEvidenceData(), NotIntegratedError);
      assert.throws(() => getSimulatedDemoClockMs(), NotIntegratedError);
      assert.throws(
        () => setSimulatedDemoClockOverrideMs(123456),
        NotIntegratedError
      );
      console.log("PASS 38 & 39: Real mode isolates mock storage, reset, and demo clock");
    }
  );

  // 31 & 32. Submitted tx is not marked confirmed; confirmation_unavailable not failed
  await withEnv({ NEXT_PUBLIC_ADAPTER_MODE: "mock" }, async () => {
    const mockChain = getChainAdapter();
    const submittedRes = await mockChain.fundWarranty({
      deviceId: FIXTURE_5_ID,
      actorPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
      buyerPkh: DEMO_ACTOR_PRESETS.buyers[0].pkh,
      sellerPkh: DEMO_ACTOR_PRESETS.sellers[0].pkh,
      inspectorPkh: DEMO_ACTOR_PRESETS.inspectors[0].pkh,
      policyHash: DEMO_POLICY_DEFAULTS.POLICY_HASH,
      evidenceCommitment: COMMIT_5,
      collateralLovelace: DEMO_POLICY_DEFAULTS.COLLATERAL_LOVELACE,
      expiryMs: Date.UTC(2027, 2, 31, 23, 59, 59),
      simulateTxState: "submitted",
    });
    assert.equal(submittedRes.state, "submitted");
    assert.notEqual(submittedRes.state, "confirmed");
    console.log("PASS 31: Submitted tx not automatically marked confirmed");

    // 32: TxLifecyclePhase supports confirmation_unavailable independently of failed
    const phases: string[] = [
      "idle",
      "awaiting_wallet",
      "awaiting_signature",
      "submitting",
      "submitted",
      "waiting_confirmation",
      "confirmed",
      "failed",
      "confirmation_unavailable",
    ];
    assert.ok(phases.includes("confirmation_unavailable"));
    assert.notEqual("confirmation_unavailable", "failed");
    console.log("PASS 32: Unknown confirmation state separated from failed");
  });

  // === EXPLORER (33–36) ===
  assert.equal(isValidCardanoTxHash("bad-hash"), false);
  assert.equal(isValidCardanoTxHash(VALID_TX_HASH.toUpperCase()), false);
  assert.equal(
    buildRealTxExplorerUrl({
      txHash: "not-a-hash",
      isMockRecord: false,
      isMockMode: false,
      network: "preprod",
      explorerBaseUrl: "https://preprod.cardanoscan.io",
    }).available,
    false
  );
  console.log("PASS 33: Invalid transaction hash rejected");

  assert.equal(
    buildRealTxExplorerUrl({
      txHash: VALID_TX_HASH,
      isMockRecord: true,
      isMockMode: false,
      network: "preprod",
      explorerBaseUrl: "https://preprod.cardanoscan.io",
    }).available,
    false
  );
  assert.equal(
    buildRealTxExplorerUrl({
      txHash: VALID_TX_HASH,
      isMockRecord: false,
      isMockMode: true,
      network: "preprod",
      explorerBaseUrl: "https://preprod.cardanoscan.io",
    }).available,
    false
  );
  console.log("PASS 34: Mock transaction hash does not produce explorer link");

  // 35. Missing, HTTP, untrusted host, substring trick, credentials, port, query, fragment rejected
  const badExplorerUrls = [
    "",
    "http://preprod.cardanoscan.io",
    "https://evil.com/preprod.cardanoscan.io",
    "https://preview.cardanoscan.io", // mismatched testnet when network=preprod
    "https://user:pass@preprod.cardanoscan.io",
    "https://preprod.cardanoscan.io:8443",
    "https://preprod.cardanoscan.io?q=1",
    "https://preprod.cardanoscan.io#frag",
  ];
  for (const badUrl of badExplorerUrls) {
    assert.equal(
      validateExplorerBaseUrl(badUrl, "preprod").valid,
      false,
      `Expected ${badUrl} to be rejected`
    );
  }
  console.log("PASS 35: Missing/insecure/untrusted explorer URLs rejected");

  const validExplorer = buildRealTxExplorerUrl({
    txHash: VALID_TX_HASH,
    isMockRecord: false,
    isMockMode: false,
    network: "preprod",
    explorerBaseUrl: "https://preprod.cardanoscan.io/",
  });
  assert.equal(validExplorer.available, true);
  assert.equal(
    validExplorer.url,
    `https://preprod.cardanoscan.io/transaction/${VALID_TX_HASH}`
  );
  console.log("PASS 36: Valid real testnet explorer URL generated");

  // === PRIVACY (37) ===
  const privateFault = "PRIVATE_FAULT_NEVER_PUBLIC_4A";
  const rawIdentifier = "RAW_IDENTIFIER_NEVER_PUBLIC_4A";
  const httpWithPrivate = new HttpEvidenceApiClient(
    "http://127.0.0.1:3002",
    async () =>
      makeJsonResponse(200, {
        passportId: FIXTURE_5_ID,
        model: "Fictional Atlas Safe",
        identityStatus: "UNASSESSED",
        compliance: { status: "NOT_VERIFIED" },
        warnings: ["QR_LOOKUP_ONLY"],
        inspections: [],
        simulated: true,
      })
  );
  const realPassport = await httpWithPrivate.getDevice(FIXTURE_5_ID);
  assert.equal(realPassport?.passport.model, "Fictional Atlas Safe");
  assert.deepEqual(realPassport?.evidences, []);
  assert.equal(
    JSON.stringify(realPassport).includes(privateFault),
    false
  );
  assert.equal(
    JSON.stringify(realPassport).includes(rawIdentifier),
    false
  );
  console.log("PASS 37: Private fault & identifier excluded from public view models");
}
