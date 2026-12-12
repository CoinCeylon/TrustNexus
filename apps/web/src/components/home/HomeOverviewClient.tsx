"use client";

import {
  ClipboardCheck,
  FileSearch,
  Lock,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { GuidedDemoBar } from "@/components/layout/GuidedDemoBar";
import { type EvidenceMode } from "@/lib/config";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { IntegrationStatusPanel } from "@/components/ui/IntegrationStatusPanel";
import {
  ComplianceStatusBadge,
  IdentityStatusBadge,
  SimulatedBadge,
  WarrantyStateBadge,
} from "@/components/ui/StatusBadge";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import { formatSimulatedTestAda, formatUtcDate } from "@/lib/format";
import type { DevicePassport, Warranty } from "@/types/shared.temp";

interface HomeOverviewClientProps {
  isMockMode: boolean;
  evidenceMode?: EvidenceMode;
  chainIntegrated?: boolean;
  cardanoNetwork: string;
  devices: DevicePassport[];
  devicesUnavailableMsg: string | null;
  warranties: Warranty[];
  warrantiesUnavailableMsg: string | null;
}

export function HomeOverviewClient({
  isMockMode,
  evidenceMode = isMockMode ? "mock" : "http",
  chainIntegrated = isMockMode,
  cardanoNetwork,
  devices,
  devicesUnavailableMsg,
  warranties,
  warrantiesUnavailableMsg,
}: HomeOverviewClientProps) {
  const { developerDetails } = useUiPreferences();

  return (
    <div className="space-y-8">
      <GuidedDemoBar
        isMockMode={isMockMode}
        evidenceMode={evidenceMode}
        chainIntegrated={chainIntegrated}
        variant="full"
      />

      <section aria-labelledby="roles-heading" className="space-y-3">
        <h2 id="roles-heading" className="text-lg font-bold text-slate-900">
          How TrueCircuit works across roles
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardBody className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0B192C]">
                <FileSearch
                  className="h-4 w-4 text-[#1D4ED8]"
                  aria-hidden="true"
                />
                <span>Buyer</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                Check a device passport before purchase to review identity
                consistency, import status, technician findings, and warranty
                coverage.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardBody className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0B192C]">
                <Lock className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
                <span>Retailer</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                Lock 25 test ADA collateral for documented devices and track
                warranty expiry or claim protection.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardBody className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0B192C]">
                <ClipboardCheck
                  className="h-4 w-4 text-[#1D4ED8]"
                  aria-hidden="true"
                />
                <span>Inspector</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                Sign bench findings labeled Supported, Disputed, or Unknown, and
                decide open warranty claims.
              </p>
            </CardBody>
          </Card>
        </div>
      </section>

      {developerDetails ? (
        <div className="space-y-6">
          <IntegrationStatusPanel />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title={
                  isMockMode
                    ? `Sample Device Passports (${devices.length})`
                    : "Device Passport Directory"
                }
                subtitle={
                  isMockMode
                    ? "Simulated inspection fixtures stored locally"
                    : "Loaded from the configured Evidence Service"
                }
                action={isMockMode ? <SimulatedBadge /> : undefined}
              />
              <CardBody className="space-y-3">
                {devicesUnavailableMsg ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                    <p className="font-semibold">Directory Unavailable</p>
                    <p className="mt-1">{devicesUnavailableMsg}</p>
                  </div>
                ) : (
                  devices.map((device) => (
                    <Link
                      key={device.deviceId}
                      href={`/passport/${device.deviceId}`}
                      className="block rounded-lg border border-slate-200 bg-slate-50/70 p-3 transition-colors hover:border-blue-300 hover:bg-blue-50/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {device.model}
                        </span>
                        <span className="text-xs font-semibold text-[#1D4ED8]">
                          Inspect →
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <IdentityStatusBadge status={device.identityStatus} />
                        <ComplianceStatusBadge
                          status={device.complianceStatus}
                        />
                      </div>
                    </Link>
                  ))
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title={
                  isMockMode
                    ? `Sample Warranty Escrow Records (${warranties.length})`
                    : "Cardano Warranty Records"
                }
                subtitle={
                  isMockMode
                    ? "Simulated warranty contracts for local testing"
                    : "Loaded from the Cardano warranty service when connected"
                }
                action={isMockMode ? <SimulatedBadge /> : undefined}
              />
              <CardBody className="space-y-3">
                {warrantiesUnavailableMsg ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                    <p className="font-semibold">Warranty Service Unavailable</p>
                    <p className="mt-1">{warrantiesUnavailableMsg}</p>
                  </div>
                ) : (
                  warranties.map((warranty) => (
                    <Link
                      key={warranty.warrantyId}
                      href={`/warranty/${warranty.warrantyId}`}
                      className="block rounded-lg border border-slate-200 bg-slate-50/70 p-3 transition-colors hover:border-blue-300 hover:bg-blue-50/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {warranty.warrantyId}
                        </span>
                        <WarrantyStateBadge state={warranty.state} />
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600">
                        {formatSimulatedTestAda(warranty.collateralLovelace)} •
                        Expiry: {formatUtcDate(warranty.expiryMs)}
                      </p>
                    </Link>
                  ))
                )}
                <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]"
                    aria-hidden="true"
                  />
                  <span>
                    Testnet only ({cardanoNetwork}). Cardano mainnet and real
                    funds are never used in this demonstration.
                  </span>
                </div>
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
