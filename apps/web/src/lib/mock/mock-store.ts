/**
 * Unified browser-only mock state store behind MockEvidenceApiClient and MockChainAdapter.
 *
 * Architecture & Limitations:
 * - Preserves the 5 baseline device passports, 5 baseline inspection evidences,
 *   2 baseline warranties, and 1 baseline open claim without mutating readonly constants.
 * - Stores user-triggered Phase 2–3 additions and state transitions in browser
 *   window.localStorage ("truecircuit.mock.state.v2") so Retailer, Buyer,
 *   Warranty Details, and Claims views share consistent state across routes/reloads.
 * - During Next.js SSR (typeof window === "undefined"), localStorage is never accessed;
 *   SSR renders baseline fixtures cleanly without hydration errors.
 * - Browser-local mock state is NOT authoritative, secure, or shared across users/browsers.
 */

import {
  MOCK_CLAIMS,
  MOCK_DEVICE_PASSPORTS,
  MOCK_INSPECTION_EVIDENCES,
  MOCK_PRIVATE_CLAIM_EVIDENCES,
  MOCK_WARRANTIES,
  type PrivateClaimEvidenceRecord,
} from "@/lib/mock/fixtures";
import type {
  Claim,
  DevicePassport,
  InspectionEvidence,
  Warranty,
} from "@/types/shared.temp";

const STORAGE_KEY = "truecircuit.mock.state.v2";
const LEGACY_PHASE2_KEY = "truecircuit.mock.evidence.v1";

interface PersistedMockState {
  addedDevices: DevicePassport[];
  addedEvidences: InspectionEvidence[];
  privateClaimEvidences: PrivateClaimEvidenceRecord[];
  addedWarranties: Warranty[];
  warrantyOverrides: Record<string, Partial<Warranty>>;
  addedClaims: Claim[];
  claimOverrides: Record<string, Partial<Claim>>;
  demoClockOverrideMs: number | null;
}

const EMPTY_STATE: PersistedMockState = {
  addedDevices: [],
  addedEvidences: [],
  privateClaimEvidences: [],
  addedWarranties: [],
  warrantyOverrides: {},
  addedClaims: [],
  claimOverrides: {},
  demoClockOverrideMs: null,
};

let inMemoryFallback: PersistedMockState = structuredCloneState(EMPTY_STATE);

function structuredCloneState(state: PersistedMockState): PersistedMockState {
  return {
    addedDevices: state.addedDevices.map(cloneDevice),
    addedEvidences: state.addedEvidences.map(cloneEvidence),
    privateClaimEvidences: state.privateClaimEvidences.map((p) => ({ ...p })),
    addedWarranties: state.addedWarranties.map((w) => ({ ...w })),
    warrantyOverrides: { ...state.warrantyOverrides },
    addedClaims: state.addedClaims.map((c) => ({ ...c })),
    claimOverrides: { ...state.claimOverrides },
    demoClockOverrideMs: state.demoClockOverrideMs,
  };
}

function cloneDevice(device: DevicePassport): DevicePassport {
  return {
    ...device,
    evidenceIds: [...device.evidenceIds],
  };
}

function cloneEvidence(ev: InspectionEvidence): InspectionEvidence {
  return {
    ...ev,
    findings: ev.findings.map((f) => ({ ...f })),
    limitations: ev.limitations ? [...ev.limitations] : undefined,
  };
}

function readState(): PersistedMockState {
  if (typeof window === "undefined") {
    return inMemoryFallback;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return structuredCloneState(EMPTY_STATE);
    }
    const parsed = JSON.parse(raw) as Partial<PersistedMockState>;
    return {
      addedDevices: Array.isArray(parsed.addedDevices)
        ? parsed.addedDevices
        : [],
      addedEvidences: Array.isArray(parsed.addedEvidences)
        ? parsed.addedEvidences
        : [],
      privateClaimEvidences: Array.isArray(parsed.privateClaimEvidences)
        ? parsed.privateClaimEvidences
        : [],
      addedWarranties: Array.isArray(parsed.addedWarranties)
        ? parsed.addedWarranties
        : [],
      warrantyOverrides:
        parsed.warrantyOverrides && typeof parsed.warrantyOverrides === "object"
          ? parsed.warrantyOverrides
          : {},
      addedClaims: Array.isArray(parsed.addedClaims) ? parsed.addedClaims : [],
      claimOverrides:
        parsed.claimOverrides && typeof parsed.claimOverrides === "object"
          ? parsed.claimOverrides
          : {},
      demoClockOverrideMs:
        typeof parsed.demoClockOverrideMs === "number"
          ? parsed.demoClockOverrideMs
          : null,
    };
  } catch {
    return inMemoryFallback;
  }
}

function writeState(next: PersistedMockState): void {
  inMemoryFallback = structuredCloneState(next);
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota/security errors; inMemoryFallback remains active.
  }
}

export function getMockClockNowMs(): number {
  const state = readState();
  return state.demoClockOverrideMs ?? Date.now();
}

export function getMockClockOverrideMs(): number | null {
  return readState().demoClockOverrideMs;
}

export function setMockClockOverrideMs(ms: number | null): void {
  const current = readState();
  writeState({
    ...current,
    demoClockOverrideMs: ms,
  });
}

