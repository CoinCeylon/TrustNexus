/**
 * Server-only helper for Next.js Server Components (`page.tsx`, `retailer/page.tsx`,
 * `claims/page.tsx`, `warranty/[warrantyId]/page.tsx`, `passport/[deviceId]/page.tsx`)
 * to load live Cardano warranties/claims when `isCardanoConfigured` is true.
 */

import { connection } from "next/server";
import {
  getCardanoWarrantyDetails,
  listCardanoWarrantiesAndClaims,
} from "@/lib/cardano/server-service";
import { getAppConfig } from "@/lib/config";
import type { Claim, Warranty } from "@/types/shared.temp";

export async function loadSsrCardanoWarranties(): Promise<{
  warranties: Warranty[];
  claims: Claim[];
  error: string | null;
}> {
  const cfg = getAppConfig();
  if (!cfg.isCardanoConfigured) {
    return { warranties: [], claims: [], error: null };
  }
  await connection();
  try {
    const res = await listCardanoWarrantiesAndClaims();
    return { warranties: res.warranties, claims: res.claims, error: null };
  } catch (err) {
    return {
      warranties: [],
      claims: [],
      error:
        err instanceof Error ? err.message : "Cardano service unavailable.",
    };
  }
}

export async function loadSsrCardanoWarrantyById(warrantyId: string) {
  const cfg = getAppConfig();
  if (!cfg.isCardanoConfigured) {
    return null;
  }
  await connection();
  return getCardanoWarrantyDetails(warrantyId);
}
