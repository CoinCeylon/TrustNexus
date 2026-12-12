import { ShieldCheck } from "lucide-react";
import { type ReactNode, Suspense } from "react";
import { FooterControls } from "@/components/layout/FooterControls";
import { GuidedDemoBar } from "@/components/layout/GuidedDemoBar";
import { MockModeBanner } from "@/components/layout/MockModeBanner";
import { TopNav } from "@/components/layout/TopNav";
import { UiPreferencesProvider } from "@/features/preferences/UiPreferencesContext";
import { WalletPlaceholderButton } from "@/features/wallet/WalletPlaceholderButton";
import { WalletProvider } from "@/features/wallet/WalletContext";
import { isChainAdapterIntegrated } from "@/lib/adapters";
import { getAppConfig } from "@/lib/config";

function TopNavFallback() {
  return (
    <header className="bg-[#0B192C] text-white shadow-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1D4ED8] text-white shadow-xs">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-base font-bold tracking-tight">
              TrueCircuit
            </span>
            <span className="text-[11px] font-medium text-teal-300">
              Electronics Trust Network
            </span>
          </span>
        </div>
        <div className="hidden md:block">
          <WalletPlaceholderButton />
        </div>
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const config = getAppConfig();

  return (
    <UiPreferencesProvider>
      <WalletProvider
        adapterMode={config.adapterMode}
        targetNetwork={config.cardanoNetwork}
      >
        <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-slate-900">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#1D4ED8] focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
          >
            Skip to main content
          </a>

          <Suspense fallback={<TopNavFallback />}>
            <TopNav />
          </Suspense>

          {config.isChainMockMode ? (
            <MockModeBanner evidenceMode={config.evidenceMode} />
          ) : (
            <div
              role="region"
              aria-label="Live mode notice"
              className="border-b border-blue-200 bg-blue-50 text-blue-950"
            >
              <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
                <span className="font-medium">
                  {config.evidenceMode === "http"
                    ? "Evidence: live simulated API • Blockchain: not connected."
                    : "Evidence: frontend mock • Blockchain: not connected."}
                </span>
                {config.cardanoNetwork ? (
                  <span className="rounded border border-blue-300 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-blue-900">
                    Target Testnet: {config.cardanoNetwork}
                  </span>
                ) : null}
              </div>
            </div>
          )}

          <main
            id="main-content"
            className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8"
          >
            <Suspense fallback={null}>
              <GuidedDemoBar
                isMockMode={config.isMockMode}
                evidenceMode={config.evidenceMode}
                chainIntegrated={isChainAdapterIntegrated()}
                variant="compact"
              />
            </Suspense>
            {children}
          </main>

          <footer className="border-t border-slate-200 bg-white">
            <FooterControls
              isMockMode={config.isMockMode}
              network={config.cardanoNetwork}
            />
          </footer>
        </div>
      </WalletProvider>
    </UiPreferencesProvider>
  );
}
