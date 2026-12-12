/**
 * Deterministic synthetic fixtures for TrueCircuit Phases 1–3.
 *
 * IMPORTANT:
 * - ALL data in this file is SIMULATED and fictional.
 * - Fixed fictional dates (UTC milliseconds):
 *   - Inspection: 10 December 2026
 *   - Claim opened: 11 December 2026
 *   - Claim resolution deadline: 24 December 2026
 *   - Warranty expiry: 31 March 2027
 * - NO raw IMEI or serial numbers anywhere.
 * - NO private invoices, customer names, or photos.
 * - Private fault descriptions live ONLY in MOCK_PRIVATE_CLAIM_EVIDENCES
 *   (off-chain evidence layer), NEVER on chain-side Warranty/Claim records
 *   or public passport views.
 */

import type {
  Claim,
  DevicePassport,
  InspectionEvidence,
  Warranty,
} from "@/types/shared.temp";

export const SIMULATED_TIMESTAMPS = {
  /** 2026-12-10T10:00:00.000Z */
  INSPECTION_MS: Date.UTC(2026, 11, 10, 10, 0, 0),
  /** 2026-12-11T09:15:00.000Z */
  CLAIM_OPENED_MS: Date.UTC(2026, 11, 11, 9, 15, 0),
  /** 2026-12-24T12:00:00.000Z */
  CLAIM_DEADLINE_MS: Date.UTC(2026, 11, 24, 12, 0, 0),
  /** 2027-03-31T23:59:59.000Z */
  WARRANTY_EXPIRY_MS: Date.UTC(2027, 2, 31, 23, 59, 59),
} as const;

export const FIXTURE_DEVICE_IDS = {
  DOCUMENTED: "11111111-1111-4111-8111-111111111101",
  UNKNOWN_ORIGIN: "22222222-2222-4222-8222-222222222202",
  CONFLICTING_IDENTITY: "33333333-3333-4333-8333-333333333303",
  COVERED_FAULT: "44444444-4444-4444-8444-444444444404",
  UNWARRANTED_DOCUMENTED: "55555555-5555-4555-8555-555555555505",
} as const;

export const FIXTURE_WARRANTY_IDS = {
  DOCUMENTED_ACTIVE: "warr-sim-0001-active-demo",
  COVERED_FAULT_OPEN_CLAIM: "warr-sim-0004-covered-fault",
} as const;

/**
 * Fictional 56-char (28-byte) lowercase hex wallet public-key hashes (SIMULATED).
 */
export const SIMULATED_PKHS = {
  BUYER_A: "a1b2c3d4e5f60718293a4b5c6d7e8f9011223344556677889900aabb",
  BUYER_B: "a9b8c7d6e5f40312293a4b5c6d7e8f90112233445566778899001122",
  SELLER_A: "b2c3d4e5f60718293a4b5c6d7e8f9011223344556677889900aabbcc",
  SELLER_B: "b9c8d7e6f5041322293a4b5c6d7e8f90112233445566778899003344",
  INSPECTOR_A: "c3d4e5f60718293a4b5c6d7e8f9011223344556677889900aabbccdd",
  INSPECTOR_B: "c9d8e7f605142332293a4b5c6d7e8f90112233445566778899005566",
} as const;

/**
 * Deterministic 64-char lowercase hex digests and simulated tx hashes.
 */
export const SIMULATED_HASHES = {
  EVIDENCE_COMMITMENT_1:
    "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f801",
  EVIDENCE_COMMITMENT_2:
    "2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f80902",
  EVIDENCE_COMMITMENT_3:
    "3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a03",
  EVIDENCE_COMMITMENT_4:
    "4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b04",
  EVIDENCE_COMMITMENT_4_CLAIM:
    "4e5f60718293a4b5c6d7e8f9011223344556677889900aabbccddeeff001124c",
  EVIDENCE_COMMITMENT_5:
    "5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c05",
  POLICY_HASH_1:
    "aa11bb22cc33dd44ee55ff6600112233445566778899aabbccddeeff00112201",
  POLICY_HASH_4:
    "dd44ee55ff6600112233445566778899aabbccddeeff00112233445566778804",
  POLICY_HASH_DEFAULT:
    "ee55ff6600112233445566778899aabbccddeeff00112233445566778899aa05",
  TX_WARRANTY_1_FUND:
    "9f8e7d6c5b4a39281706f5e4d3c2b1a09f8e7d6c5b4a39281706f5e4d3c2b101",
  TX_WARRANTY_4_FUND:
    "8e7d6c5b4a39281706f5e4d3c2b1a09f8e7d6c5b4a39281706f5e4d3c2b1a004",
  TX_SIM_SUBMITTED:
    "7777777777777777777777777777777777777777777777777777777777777701",
  TX_SIM_CONFIRMED:
    "8888888888888888888888888888888888888888888888888888888888888802",
  TX_SIM_FAILED:
    "0000000000000000000000000000000000000000000000000000000000000000",
} as const;

