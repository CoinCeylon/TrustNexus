import { Suspense } from "react";
import { LoadingState } from "@/components/ui/LoadingState";
import { WarrantyDetailView } from "@/features/warranty/WarrantyDetailView";
import {
  getChainAdapter,
  getEvidenceApiClient,
  isChainAdapterIntegrated,
  type WarrantyDetailsResult,
} from "@/lib/adapters";
import { loadSsrCardanoWarrantyById } from "@/lib/cardano/ssr-loader";
import { getAppConfig } from "@/lib/config";

async function WarrantyDetailLoader({
  params,
}: {
  params: Promise<{ warrantyId: string }>;
}) {
  const { warrantyId } = await params;
  const decodedId = decodeURIComponent(warrantyId);
  const config = getAppConfig();
  const adapter = getChainAdapter();
  const evidenceApi = getEvidenceApiClient();

  let details: WarrantyDetailsResult | null = null;
  let deviceModel: string | null = null;
  let unavailableReason: string | null = null;

  try {
    if (config.isCardanoConfigured) {
      details = await loadSsrCardanoWarrantyById(decodedId);
    } else {
      details = await adapter.getWarrantyState(decodedId);
    }
  } catch (err) {
    unavailableReason =
      err instanceof Error
        ? err.message
        : "Cardano warranty service is not connected yet.";
  }

  if (details?.warranty.deviceId) {
    try {
      const dev = await evidenceApi.getDevice(details.warranty.deviceId);
      deviceModel = dev?.passport.model ?? null;
    } catch {
      // Evidence service optional here; fallback label handles missing model.
    }
  }

  return (
    <WarrantyDetailView
      warrantyId={decodedId}
      details={details}
      deviceModel={deviceModel}
      isMockMode={config.isMockMode}
      chainIntegrated={isChainAdapterIntegrated()}
      unavailableReason={unavailableReason}
    />
  );
}

export default function WarrantyDetailPage({
  params,
}: {
  params: Promise<{ warrantyId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <LoadingState
          title="Loading warranty details..."
          description="Loading warranty status and linked claim details."
        />
      }
    >
      <WarrantyDetailLoader params={params} />
    </Suspense>
  );
}
