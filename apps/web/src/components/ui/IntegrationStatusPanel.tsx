"use client";

import { Activity, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { useWallet } from "@/features/wallet/WalletContext";
import {
  type ApiReachabilityState,
  getHttpEvidenceBaseUrl,
  probeEvidenceApiReachability,
} from "@/lib/adapters";
import { getAppConfig } from "@/lib/config";
import { validateExplorerBaseUrl } from "@/lib/explorer";
import {
  fetchMidnightBatteryStatus,
  type MidnightInfrastructureStatusDto,
} from "@/lib/privacy/client";

function StatusPill({
  label,
  tone,
}: {
  label: string;
  tone: "ok" | "warn" | "neutral" | "error";
}) {
  const cls =
    tone === "ok"
      ? "border-teal-200 bg-teal-50 text-teal-900"
      : tone === "warn"
        ? "border-amber-200 bg-amber-50 text-amber-900"
        : tone === "error"
          ? "border-red-200 bg-red-50 text-red-900"
          : "border-slate-200 bg-slate-100 text-slate-700";
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cls}`}
    >
      {label}
    </span>
  );
}

export function IntegrationStatusPanel() {
  const config = getAppConfig();
  const { providers, session } = useWallet();
  const [reachability, setReachability] = useState<ApiReachabilityState>({
    status: "not_checked",
    detail: "Not checked yet (click Check Health to test /api/evidence/health).",
  });
  const [cardanoStatus, setCardanoStatus] = useState<{
    configured: boolean;
    providerMode: string;
    network: string;
    isEmulator: boolean;
    policyId: string | null;
    blockfrostConfigured: boolean;
    evidenceIntegrationConfigured: boolean;
    error?: string;
  } | null>(null);
  const [midnightStatus, setMidnightStatus] =
    useState<MidnightInfrastructureStatusDto | null>(null);
  const [midnightChecked, setMidnightChecked] = useState(false);
  const [checking, setChecking] = useState(false);

  const explorerValidation = validateExplorerBaseUrl(
    config.explorerBaseUrl,
    config.cardanoNetwork
  );

  async function handleCheckApi() {
    if (checking) return;
    setChecking(true);
    try {
      const [evRes, mdRes, cdRes] = await Promise.allSettled([
        config.isEvidenceMockMode
          ? Promise.resolve<ApiReachabilityState>({
              status: "not_checked",
              detail: "Mock mode active",
            })
          : probeEvidenceApiReachability(getHttpEvidenceBaseUrl()),
        fetchMidnightBatteryStatus(),
        fetch("/api/cardano/status", { cache: "no-store" }).then((r) => r.json()),
      ]);
      if (!config.isEvidenceMockMode && evRes.status === "fulfilled") {
        setReachability(evRes.value);
      }
      if (mdRes.status === "fulfilled") {
        setMidnightStatus(mdRes.value);
      } else {
        setMidnightStatus(null);
      }
      if (cdRes.status === "fulfilled" && cdRes.value && typeof cdRes.value === "object") {
        setCardanoStatus(cdRes.value);
      }
      setMidnightChecked(true);
    } finally {
      setChecking(false);
    }
  }

  const modeSummary = config.isMockMode
    ? "Frontend-only mock mode"
    : config.evidenceMode === "http"
      ? config.isCardanoConfigured
        ? config.cardanoProvider === "emulator"
          ? "Evidence: live simulated API • Blockchain: Cardano Emulator"
          : `Evidence: live simulated API • Blockchain: Cardano ${config.cardanoNetwork}`
        : "Evidence: live simulated API • Blockchain: not connected"
      : config.isCardanoConfigured
        ? `Evidence: mock • Blockchain: Cardano ${config.cardanoProvider}`
        : "Evidence: mock • Blockchain: not connected";

  return (
    <Card>
      <CardHeader
        title="System Connection Status"
        subtitle="Independent evidence and Cardano blockchain mode status."
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={checking}
            onClick={handleCheckApi}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{checking ? "Checking..." : "Check Health"}</span>
          </Button>
        }
      />
      <CardBody className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">Operating Mode</span>
            <StatusPill
              label={config.isMockMode ? "MOCK" : "MIXED / LIVE"}
              tone={config.isMockMode ? "neutral" : "ok"}
            />
          </div>
          <p className="mt-1 text-slate-600">{modeSummary}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">
              Evidence Service
            </span>
            <StatusPill
              label={
                config.isEvidenceMockMode
                  ? "Mock Mode"
                  : reachability.status === "reachable"
                    ? "Healthy"
                    : reachability.status === "unreachable"
                      ? "Unavailable"
                      : "HTTP / Not checked"
              }
              tone={
                config.isEvidenceMockMode
                  ? "neutral"
                  : reachability.status === "reachable"
                    ? "ok"
                    : reachability.status === "unreachable"
                      ? "error"
                      : "warn"
              }
            />
          </div>
          <p className="mt-1 font-mono text-[11px] break-all text-slate-600">
            {config.isEvidenceMockMode
              ? "Local browser mock fixtures"
              : "Browser proxy: /api/evidence"}
          </p>
          {!config.isEvidenceMockMode ? (
            <p className="mt-1 text-[11px] text-slate-600">
              {reachability.detail}
            </p>
          ) : null}
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">
              Cardano Warranty Service
            </span>
            <StatusPill
              label={
                config.isMockMode
                  ? "Mock Active"
                  : config.isCardanoConfigured
                    ? config.cardanoProvider === "emulator"
                      ? "Emulator Active"
                      : `Cardano (${config.cardanoNetwork})`
                    : "Not connected"
              }
              tone={
                config.isMockMode
                  ? "neutral"
                  : config.isCardanoConfigured
                    ? "ok"
                    : "warn"
              }
            />
          </div>
          <p className="mt-1 text-slate-600">
            {config.isMockMode
              ? "Simulated warranty ledger active in frontend-only mock mode."
              : config.isCardanoConfigured
                ? cardanoStatus?.policyId
                  ? `${cardanoStatus.isEmulator ? "Local Lucid Emulator" : `Cardano ${cardanoStatus.network}`} • Policy ${cardanoStatus.policyId.slice(0, 12)}...`
                  : config.cardanoProvider === "emulator"
                    ? "Local Cardano Ledger Emulator configured (Plutus V3 Aiken escrow)."
                    : `Connected to Cardano ${config.cardanoNetwork} via Member 1 adapter.`
                : "Blockchain: not connected (Cardano settlement disabled)."}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">
              CIP-30 Browser Wallet
            </span>
            <StatusPill
              label={
                config.isChainMockMode
                  ? "Disabled in mock"
                  : session.status === "connected"
                    ? "Connected"
                    : providers.length > 0
                      ? `Detected (${providers.length})`
                      : "Unavailable"
              }
              tone={
                config.isChainMockMode
                  ? "neutral"
                  : session.status === "connected"
                    ? "ok"
                    : providers.length > 0
                      ? "warn"
                      : "neutral"
              }
            />
          </div>
          <p className="mt-1 text-slate-600">
            {config.isChainMockMode
              ? "Simulated wallet mode active."
              : session.status === "connected"
                ? `${session.providerName} (${session.walletNetwork})`
                : providers.length > 0
                  ? `Available: ${providers.map((p) => p.name).join(", ")}`
                  : "No compatible Cardano wallet detected."}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">
              Cardano Network &amp; Explorer
            </span>
            <StatusPill
              label={config.cardanoNetwork.toUpperCase()}
              tone={session.isMainnetBlocked ? "error" : "ok"}
            />
          </div>
          <p className="mt-1 text-slate-600">
            Target: {config.cardanoNetwork} • Explorer:{" "}
            {explorerValidation.valid ? "Configured (HTTPS)" : "Not configured"}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">Data Schemas</span>
            <StatusPill
              label={config.evidenceMode === "http" ? "M2 HTTP v1" : "Local"}
              tone="neutral"
            />
          </div>
          <p className="mt-1 flex items-center gap-1 text-slate-600">
            <Activity className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              {config.evidenceMode === "http"
                ? "Backend v1 DTOs mapped to local schemas."
                : "Using local frontend schemas for demonstration."}
            </span>
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 sm:col-span-2 lg:col-span-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">
              Midnight Privacy Verifier (Battery 80%–100% ZK Policy)
            </span>
            <StatusPill
              label={
                !midnightChecked
                  ? "Not checked"
                  : midnightStatus?.status === "ready"
                    ? "Configured"
                    : "Unavailable"
              }
              tone={
                !midnightChecked
                  ? "neutral"
                  : midnightStatus?.status === "ready"
                    ? "ok"
                    : "warn"
              }
            />
          </div>
          <p className="mt-1 text-slate-600">
            {!midnightChecked
              ? "Click Check Health to inspect /api/privacy/battery/verify availability (compiled Compact artifacts, server allowlist, and indexer configuration)."
              : midnightStatus
                ? midnightStatus.reason
                : "Unable to reach /api/privacy/battery/verify."}
          </p>
        </div>
      </CardBody>
    </Card>
  );
}
