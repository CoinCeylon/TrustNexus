"use client";

import { AlertTriangle, ArrowLeft, Info, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { LinkButton } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  ComplianceStatusBadge,
  IdentityStatusBadge,
  SimulatedBadge,
  WarrantyStateBadge,
} from "@/components/ui/StatusBadge";
import { InspectionEvidenceCard } from "@/features/passport/InspectionEvidenceCard";
import { MidnightBatteryVerificationCard } from "@/features/passport/MidnightBatteryVerificationCard";
import { PassportQrCode } from "@/features/passport/PassportQrCode";
import { PublicInspectionHistoryCard } from "@/features/passport/PublicInspectionHistoryCard";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import {
  type DeviceDetailsResult,
  getChainAdapter,
  getEvidenceApiClient,
  isChainAdapterIntegrated,
} from "@/lib/adapters";
import { getAppConfig } from "@/lib/config";
import type { EvidenceMode } from "@/lib/config";
import {
  formatDisplayModel,
  formatDisplayTestAda,
  formatDisplayText,
  formatUtcDate,
  formatUtcDateTime,
  formatWarrantyLabel,
} from "@/lib/format";
import { clearDeprecatedHttpSessionCaches } from "@/lib/http-session-cache";
import type {
  ComplianceStatus,
  IdentityStatus,
} from "@/types/shared.temp";

interface PassportDetailViewProps {
  deviceId: string;
  details: DeviceDetailsResult | null;
  isMockMode: boolean;
  evidenceMode?: EvidenceMode;
  initialLoadError?: string | null;
}

function formatIdentityLabel(status: IdentityStatus): string {
  switch (status) {
    case "consistent":
      return "Consistent";
    case "conflict":
      return "Conflict detected";
    case "unknown":
      return "Unassessed / Unknown";
  }
}

function formatComplianceLabel(status: ComplianceStatus): string {
  switch (status) {
    case "documented":
      return "Documented";
    case "not_verified":
      return "NOT VERIFIED";
    case "non_compliant_flagged":
      return "Flagged non-compliant";
  }
}

