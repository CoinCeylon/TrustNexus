import assert from "node:assert/strict";
import test from "node:test";
import {
  getChainAdapter,
  getEvidenceApiClient,
  resetSimulatedEvidenceData,
  setSimulatedDemoClockOverrideMs,
} from "../../apps/web/src/lib/adapters/index.ts";
import { NotIntegratedError } from "../../apps/web/src/lib/config.ts";

const fixtureId = "11111111-1111-4111-8111-111111111101";

test("HTTP lookup cannot return a mock passport on a missing record or an outage", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: "NOT_FOUND" }, { status: 404 }));
  const originalEvidence = process.env.NEXT_PUBLIC_EVIDENCE_MODE;
  const originalChain = process.env.NEXT_PUBLIC_ADAPTER_MODE;
  const originalUpstream = process.env.EVIDENCE_API_UPSTREAM;
  t.after(() => {
    for (const [name, value] of Object.entries({
      NEXT_PUBLIC_EVIDENCE_MODE: originalEvidence,
      NEXT_PUBLIC_ADAPTER_MODE: originalChain,
      EVIDENCE_API_UPSTREAM: originalUpstream,
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  process.env.NEXT_PUBLIC_EVIDENCE_MODE = "mock";
  process.env.NEXT_PUBLIC_ADAPTER_MODE = "mock";
  resetSimulatedEvidenceData();
  assert.equal((await getEvidenceApiClient().getDevice(fixtureId))?.passport.deviceId, fixtureId);

  process.env.NEXT_PUBLIC_EVIDENCE_MODE = "http";
  process.env.EVIDENCE_API_UPSTREAM = "http://127.0.0.1:3002";
  const http = getEvidenceApiClient();
  assert.equal(await http.getDevice(fixtureId), null);
  assert.equal(globalThis.fetch.mock.callCount(), 1);
  globalThis.fetch.mock.mockImplementation(async () => {
    throw new TypeError("Synthetic network outage");
  });
  await assert.rejects(() => http.getDevice(fixtureId), { kind: "network_or_cors" });
  assert.equal(globalThis.fetch.mock.callCount(), 2);

  for (const chainMode of ["mock", "real"]) {
    process.env.NEXT_PUBLIC_ADAPTER_MODE = chainMode;
    assert.throws(() => resetSimulatedEvidenceData(), NotIntegratedError);
    assert.throws(() => setSimulatedDemoClockOverrideMs(123), NotIntegratedError);
    await assert.rejects(() => getChainAdapter().getWarrantyState("warr-sim-0001-active-demo"), NotIntegratedError);
  }
});
