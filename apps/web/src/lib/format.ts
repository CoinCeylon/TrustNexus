/**
 * Deterministic formatting helpers for UTC timestamps, lovelace amounts, and hashes.
 */

const UTC_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const UTC_DATETIME_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

export function formatUtcDate(ms: number): string {
  return `${UTC_DATE_FORMATTER.format(new Date(ms))} (UTC)`;
}

export function formatUtcDateTime(ms: number): string {
  return `${UTC_DATETIME_FORMATTER.format(new Date(ms))} UTC`;
}

/**
 * Formats decimal lovelace string into human-readable simulated test ADA.
 */
export function formatSimulatedTestAda(lovelaceDecimal: string): string {
  const value = BigInt(lovelaceDecimal);
  const whole = value / BigInt(1_000_000);
  const remainder = value % BigInt(1_000_000);
  if (remainder === BigInt(0)) {
    return `${whole.toString()} simulated test ADA (${lovelaceDecimal} lovelace)`;
  }
  const frac = remainder.toString().padStart(6, "0").replace(/0+$/, "");
  return `${whole.toString()}.${frac} simulated test ADA (${lovelaceDecimal} lovelace)`;
}

import type { ClaimStatus, WarrantyState } from "@/types/shared.temp";

export function shortenHex(hex: string, prefixLen = 10, suffixLen = 8): string {
  if (hex.length <= prefixLen + suffixLen + 3) {
    return hex;
  }
  return `${hex.slice(0, prefixLen)}...${hex.slice(-suffixLen)}`;
}

/**
 * Strips simulated model suffixes such as "(SIMULATED)" for clean presentation
 * unless developer details are enabled.
 */
export function formatDisplayModel(
  model: string,
  developerDetails = false
): string {
  if (developerDetails) return model;
  return model.replace(/\s*\(SIMULATED\)\s*$/i, "").trim();
}

/**
 * Cleans simulated fixture prefixes and internal demo phrasing for user-facing
 * display while leaving underlying stored strings untouched.
 */
export function formatDisplayText(
  text: string,
  developerDetails = false
): string {
  if (developerDetails) return text;
  return text
    .replace(/^SIMULATED FIXTURE \d+:\s*/i, "")
    .replace(/^SIMULATED PRIVATE FAULT REPORT\s*[—–-]\s*/i, "")
    .replace(/^SIMULATED\s*[—–-]\s*/i, "")
    .replace(/\s*\(SIMULATED\)/gi, "")
    .replace(/\s*\(ready for Demo A funding\)/gi, "")
    .replace(
      /^SIMULATED evidence record for Phase [0-9–-]+ demonstration only\.?$/i,
      "Sample inspection record for demonstration only."
    )
    .replace(/\bPhase\s+[0-9A-Za-z–-]+\b/gi, "this demonstration")
    .trim();
}

export function formatWarrantyStateLabel(state: WarrantyState): string {
  switch (state) {
    case "ACTIVE":
      return "Active";
    case "CLAIM_OPEN":
      return "Claim open";
    case "PAID":
      return "Paid";
    case "REFUNDED":
      return "Refunded";
  }
}

export function formatClaimStatusLabel(status: ClaimStatus): string {
  switch (status) {
    case "OPEN":
      return "Open";
    case "APPROVED":
      return "Approved";
    case "REJECTED":
      return "Rejected";
    case "OVERDUE":
      return "Overdue";
  }
}

export function formatWarrantyLabel(
  warranty: { warrantyId: string; deviceId: string; state: WarrantyState },
  devices: readonly { deviceId: string; model: string }[],
  developerDetails = false
): string {
  const matched = devices.find((d) => d.deviceId === warranty.deviceId);
  const deviceName = matched
    ? formatDisplayModel(matched.model, developerDetails)
    : "Device";
  const status = formatWarrantyStateLabel(warranty.state);
  if (developerDetails) {
    return `${deviceName}: ${status} (${warranty.warrantyId})`;
  }
  return `${deviceName}: ${status}`;
}

export function formatClaimLabel(
  claim: { claimId: string; warrantyId: string; status: ClaimStatus },
  warranties: readonly { warrantyId: string; deviceId: string }[],
  devices: readonly { deviceId: string; model: string }[],
  developerDetails = false
): string {
  const matchedW = warranties.find((w) => w.warrantyId === claim.warrantyId);
  const matchedD = matchedW
    ? devices.find((d) => d.deviceId === matchedW.deviceId)
    : undefined;
  const deviceName = matchedD
    ? formatDisplayModel(matchedD.model, developerDetails)
    : "Warranty claim";
  const status = formatClaimStatusLabel(claim.status);
  if (developerDetails) {
    return `${deviceName}: ${status} (${claim.claimId})`;
  }
  return `${deviceName}: ${status}`;
}

export function formatDisplayTestAda(
  lovelaceDecimal: string,
  developerDetails = false
): string {
  if (developerDetails) {
    return formatSimulatedTestAda(lovelaceDecimal);
  }
  const value = BigInt(lovelaceDecimal);
  const whole = value / BigInt(1_000_000);
  const remainder = value % BigInt(1_000_000);
  if (remainder === BigInt(0)) {
    return `${whole.toString()} test ADA`;
  }
  const frac = remainder.toString().padStart(6, "0").replace(/0+$/, "");
  return `${whole.toString()}.${frac} test ADA`;
}