export function PassportDetailView({
  deviceId,
  details: initialDetails,
  isMockMode,
  evidenceMode = isMockMode ? "mock" : "http",
  initialLoadError = null,
}: PassportDetailViewProps) {
  const { developerDetails } = useUiPreferences();
  const appConfig = getAppConfig();
  const isEvidenceMock = evidenceMode === "mock";
  const [details, setDetails] = useState<DeviceDetailsResult | null>(
    initialDetails
  );
  const [syncError, setSyncError] = useState<string | null>(initialLoadError);
  const chainIntegrated = isChainAdapterIntegrated();

  const refreshPassportFromService = useCallback(async () => {
    try {
      const service = getEvidenceApiClient();
      const latest = await service.getDevice(deviceId);
      if (latest && chainIntegrated && !isMockMode) {
        try {
          const allWarranties = await getChainAdapter().listWarranties();
          latest.warranties = allWarranties.filter(
            (w) => w.deviceId === deviceId
          );
          latest.warrantiesSupported = true;
        } catch {
          // Keep existing warranties if Cardano temporarily unreachable.
        }
      }
      setDetails(latest);
      setSyncError(null);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : "Failed to load passport."
      );
    }
  }, [chainIntegrated, deviceId, isMockMode]);

  useEffect(() => {
    let cancelled = false;
    if (!isEvidenceMock) {
      clearDeprecatedHttpSessionCaches();
      if (initialLoadError) {
        return () => {
          cancelled = true;
        };
      }
    }

    async function syncFromService() {
      try {
        const service = getEvidenceApiClient();
        const latest = await service.getDevice(deviceId);
        if (latest && chainIntegrated && !isMockMode) {
          try {
            const allWarranties = await getChainAdapter().listWarranties();
            latest.warranties = allWarranties.filter(
              (w) => w.deviceId === deviceId
            );
            latest.warrantiesSupported = true;
          } catch {
            // Keep SSR warranties on transient fetch error.
          }
        }
        if (!cancelled) {
          setDetails(latest);
        }
      } catch (err) {
        if (!cancelled) {
          setSyncError(
            err instanceof Error ? err.message : "Failed to load passport."
          );
        }
      }
    }
    void syncFromService();
    return () => {
      cancelled = true;
    };
  }, [chainIntegrated, deviceId, isEvidenceMock, isMockMode, initialLoadError]);

  if (syncError) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <ErrorState
          title="Evidence Service Unavailable"
          message={syncError}
          action={
            <LinkButton href="/passport" variant="outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Passport Lookup</span>
            </LinkButton>
          }
        />
      </div>
    );
  }

  if (!details) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <ErrorState
          title="Device Passport Not Found"
          message={`No device passport matches "${deviceId}". Check the opaque passport UUID or register a device in the Inspector Desk.`}
          action={
            <div className="flex flex-wrap gap-2">
              <LinkButton href="/passport" variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Passport Lookup</span>
              </LinkButton>
              <LinkButton href="/inspector" variant="primary" size="sm">
                <span>Open Inspector Desk</span>
              </LinkButton>
            </div>
          }
        />
      </div>
    );
  }

  const { passport, evidences, warranties, publicPassport } = details;
  const hasConflictWarning =
    passport.identityStatus === "conflict" ||
    Boolean(publicPassport?.warnings.includes("IDENTITY_CONFLICT"));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/passport"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Passport Lookup</span>
        </Link>
        {!isEvidenceMock ? (
          <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
            Evidence: live simulated API
          </span>
        ) : null}
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
        Documented compliance does not guarantee physical authenticity.
      </p>

      {hasConflictWarning ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-red-950"
        >
          <ShieldAlert
            className="mt-0.5 h-5 w-5 shrink-0 text-red-700"
            aria-hidden="true"
          />
          <div className="text-sm">
            <p className="font-semibold text-red-900">
              Conflicting Observed Identity Warning
            </p>
            <p className="mt-0.5 text-red-900">
              Observed evidence for this device is inconsistent. A copied QR
              code or label does not prove physical device identity.
            </p>
          </div>
        </div>
      ) : null}

      {passport.complianceStatus === "not_verified" ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
        >
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <div className="text-sm">
            <p className="font-semibold text-amber-900">
              Import &amp; Compliance Record: NOT VERIFIED
            </p>
            <p className="mt-0.5 text-amber-900">
              Import documentation was not provided and is shown as NOT
              VERIFIED. Missing documentation does not prove the device is
              illegal or counterfeit.
            </p>
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader
          title={formatDisplayModel(passport.model, developerDetails)}
          subtitle={
            developerDetails || !isEvidenceMock
              ? `Passport UUID: ${passport.deviceId}`
              : "Independent device passport"
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <IdentityStatusBadge status={passport.identityStatus} />
              <ComplianceStatusBadge status={passport.complianceStatus} />
              {isEvidenceMock || passport.simulated ? (
                <SimulatedBadge />
              ) : null}
            </div>
          }
        />
        <CardBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Identity Status
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {publicPassport
                  ? publicPassport.identityStatus
                  : formatIdentityLabel(passport.identityStatus)}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Tracked separately from import compliance and verification.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Compliance Status
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {formatComplianceLabel(passport.complianceStatus)}
              </p>
              {publicPassport?.compliance.status === "DOCUMENTED" ||
              publicPassport?.compliance.status === "NON_COMPLIANT" ? (
                <p className="mt-0.5 text-xs text-slate-600">
                  Source: {publicPassport.compliance.sourceLabel} (
                  {formatUtcDateTime(publicPassport.compliance.reviewedAtMs)})
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-slate-600">
                  {!isEvidenceMock
                    ? "Recorded by the simulated evidence service (not independently verified legal compliance)."
                    : "Documented compliance does not guarantee physical authenticity."}
                </p>
              )}
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Privacy Protection
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                Opaque Identifier Only
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Raw device identifiers, serial numbers, private notes, and
                invoices are never published here.
              </p>
            </div>
          </div>

          {passport.provenanceNote ? (
            <p className="text-sm text-slate-700">
              {formatDisplayText(passport.provenanceNote, developerDetails)}
            </p>
          ) : null}

          <PassportQrCode deviceId={passport.deviceId} />
        </CardBody>
      </Card>

      {!isEvidenceMock && publicPassport ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              Inspection History ({publicPassport.inspections.length})
            </h2>
            <Link
              href={`/inspector?deviceId=${encodeURIComponent(passport.deviceId)}`}
              className="text-xs font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              + Record New Inspection
            </Link>
          </div>

          {publicPassport.inspections.length === 0 ? (
            <Card>
              <CardBody className="space-y-2 text-sm text-slate-600">
                <p className="font-semibold text-slate-900">
                  No inspection reports recorded for this passport yet.
                </p>
                <p className="text-xs text-slate-600">
                  Once an approved demo inspector submits signed findings,
                  dated records appear here directly from the persistent SQLite
                  evidence service.
                </p>
              </CardBody>
            </Card>
          ) : (
            <>
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700"
              >
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-slate-600"
                  aria-hidden="true"
                />
                <p>
                  Public history displays structured identity, condition,
                  checks, limitations, and live key-trust status from SQLite.
                  Private inspector notes and raw identifiers are omitted.
                </p>
              </div>
              {publicPassport.inspections.map((entry) => (
                <PublicInspectionHistoryCard
                  key={entry.evidenceId}
                  passportId={publicPassport.passportId}
                  entry={entry}
                  onPassportRefresh={refreshPassportFromService}
                />
              ))}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              Inspection Findings ({evidences.length})
            </h2>
            <Link
              href={`/inspector?deviceId=${encodeURIComponent(passport.deviceId)}`}
              className="text-xs font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              + Record New Inspection
            </Link>
          </div>

          {evidences.length === 0 ? (
            <Card>
              <CardBody className="text-sm text-slate-600">
                No inspection reports have been published for this device yet.{" "}
                <Link
                  href={`/inspector?deviceId=${encodeURIComponent(passport.deviceId)}`}
                  className="font-semibold text-[#1D4ED8] hover:underline"
                >
                  Open Inspector Desk
                </Link>{" "}
                to add findings.
              </CardBody>
            </Card>
          ) : (
            evidences.map((ev) => (
              <InspectionEvidenceCard
                key={ev.evidenceId}
                evidence={ev}
                isMockMode={isEvidenceMock}
              />
            ))
          )}
        </div>
      )}

      <MidnightBatteryVerificationCard
        deviceId={passport.deviceId}
        inspections={
          !isEvidenceMock && publicPassport
            ? publicPassport.inspections.map((entry) => ({
                evidenceId: entry.evidenceId,
                label: `${entry.issuerLabel} (${entry.verificationStatus})`,
              }))
            : evidences.map((ev) => ({
                evidenceId: ev.evidenceId,
                label: ev.issuerLabel ?? ev.issuerId,
              }))
        }
      />

      <Card>
        <CardHeader
          title="Collateral-Backed Warranty"
          subtitle={
            isMockMode
              ? "Simulated warranty records. Mock collateral does not represent real ADA locked on Cardano."
              : chainIntegrated
                ? appConfig.cardanoProvider === "emulator"
                  ? "Cardano Ledger Emulator (local Plutus V3 escrow; not public testnet)."
                  : `Cardano ${appConfig.cardanoNetwork} testnet escrow (25 test ADA).`
                : "Blockchain: not connected."
          }
          action={isMockMode ? <SimulatedBadge /> : undefined}
        />
        <CardBody>
          {!chainIntegrated ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
              <p className="font-semibold">
                Blockchain settlement is not connected yet.
              </p>
              <p className="mt-1">
                Warranty funding, collateral escrow, and claim settlement await
                Cardano integration. Mock warranties are hidden in this mode.
              </p>
            </div>
          ) : warranties.length === 0 ? (
            <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  No warranty available
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  No warranty collateral has been funded for this device yet.
                </p>
              </div>
              <LinkButton href="/retailer" variant="outline" size="sm">
                Open Retailer Desk
              </LinkButton>
            </div>
          ) : (
            <div className="space-y-3">
              {warranties.map((w) => (
                <div
                  key={w.warrantyId}
                  className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-semibold text-slate-900 ${
                          developerDetails ? "font-mono" : ""
                        }`}
                      >
                        {formatWarrantyLabel(w, [passport], developerDetails)}
                      </span>
                      <WarrantyStateBadge state={w.state} />
                    </div>
                    <p className="text-xs text-slate-700">
                      Collateral:{" "}
                      <span className="font-semibold">
                        {formatDisplayTestAda(
                          w.collateralLovelace,
                          developerDetails
                        )}
                      </span>{" "}
                      • Expiry: {formatUtcDate(w.expiryMs)}
                    </p>
                    {w.policySummary ? (
                      <p className="text-xs text-slate-600">
                        {formatDisplayText(w.policySummary, developerDetails)}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <LinkButton
                      href={`/warranty/${w.warrantyId}`}
                      variant="outline"
                      size="sm"
                    >
                      View Warranty Details
                    </LinkButton>
                    {w.state === "ACTIVE" ? (
                      <LinkButton
                        href={`/claims?warrantyId=${encodeURIComponent(w.warrantyId)}`}
                        variant="primary"
                        size="sm"
                      >
                        Open Claim
                      </LinkButton>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
