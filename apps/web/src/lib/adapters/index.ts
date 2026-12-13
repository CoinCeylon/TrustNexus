/**
 * Centralized adapter factory for TrueCircuit.
 *
 * Independent Mode Isolation:
 * - Evidence mode (`NEXT_PUBLIC_EVIDENCE_MODE`):
 *   - "mock": returns MockEvidenceApiClient.
 *   - "http": returns HttpEvidenceApiClient (using `/api/evidence` in the browser
 *     or validated local `EVIDENCE_API_UPSTREAM` on SSR). Never falls back to mock.
 * - Chain adapter mode (`NEXT_PUBLIC_ADAPTER_MODE`):
 *   - "mock" + evidence "mock": returns MockChainAdapter.
 *   - "mock" + evidence "http": returns HttpModeBlockedChainBoundary (blocks mock
 *     warranty/claim mutations against backend passports).
 *   - "real": returns RealChainAdapterBoundary (awaits Phase 4B.2).
 * - Mock reset & demo clock helpers throw NotIntegratedError whenever full mock
 *   mode is inactive.
 */

import { HttpEvidenceApiClient } from "@/lib/adapters/http-evidence-api";
import { MockChainAdapter } from "@/lib/adapters/mock-chain-adapter";
import { MockEvidenceApiClient } from "@/lib/adapters/mock-evidence-api";
import { RealCardanoChainAdapter } from "@/lib/adapters/real-cardano-adapter";
import {
  HttpModeBlockedChainBoundary,
  RealChainAdapterBoundary,
} from "@/lib/adapters/real-chain-adapter";
import type { ChainAdapter, EvidenceApiClient } from "@/lib/adapters/types";
import {
  assertMockModeOnly,
  getAppConfig,
  parseEvidenceUpstreamUrl,
} from "@/lib/config";
import {
  getMockClockNowMs,
  getMockClockOverrideMs,
  setMockClockOverrideMs,
} from "@/lib/mock/mock-store";

const mockEvidenceClient = new MockEvidenceApiClient();
const mockChainAdapter = new MockChainAdapter();
const realCardanoAdapter = new RealCardanoChainAdapter();
const realChainBoundary = new RealChainAdapterBoundary();
const httpBlockedChainBoundary = new HttpModeBlockedChainBoundary();

export function getHttpEvidenceBaseUrl(): string {
  if (typeof window !== "undefined") {
    return "/api/evidence";
  }
  return parseEvidenceUpstreamUrl(process.env.EVIDENCE_API_UPSTREAM);
}

export function getEvidenceApiClient(): EvidenceApiClient {
  const config = getAppConfig();
  if (config.isEvidenceMockMode) {
    return mockEvidenceClient;
  }
  return new HttpEvidenceApiClient(getHttpEvidenceBaseUrl());
}

export function getHttpEvidenceApiClient(): HttpEvidenceApiClient {
  return new HttpEvidenceApiClient(getHttpEvidenceBaseUrl());
}

export function getChainAdapter(): ChainAdapter {
  const config = getAppConfig();
  if (config.isMockMode) {
    return mockChainAdapter;
  }
  if (config.isChainMockMode && !config.isEvidenceMockMode) {
    return httpBlockedChainBoundary;
  }
  if (config.isCardanoConfigured) {
    return realCardanoAdapter;
  }
  return realChainBoundary;
}

export function isChainAdapterIntegrated(): boolean {
  const config = getAppConfig();
  return config.isMockMode || config.isCardanoConfigured;
}

/**
 * Mock-only helper for resetting Phase 2 & 3 simulated data.
 * Throws NotIntegratedError when full mock mode is inactive.
 */
export function resetSimulatedEvidenceData(): void {
  assertMockModeOnly("Resetting simulated mock data");
  mockEvidenceClient.resetSimulatedState();
}

export function getSimulatedEvidenceCounts() {
  assertMockModeOnly("Reading simulated mock addition counts");
  return mockEvidenceClient.getSimulatedAdditionCounts();
}

/**
 * Mock-only demo clock helpers (blocked when full mock mode is inactive).
 */
export function getSimulatedDemoClockMs(): number {
  assertMockModeOnly("Simulated demo clock");
  return getMockClockNowMs();
}

export function getSimulatedDemoClockOverrideMs(): number | null {
  assertMockModeOnly("Simulated demo clock");
  return getMockClockOverrideMs();
}

export function setSimulatedDemoClockOverrideMs(ms: number | null): void {
  assertMockModeOnly("Simulated demo clock");
  setMockClockOverrideMs(ms);
}

export {
  probeEvidenceApiReachability,
  type ApiReachabilityState,
} from "@/lib/adapters/http-evidence-api";
export { EvidenceApiError } from "@/lib/http-client";
export type {
  ChainAdapter,
  CreateDeviceInput,
  CreateInspectionInput,
  DecideClaimInput,
  DeviceDetailsResult,
  EvidenceApiClient,
  FundWarrantyInput,
  OpenClaimInput,
  PrivateClaimEvidence,
  RefundWarrantyInput,
  SubmitClaimEvidenceInput,
  VerifyEvidenceInput,
  VerifyEvidenceResult,
  WarrantyDetailsResult,
} from "@/lib/adapters/types";
