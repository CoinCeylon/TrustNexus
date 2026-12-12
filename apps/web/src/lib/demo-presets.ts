/**
 * Fictional UI presets and demo policy constants for Phases 1–3.
 *
 * All values below are SIMULATED placeholders for hackathon demonstration.
 */

export const DEMO_ACTOR_PRESETS = {
  buyers: [
    {
      label: "Simulated Buyer A (Authorized)",
      pkh: "a1b2c3d4e5f60718293a4b5c6d7e8f9011223344556677889900aabb",
    },
    {
      label: "Simulated Buyer B (Alternate)",
      pkh: "a9b8c7d6e5f40312293a4b5c6d7e8f90112233445566778899001122",
    },
  ],
  sellers: [
    {
      label: "Simulated Seller A (Authorized Shop)",
      pkh: "b2c3d4e5f60718293a4b5c6d7e8f9011223344556677889900aabbcc",
    },
    {
      label: "Simulated Seller B (Alternate)",
      pkh: "b9c8d7e6f5041322293a4b5c6d7e8f90112233445566778899003344",
    },
  ],
  inspectors: [
    {
      label: "Simulated Inspector A (Colombo Bench #01)",
      pkh: "c3d4e5f60718293a4b5c6d7e8f9011223344556677889900aabbccdd",
    },
    {
      label: "Simulated Inspector B (Kandy Bench #02)",
      pkh: "c9d8e7f605142332293a4b5c6d7e8f90112233445566778899005566",
    },
  ],
} as const;

export const DEMO_POLICY_DEFAULTS = {
  COLLATERAL_LOVELACE: "25000000",
  COLLATERAL_LABEL: "25 simulated test ADA (25000000 lovelace)",
  POLICY_HASH:
    "ee55ff6600112233445566778899aabbccddeeff00112233445566778899aa05",
  POLICY_SUMMARY:
    "Fixed 25 test ADA capped payout for covered hardware faults, excluding physical or liquid damage.",
  DEFAULT_EXPIRY_DATE_INPUT: "2027-03-31",
  CLAIM_RESOLUTION_WINDOW_MS: 13 * 24 * 60 * 60 * 1000,
  POST_EXPIRY_DEMO_MS: Date.UTC(2027, 3, 2, 12, 0, 0),
} as const;
