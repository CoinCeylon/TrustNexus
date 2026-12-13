import { Suspense } from "react";
import { LoadingState } from "@/components/ui/LoadingState";
import { ClaimsDeskView } from "@/features/claims/ClaimsDeskView";
import {
  getChainAdapter,
  getEvidenceApiClient,
  isChainAdapterIntegrated,
} from "@/lib/adapters";
import { loadSsrCardanoWarranties } from "@/lib/cardano/ssr-loader";
import { getAppConfig } from "@/lib/config";
import type { Claim, DevicePassport, Warranty } from "@/types/shared.temp";

async function ClaimsDeskLoader({
  searchParams,
}: {
  searchParams: Promise<{
    warranty?: string | string[];
    warrantyId?: string | string[];
  }>;
}) {
  const config = getAppConfig();
  const chainAdapter = getChainAdapter();
  const evidenceApi = getEvidenceApiClient();
  const resolvedSearch = await searchParams;
  const rawWId = resolvedSearch.warranty ?? resolvedSearch.warrantyId;
  const initialWarrantyId = Array.isArray(rawWId) ? rawWId[0] : rawWId;

  let claims: Claim[] = [];
  let warranties: Warranty[] = [];
  let devices: DevicePassport[] = [];
  let chainUnavailableMsg: string | null = null;

  try {
    if (config.isCardanoConfigured) {
      const ssr = await loadSsrCardanoWarranties();
      claims = ssr.claims;
      warranties = ssr.warranties;
      chainUnavailableMsg = ssr.error;
    } else {
      [claims, warranties] = await Promise.all([
        chainAdapter.listClaims(),
        chainAdapter.listWarranties(),
      ]);
    }
  } catch (err) {
    chainUnavailableMsg =
      err instanceof Error
        ? err.message
        : "Cardano warranty service is not connected yet.";
  }

  try {
    devices = await evidenceApi.listDevices();
  } catch {
    // Device directory optional in real mode when listing is unsupported.
  }

  return (
    <ClaimsDeskView
      initialClaims={claims}
      initialWarranties={warranties}
      initialDevices={devices}
      initialWarrantyId={initialWarrantyId}
      isMockMode={config.isMockMode}
      chainIntegrated={isChainAdapterIntegrated()}
      chainUnavailableMsg={chainUnavailableMsg}
    />
  );
}

export default function ClaimsPage({
  searchParams,
}: {
  searchParams: Promise<{
    warranty?: string | string[];
    warrantyId?: string | string[];
  }>;
}) {
  return (
    <Suspense
      fallback={
        <LoadingState
          title="Loading Claim Management Center..."
          description="Loading warranties and claim workflows."
        />
      }
    >
      <ClaimsDeskLoader searchParams={searchParams} />
    </Suspense>
  );
}
