import { Suspense } from "react";
import { LoadingState } from "@/components/ui/LoadingState";
import { RetailerDeskView } from "@/features/warranty/RetailerDeskView";
import {
  getChainAdapter,
  getEvidenceApiClient,
  isChainAdapterIntegrated,
} from "@/lib/adapters";
import { loadSsrCardanoWarranties } from "@/lib/cardano/ssr-loader";
import { getAppConfig } from "@/lib/config";
import type { DevicePassport, Warranty } from "@/types/shared.temp";

async function RetailerDeskLoader() {
  const config = getAppConfig();
  const evidenceApi = getEvidenceApiClient();
  const chainAdapter = getChainAdapter();
  const chainIntegrated = isChainAdapterIntegrated();

  let devices: DevicePassport[] = [];
  let warranties: Warranty[] = [];
  let evidenceUnavailableMsg: string | null = null;
  let chainUnavailableMsg: string | null = null;

  try {
    devices = await evidenceApi.listDevices();
  } catch (err) {
    evidenceUnavailableMsg =
      err instanceof Error ? err.message : "Evidence service unavailable.";
  }

  try {
    if (config.isCardanoConfigured) {
      const ssr = await loadSsrCardanoWarranties();
      warranties = ssr.warranties;
      chainUnavailableMsg = ssr.error;
    } else {
      warranties = await chainAdapter.listWarranties();
    }
  } catch (err) {
    chainUnavailableMsg =
      err instanceof Error
        ? err.message
        : "Cardano warranty service is not connected yet.";
  }

  return (
    <RetailerDeskView
      initialDevices={devices}
      initialWarranties={warranties}
      isMockMode={config.isMockMode}
      chainIntegrated={chainIntegrated}
      evidenceUnavailableMsg={evidenceUnavailableMsg}
      chainUnavailableMsg={chainUnavailableMsg}
    />
  );
}

export default function RetailerPage() {
  return (
    <Suspense
      fallback={
        <LoadingState
          title="Loading Retailer Warranty Desk..."
          description="Loading device passports and warranty records."
        />
      }
    >
      <RetailerDeskLoader />
    </Suspense>
  );
}