export const DEMO_WARRANTY_POLICY = {
  COLLATERAL_LOVELACE: "25000000",
  COLLATERAL_TEST_ADA: "25",
  DEFAULT_POLICY_SUMMARY:
    "SIMULATED — Fixed 25 test ADA capped payout for covered hardware faults, excluding physical or liquid damage.",
  /** Temporary demo claim resolution window (13 days) pending M1 confirmation. */
  CLAIM_RESOLUTION_WINDOW_MS: 13 * 24 * 60 * 60 * 1000,
} as const;

export const MOCK_DEVICE_PASSPORTS: readonly DevicePassport[] = [
  {
    deviceId: FIXTURE_DEVICE_IDS.DOCUMENTED,
    model: "NovaPhone X4 256GB (SIMULATED)",
    identityStatus: "consistent",
    complianceStatus: "documented",
    evidenceIds: ["ev-sim-0001-01"],
    provenanceNote:
      "SIMULATED FIXTURE 1: Consistent observed device identity and documented import clearance record submitted by participating shop.",
    simulated: true,
  },
  {
    deviceId: FIXTURE_DEVICE_IDS.UNKNOWN_ORIGIN,
    model: "ApexTab S2 128GB (SIMULATED)",
    identityStatus: "unknown",
    complianceStatus: "not_verified",
    evidenceIds: ["ev-sim-0002-01"],
    provenanceNote:
      "SIMULATED FIXTURE 2: Incomplete provenance and missing import documentation. Compliance status is NOT VERIFIED; missing records do not imply illegality.",
    simulated: true,
  },
  {
    deviceId: FIXTURE_DEVICE_IDS.CONFLICTING_IDENTITY,
    model: "VeloBook 14 Pro (SIMULATED)",
    identityStatus: "conflict",
    complianceStatus: "non_compliant_flagged",
    evidenceIds: ["ev-sim-0003-01"],
    provenanceNote:
      "SIMULATED FIXTURE 3: Conflicting observed hardware/label identity evidence detected during bench check. No authenticity certification.",
    simulated: true,
  },
  {
    deviceId: FIXTURE_DEVICE_IDS.COVERED_FAULT,
    model: "KandyPhone Pro 5G 256GB (SIMULATED)",
    identityStatus: "consistent",
    complianceStatus: "documented",
    evidenceIds: ["ev-sim-0004-01"],
    provenanceNote:
      "SIMULATED FIXTURE 4: Documented device with funded warranty and an open post-purchase covered fault claim awaiting inspector adjudication.",
    simulated: true,
  },
  {
    deviceId: FIXTURE_DEVICE_IDS.UNWARRANTED_DOCUMENTED,
    model: "CeylonTab Pro 11 256GB (SIMULATED)",
    identityStatus: "consistent",
    complianceStatus: "documented",
    evidenceIds: ["ev-sim-0005-01"],
    provenanceNote:
      "SIMULATED FIXTURE 5: Documented device with supported pre-sale bench findings and no existing warranty (ready for Demo A funding).",
    simulated: true,
  },
];