export function getAllMockDevices(): DevicePassport[] {
  const { addedDevices, addedEvidences } = readState();
  const combined = [
    ...MOCK_DEVICE_PASSPORTS.map(cloneDevice),
    ...addedDevices.map(cloneDevice),
  ];

  return combined.map((device) => {
    const extraEvidenceIds = addedEvidences
      .filter((ev) => ev.deviceId === device.deviceId)
      .map((ev) => ev.evidenceId)
      .filter((id) => !device.evidenceIds.includes(id));

    return {
      ...device,
      evidenceIds: [...device.evidenceIds, ...extraEvidenceIds],
    };
  });
}

export function getAllMockEvidences(): InspectionEvidence[] {
  const { addedEvidences } = readState();
  return [
    ...MOCK_INSPECTION_EVIDENCES.map(cloneEvidence),
    ...addedEvidences.map(cloneEvidence),
  ];
}

export function getAllPrivateClaimEvidences(): PrivateClaimEvidenceRecord[] {
  const { privateClaimEvidences } = readState();
  return [
    ...MOCK_PRIVATE_CLAIM_EVIDENCES.map((p) => ({ ...p })),
    ...privateClaimEvidences.map((p) => ({ ...p })),
  ];
}

export function appendPrivateClaimEvidence(
  record: PrivateClaimEvidenceRecord
): void {
  const current = readState();
  const exists = current.privateClaimEvidences.some(
    (p) => p.evidenceId === record.evidenceId
  );
  if (exists) return;
  writeState({
    ...current,
    privateClaimEvidences: [
      ...current.privateClaimEvidences,
      { ...record },
    ],
  });
}

export function getAllMockWarranties(): Warranty[] {
  const { addedWarranties, warrantyOverrides } = readState();
  const base = [
    ...MOCK_WARRANTIES.map((w) => ({ ...w })),
    ...addedWarranties.map((w) => ({ ...w })),
  ];

  return base.map((w) => {
    const override = warrantyOverrides[w.warrantyId];
    return override ? { ...w, ...override } : w;
  });
}

export function getMockWarrantiesForDevice(deviceId: string): Warranty[] {
  return getAllMockWarranties().filter((w) => w.deviceId === deviceId);
}

export function appendMockWarranty(warranty: Warranty): void {
  const current = readState();
  writeState({
    ...current,
    addedWarranties: [...current.addedWarranties, { ...warranty }],
  });
}

export function updateMockWarranty(
  warrantyId: string,
  patch: Partial<Warranty>
): void {
  const current = readState();
  const addedIndex = current.addedWarranties.findIndex(
    (w) => w.warrantyId === warrantyId
  );
  if (addedIndex >= 0) {
    const updatedAdded = current.addedWarranties.map((w, idx) =>
      idx === addedIndex ? { ...w, ...patch } : w
    );
    writeState({
      ...current,
      addedWarranties: updatedAdded,
    });
    return;
  }

  writeState({
    ...current,
    warrantyOverrides: {
      ...current.warrantyOverrides,
      [warrantyId]: {
        ...(current.warrantyOverrides[warrantyId] ?? {}),
        ...patch,
      },
    },
  });
}

export function getAllMockClaims(): Claim[] {
  const { addedClaims, claimOverrides } = readState();
  const base = [
    ...MOCK_CLAIMS.map((c) => ({ ...c })),
    ...addedClaims.map((c) => ({ ...c })),
  ];

  return base.map((c) => {
    const override = claimOverrides[c.claimId];
    return override ? { ...c, ...override } : c;
  });
}

export function appendMockClaim(claim: Claim): void {
  const current = readState();
  writeState({
    ...current,
    addedClaims: [...current.addedClaims, { ...claim }],
  });
}

export function updateMockClaim(claimId: string, patch: Partial<Claim>): void {
  const current = readState();
  const addedIndex = current.addedClaims.findIndex(
    (c) => c.claimId === claimId
  );
  if (addedIndex >= 0) {
    const updatedAdded = current.addedClaims.map((c, idx) =>
      idx === addedIndex ? { ...c, ...patch } : c
    );
    writeState({
      ...current,
      addedClaims: updatedAdded,
    });
    return;
  }

  writeState({
    ...current,
    claimOverrides: {
      ...current.claimOverrides,
      [claimId]: {
        ...(current.claimOverrides[claimId] ?? {}),
        ...patch,
      },
    },
  });
}

export function appendMockDevice(device: DevicePassport): void {
  const current = readState();
  writeState({
    ...current,
    addedDevices: [...current.addedDevices, cloneDevice(device)],
  });
}

export function appendMockEvidence(evidence: InspectionEvidence): void {
  const current = readState();
  writeState({
    ...current,
    addedEvidences: [...current.addedEvidences, cloneEvidence(evidence)],
  });
}

export function clearMockAdditions(): void {
  inMemoryFallback = structuredCloneState(EMPTY_STATE);
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_PHASE2_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function countMockAdditions(): {
  addedDeviceCount: number;
  addedEvidenceCount: number;
  addedWarrantyCount: number;
  addedClaimCount: number;
  hasStateMutations: boolean;
} {
  const current = readState();
  const hasOverrides =
    Object.keys(current.warrantyOverrides).length > 0 ||
    Object.keys(current.claimOverrides).length > 0 ||
    current.privateClaimEvidences.length > 0 ||
    current.demoClockOverrideMs !== null;

  return {
    addedDeviceCount: current.addedDevices.length,
    addedEvidenceCount: current.addedEvidences.length,
    addedWarrantyCount: current.addedWarranties.length,
    addedClaimCount: current.addedClaims.length,
    hasStateMutations:
      current.addedDevices.length > 0 ||
      current.addedEvidences.length > 0 ||
      current.addedWarranties.length > 0 ||
      current.addedClaims.length > 0 ||
      hasOverrides,
  };
}
