import { FileSearch, Lock } from "lucide-react";
import { Suspense } from "react";
import { HomeOverviewClient } from "@/components/home/HomeOverviewClient";
import { LinkButton } from "@/components/ui/Button";
import { LoadingState } from "@/components/ui/LoadingState";
import {
  getChainAdapter,
  getEvidenceApiClient,
  isChainAdapterIntegrated,
} from "@/lib/adapters";
import { loadSsrCardanoWarranties } from "@/lib/cardano/ssr-loader";
import { getAppConfig } from "@/lib/config";
import type { DevicePassport, Warranty } from "@/types/shared.temp";

async function OverviewContent() {
  const config = getAppConfig();
  const evidenceApi = getEvidenceApiClient();
  const chainAdapter = getChainAdapter();

  let devices: DevicePassport[] = [];
  let devicesUnavailableMsg: string | null = null;
  let warranties: Warranty[] = [];
  let warrantiesUnavailableMsg: string | null = null;

  try {
    devices = await evidenceApi.listDevices();
  } catch (err) {
    devicesUnavailableMsg =
      err instanceof Error
        ? err.message
        : "Evidence service directory is unavailable.";
  }

  try {
    if (config.isCardanoConfigured) {
      const ssr = await loadSsrCardanoWarranties();
      warranties = ssr.warranties;
      warrantiesUnavailableMsg = ssr.error;
    } else {
      warranties = await chainAdapter.listWarranties();
    }
  } catch (err) {
    warrantiesUnavailableMsg =
      err instanceof Error
        ? err.message
        : "Cardano warranty service is not connected yet.";
  }

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-[#0B192C] px-6 py-8 text-white shadow-sm sm:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#1D4ED8] px-2.5 py-0.5 text-xs font-semibold text-white">
            TrueCircuit
          </span>
          {config.isMockMode ? (
            <span className="rounded-full border border-slate-500/50 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-slate-200">
              Frontend-only mock mode
            </span>
          ) : (
            <>
              <span className="rounded-full border border-teal-400/40 bg-teal-500/15 px-2.5 py-0.5 text-xs font-semibold text-teal-200">
                {config.evidenceMode === "http"
                  ? "Evidence: live simulated API"
                  : "Evidence: mock"}
              </span>
              <span className="rounded-full border border-amber-300/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-100">
                {config.isCardanoConfigured
                  ? config.cardanoProvider === "emulator"
                    ? "Blockchain: Cardano Emulator (local)"
                    : `Blockchain: Cardano ${config.cardanoNetwork}`
                  : "Blockchain: not connected"}
              </span>
            </>
          )}
        </div>
        <h1 className="mt-4 max-w-2xl text-2xl font-bold tracking-tight sm:text-3xl">
          Verify what a seller claims. Back the promise with real collateral.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-200">
          Independent technicians sign what they find. A funded warranty pays
          out if a covered fault is confirmed.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <LinkButton href="/passport" variant="primary">
            <FileSearch className="h-4 w-4" aria-hidden="true" />
            <span>Open Buyer Passport Lookup</span>
          </LinkButton>
          <LinkButton href="/retailer" variant="inverse">
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>Retailer Warranty Desk</span>
          </LinkButton>
        </div>
      </section>

      <HomeOverviewClient
        isMockMode={config.isMockMode}
        evidenceMode={config.evidenceMode}
        chainIntegrated={isChainAdapterIntegrated()}
        cardanoNetwork={config.cardanoNetwork}
        devices={devices}
        devicesUnavailableMsg={devicesUnavailableMsg}
        warranties={warranties}
        warrantiesUnavailableMsg={warrantiesUnavailableMsg}
      />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <LoadingState
          title="Loading TrueCircuit..."
          description="Preparing overview and service status."
        />
      }
    >
      <OverviewContent />
    </Suspense>
  );
}