export const MOCK_INSPECTION_EVIDENCES: readonly InspectionEvidence[] = [
  {
    evidenceId: "ev-sim-0001-01",
    deviceId: FIXTURE_DEVICE_IDS.DOCUMENTED,
    issuerId: "issuer-sim-colombo-bench-01",
    issuerLabel: "SIMULATED — Colombo Bench Diagnostics #01",
    issuedAt: SIMULATED_TIMESTAMPS.INSPECTION_MS,
    scope:
      "Pre-sale bench inspection: observed model consistency, display/battery diagnostics, and submitted customs clearance reference.",
    limitations: [
      "SIMULATED evidence record for Phase 1–3 demonstration only.",
      "Inspection proves only what this issuer observed on 10 Dec 2026; it does not guarantee global physical authenticity.",
    ],
    findings: [
      {
        claimKey: "identity_consistency",
        label: "Observed model & board identity consistency",
        status: "supported",
        detail:
          "Observed housing, firmware model identifier, and retailer-presented purchase batch match consistently.",
      },
      {
        claimKey: "battery_health",
        label: "Battery capacity >= 90% at inspection",
        status: "supported",
        detail:
          "Simulated bench diagnostic recorded 96% nominal capacity with zero thermal fault flags.",
      },
      {
        claimKey: "import_documentation",
        label: "Import clearance documentation reviewed",
        status: "supported",
        detail:
          "Simulated customs batch reference documented and archived off-chain by issuer.",
      },
    ],
    salt: "00112233445566778899aabbccddeeff",
    commitment: SIMULATED_HASHES.EVIDENCE_COMMITMENT_1,
    signature:
      "sim_ed25519_a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
    keyId: "key-sim-bench-01-2026",
    schemaVersion: "0.1.0-temp",
    simulated: true,
  },
  {
    evidenceId: "ev-sim-0002-01",
    deviceId: FIXTURE_DEVICE_IDS.UNKNOWN_ORIGIN,
    issuerId: "issuer-sim-kandy-bench-02",
    issuerLabel: "SIMULATED — Kandy Independent Repair Lab #02",
    issuedAt: SIMULATED_TIMESTAMPS.INSPECTION_MS,
    scope:
      "Technical bench check of an unboxed device brought in without original import or distributor paperwork.",
    limitations: [
      "SIMULATED evidence record for Phase 1–3 demonstration only.",
      "Missing import documentation is displayed as NOT VERIFIED and is not a legal or regulatory determination.",
    ],
    findings: [
      {
        claimKey: "hardware_function",
        label: "Basic display, charging, and Wi-Fi operation",
        status: "supported",
        detail:
          "Device powered on and passed simulated 15-minute bench stress test.",
      },
      {
        claimKey: "origin_provenance",
        label: "Supply-chain origin & prior ownership",
        status: "unknown",
        detail:
          "No distributor chain or prior service log available to the inspecting technician.",
        limitations: "Cannot confirm whether device is new or parallel-imported.",
      },
      {
        claimKey: "import_documentation",
        label: "Import clearance documentation",
        status: "unknown",
        detail:
          "Import documentation not supplied; compliance status remains NOT VERIFIED.",
      },
    ],
    salt: "112233445566778899aabbccddeeff00",
    commitment: SIMULATED_HASHES.EVIDENCE_COMMITMENT_2,
    signature:
      "sim_ed25519_b2c3d4e5f60718293a4b5c6d7e8f90b2c3d4e5f60718293a4b5c6d7e8f9011",
    keyId: "key-sim-bench-02-2026",
    schemaVersion: "0.1.0-temp",
    simulated: true,
  },
  {
    evidenceId: "ev-sim-0003-01",
    deviceId: FIXTURE_DEVICE_IDS.CONFLICTING_IDENTITY,
    issuerId: "issuer-sim-colombo-bench-01",
    issuerLabel: "SIMULATED — Colombo Bench Diagnostics #01",
    issuedAt: SIMULATED_TIMESTAMPS.INSPECTION_MS,
    scope:
      "Pre-purchase verification check where internal firmware descriptor conflicted with external packaging claim.",
    limitations: [
      "SIMULATED evidence record for Phase 1–3 demonstration only.",
      "Disputed claims indicate mismatch in observed evidence; raw identifiers are withheld from public view.",
    ],
    findings: [
      {
        claimKey: "identity_consistency",
        label: "Packaging vs internal firmware model consistency",
        status: "disputed",
        detail:
          "Observed chassis label claims 512GB regional variant while internal board reports 256GB refurbished sub-assembly.",
      },
      {
        claimKey: "factory_seal_claim",
        label: "Seller claim of factory-unopened condition",
        status: "disputed",
        detail:
          "Internal fastener tool marks and replacement battery adhesive contradict unopened claim.",
      },
      {
        claimKey: "compliance_clearance",
        label: "Compliance clearance match",
        status: "disputed",
        detail:
          "Presented clearance note references a different model revision.",
      },
    ],
    salt: "2233445566778899aabbccddeeff0011",
    commitment: SIMULATED_HASHES.EVIDENCE_COMMITMENT_3,
    signature:
      "sim_ed25519_c3d4e5f60718293a4b5c6d7e8f90c3d4e5f60718293a4b5c6d7e8f9022",
    keyId: "key-sim-bench-01-2026",
    schemaVersion: "0.1.0-temp",
    simulated: true,
  },
  {
    evidenceId: "ev-sim-0004-01",
    deviceId: FIXTURE_DEVICE_IDS.COVERED_FAULT,
    issuerId: "issuer-sim-colombo-bench-01",
    issuerLabel: "SIMULATED — Colombo Bench Diagnostics #01",
    issuedAt: SIMULATED_TIMESTAMPS.INSPECTION_MS,
    scope:
      "Pre-sale baseline inspection prior to warranty collateral lock.",
    limitations: [
      "SIMULATED evidence record for Phase 1–3 demonstration only.",
      "Baseline report establishes condition at sale time only.",
    ],
    findings: [
      {
        claimKey: "identity_consistency",
        label: "Observed model & identity consistency",
        status: "supported",
        detail:
          "Observed device hardware profile matches seller listing at baseline inspection.",
      },
      {
        claimKey: "baseline_display_touch",
        label: "Display & touch digitizer baseline",
        status: "supported",
        detail:
          "No dead zones, flicker, or liquid-contact indicator triggers observed at baseline.",
      },
    ],
    salt: "33445566778899aabbccddeeff001122",
    commitment: SIMULATED_HASHES.EVIDENCE_COMMITMENT_4,
    signature:
      "sim_ed25519_d4e5f60718293a4b5c6d7e8f90d4e5f60718293a4b5c6d7e8f9033",
    keyId: "key-sim-bench-01-2026",
    schemaVersion: "0.1.0-temp",
    simulated: true,
  },
  {
    evidenceId: "ev-sim-0005-01",
    deviceId: FIXTURE_DEVICE_IDS.UNWARRANTED_DOCUMENTED,
    issuerId: "issuer-sim-colombo-bench-01",
    issuerLabel: "SIMULATED — Colombo Bench Diagnostics #01",
    issuedAt: SIMULATED_TIMESTAMPS.INSPECTION_MS,
    scope:
      "Pre-sale bench inspection: observed hardware identity, display/battery health, and customs clearance documentation.",
    limitations: [
      "SIMULATED evidence record for Phase 3 demonstration only.",
      "Does not guarantee global physical authenticity beyond observed bench findings.",
    ],
    findings: [
      {
        claimKey: "observed_hardware_identity",
        label: "Observed hardware identity",
        status: "supported",
        detail:
          "Observed tablet chassis, display assembly, and firmware profile align consistently.",
      },
      {
        claimKey: "battery_condition",
        label: "Battery condition",
        status: "supported",
        detail:
          "Simulated diagnostic recorded 98% battery health and normal charging behavior.",
      },
      {
        claimKey: "import_documentation_evidence",
        label: "Import documentation evidence",
        status: "supported",
        detail:
          "Simulated import batch reference documented by participating retailer.",
      },
    ],
    salt: "5566778899aabbccddeeff0011223344",
    commitment: SIMULATED_HASHES.EVIDENCE_COMMITMENT_5,
    signature:
      "sim_ed25519_f60718293a4b5c6d7e8f90f60718293a4b5c6d7e8f901122334455",
    keyId: "key-sim-bench-01-2026",
    schemaVersion: "0.1.0-temp",
    simulated: true,
  },
];

/**
 * Private claim intake evidence stored off-chain in the Evidence API layer.
 * Fault descriptions live ONLY here and are visible to the named adjudicator,
 * NEVER in chain-side Warranty/Claim records or public passport/warranty views.
 */
export interface PrivateClaimEvidenceRecord {
  evidenceId: string;
  warrantyId: string;
  deviceId: string;
  submittedAtMs: number;
  faultSummary: string;
  supportingBaselineEvidenceId?: string;
  commitment: string;
  simulated: boolean;
}

export const MOCK_PRIVATE_CLAIM_EVIDENCES: readonly PrivateClaimEvidenceRecord[] =
  [
    {
      evidenceId: "ev-sim-0004-02",
      warrantyId: FIXTURE_WARRANTY_IDS.COVERED_FAULT_OPEN_CLAIM,
      deviceId: FIXTURE_DEVICE_IDS.COVERED_FAULT,
      submittedAtMs: SIMULATED_TIMESTAMPS.CLAIM_OPENED_MS,
      faultSummary:
        "SIMULATED PRIVATE FAULT REPORT — Spontaneous OLED vertical line fault with no impact or moisture ingress observed.",
      supportingBaselineEvidenceId: "ev-sim-0004-01",
      commitment: SIMULATED_HASHES.EVIDENCE_COMMITMENT_4_CLAIM,
      simulated: true,
    },
  ];

export const MOCK_WARRANTIES: readonly Warranty[] = [
  {
    warrantyId: FIXTURE_WARRANTY_IDS.COVERED_FAULT_OPEN_CLAIM,
    deviceId: FIXTURE_DEVICE_IDS.COVERED_FAULT,
    buyerPkh: SIMULATED_PKHS.BUYER_A,
    sellerPkh: SIMULATED_PKHS.SELLER_A,
    inspectorPkh: SIMULATED_PKHS.INSPECTOR_A,
    policyHash: SIMULATED_HASHES.POLICY_HASH_4,
    evidenceCommitment: SIMULATED_HASHES.EVIDENCE_COMMITMENT_4,
    collateralLovelace: DEMO_WARRANTY_POLICY.COLLATERAL_LOVELACE,
    expiryMs: SIMULATED_TIMESTAMPS.WARRANTY_EXPIRY_MS,
    state: "CLAIM_OPEN",
    utxoRef: `${SIMULATED_HASHES.TX_WARRANTY_4_FUND}#0`,
    txHash: SIMULATED_HASHES.TX_WARRANTY_4_FUND,
    policySummary: DEMO_WARRANTY_POLICY.DEFAULT_POLICY_SUMMARY,
    simulated: true,
  },
  {
    warrantyId: FIXTURE_WARRANTY_IDS.DOCUMENTED_ACTIVE,
    deviceId: FIXTURE_DEVICE_IDS.DOCUMENTED,
    buyerPkh: SIMULATED_PKHS.BUYER_A,
    sellerPkh: SIMULATED_PKHS.SELLER_A,
    inspectorPkh: SIMULATED_PKHS.INSPECTOR_A,
    policyHash: SIMULATED_HASHES.POLICY_HASH_1,
    evidenceCommitment: SIMULATED_HASHES.EVIDENCE_COMMITMENT_1,
    collateralLovelace: DEMO_WARRANTY_POLICY.COLLATERAL_LOVELACE,
    expiryMs: SIMULATED_TIMESTAMPS.WARRANTY_EXPIRY_MS,
    state: "ACTIVE",
    utxoRef: `${SIMULATED_HASHES.TX_WARRANTY_1_FUND}#0`,
    txHash: SIMULATED_HASHES.TX_WARRANTY_1_FUND,
    policySummary: DEMO_WARRANTY_POLICY.DEFAULT_POLICY_SUMMARY,
    simulated: true,
  },
];

export const MOCK_CLAIMS: readonly Claim[] = [
  {
    claimId: "claim-sim-0004-01",
    warrantyId: FIXTURE_WARRANTY_IDS.COVERED_FAULT_OPEN_CLAIM,
    evidenceId: "ev-sim-0004-02",
    status: "OPEN",
    openedAt: SIMULATED_TIMESTAMPS.CLAIM_OPENED_MS,
    resolutionDeadlineMs: SIMULATED_TIMESTAMPS.CLAIM_DEADLINE_MS,
    decisionTxHash: null,
    simulated: true,
  },
];
