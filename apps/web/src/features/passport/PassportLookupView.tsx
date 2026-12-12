"use client";

import { ArrowRight, Loader2, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { DemoResetControl } from "@/components/ui/DemoResetControl";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  ComplianceStatusBadge,
  IdentityStatusBadge,
  SimulatedBadge,
} from "@/components/ui/StatusBadge";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import {
  getEvidenceApiClient,
  getSimulatedEvidenceCounts,
} from "@/lib/adapters";
import type { EvidenceMode } from "@/lib/config";
import { formatDisplayModel, formatDisplayText } from "@/lib/format";
import type { DevicePassport } from "@/types/shared.temp";

interface PassportLookupViewProps {
  devices: DevicePassport[];
  isMockMode: boolean;
  evidenceMode?: EvidenceMode;
  directoryUnavailableReason?: string | null;
}

const SCENARIO_CAPTIONS: Record<string, string> = {
  "11111111-1111-4111-8111-111111111101": "Documented device",
  "22222222-2222-4222-8222-222222222202": "Missing import records",
  "33333333-3333-4333-8333-333333333303": "Conflicting identity",
  "44444444-4444-4444-8444-444444444404": "Covered fault, open claim",
  "55555555-5555-4555-8555-555555555505": "No warranty yet",
};

function getScenarioCaption(device: DevicePassport): string {
  return (
    SCENARIO_CAPTIONS[device.deviceId] ??
    (device.simulated ? "Registered sample device" : "Device record")
  );
}

export function PassportLookupView({
  devices: initialDevices,
  isMockMode,
  evidenceMode = isMockMode ? "mock" : "http",
  directoryUnavailableReason = null,
}: PassportLookupViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { developerDetails } = useUiPreferences();
  const isEvidenceMock = evidenceMode === "mock";
  const preselectedDevice = isEvidenceMock
    ? searchParams.get("device")?.trim() ?? ""
    : "";

  const [devices, setDevices] = useState<DevicePassport[]>(initialDevices);
  const [deviceIdInput, setDeviceIdInput] = useState(preselectedDevice);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [hasCustomData, setHasCustomData] = useState(false);

  async function refreshRegistry() {
    if (!isMockMode) return;
    const service = getEvidenceApiClient();
    const list = await service.listDevices();
    setDevices(list);
    setHasCustomData(getSimulatedEvidenceCounts().hasStateMutations);
  }

  useEffect(() => {
    if (!isEvidenceMock) return;
    let cancelled = false;
    async function syncFromStore() {
      try {
        const service = getEvidenceApiClient();
        const list = await service.listDevices();
        const counts = isMockMode
          ? getSimulatedEvidenceCounts()
          : { hasStateMutations: false };
        if (!cancelled) {
          setDevices(list);
          setHasCustomData(counts.hasStateMutations);
        }
      } catch {
        // Ignore transient sync issues; SSR initialDevices remains displayed.
      }
    }
    syncFromStore();
    return () => {
      cancelled = true;
    };
  }, [isEvidenceMock, isMockMode]);

  async function handleLookupSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLookingUp) return;

    const trimmed = deviceIdInput.trim();
    if (!trimmed) {
      setValidationError(
        "Enter an opaque device passport UUID before searching."
      );
      setLookupError(null);
      return;
    }

    setValidationError(null);
    setLookupError(null);
    setIsLookingUp(true);

    try {
      const service = getEvidenceApiClient();
      const found = await service.getDevice(trimmed);
      if (!found) {
        router.push(`/passport/${encodeURIComponent(trimmed)}`);
        return;
      }
      router.push(`/passport/${encodeURIComponent(found.passport.deviceId)}`);
    } catch (err) {
      setLookupError(
        err instanceof Error
          ? err.message
          : "Evidence service unavailable. Check your backend configuration."
      );
      setIsLookingUp(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Buyer: Device Passport Lookup
            </h1>
            {!isEvidenceMock ? (
              <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
                Evidence: live simulated API
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Verify device compliance status and inspection evidence using an
            opaque passport UUID.
          </p>
        </div>
        {isMockMode && developerDetails ? (
          <div className="flex flex-wrap items-center gap-2">
            <DemoResetControl
              hasCustomData={hasCustomData}
              onResetComplete={refreshRegistry}
            />
          </div>
        ) : null}
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
        Documented compliance does not guarantee physical authenticity.
      </p>

      <Card>
        <CardHeader
          title="Look Up a Device Passport"
          subtitle={
            isEvidenceMock && developerDetails
              ? "Paste a fixture UUID or newly registered UUID, or enter 'test-unknown' to test unknown-device handling."
              : isEvidenceMock
                ? "Enter an opaque device passport UUID or choose a sample device below."
                : "Enter a backend device passport UUID returned by the evidence service."
          }
        />
        <CardBody className="space-y-3">
          <form
            onSubmit={handleLookupSubmit}
            noValidate
            className="flex flex-col gap-3 sm:flex-row sm:items-start"
          >
            <div className="flex-1">
              <label
                htmlFor="passport-uuid-input"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Device Passport UUID
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="passport-uuid-input"
                  type="text"
                  value={deviceIdInput}
                  onChange={(e) => {
                    setDeviceIdInput(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder={
                    isEvidenceMock
                      ? "e.g. 11111111-1111-4111-8111-111111111101"
                      : "Enter backend passport UUID"
                  }
                  aria-invalid={Boolean(validationError)}
                  aria-describedby={
                    validationError
                      ? "passport-uuid-error"
                      : "passport-uuid-help"
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                />
              </div>
              {validationError ? (
                <p
                  id="passport-uuid-error"
                  role="alert"
                  className="mt-1.5 text-xs font-medium text-red-700"
                >
                  {validationError}
                </p>
              ) : (
                <p
                  id="passport-uuid-help"
                  className="mt-1.5 text-xs text-slate-500"
                >
                  Opaque UUIDs only — raw device identifiers, serial numbers,
                  and personal details are never searched or displayed publicly.
                </p>
              )}
            </div>
            <div className="sm:pt-5">
              <Button type="submit" variant="primary" disabled={isLookingUp}>
                {isLookingUp ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : null}
                <span>
                  {isLookingUp ? "Looking up..." : "Lookup Passport"}
                </span>
                {!isLookingUp ? (
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                ) : null}
              </Button>
            </div>
          </form>

          {lookupError ? (
            <ErrorState
              title="Passport Lookup Failed"
              message={lookupError}
            />
          ) : null}
        </CardBody>
      </Card>

      {!isEvidenceMock || directoryUnavailableReason ? (
        <Card>
          <CardHeader
            title="Passport Directory Not Supported by Evidence Service"
            subtitle="Use the passport UUID lookup form above to inspect a device registered on the backend."
          />
          <CardBody className="space-y-2 text-xs text-slate-700">
            <p>
              {directoryUnavailableReason ??
                "The live simulated evidence service does not list all device passports."}
            </p>
            <p className="text-slate-600">
              To create and inspect a device passport, open the{" "}
              <Link
                href="/inspector"
                className="font-semibold text-[#1D4ED8] hover:underline"
              >
                Inspector Desk
              </Link>{" "}
              or paste a known passport UUID above.
            </p>
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader
            title={`Sample Device Passports (${devices.length})`}
            subtitle="Select a device to view inspection findings, compliance records, and warranty protection."
          />
          <CardBody className="grid gap-4 md:grid-cols-2">
            {devices.map((device) => {
              const isHighlighted =
                Boolean(preselectedDevice) &&
                preselectedDevice === device.deviceId;
              return (
                <div
                  key={device.deviceId}
                  className={`flex flex-col justify-between rounded-lg border p-4 ${
                    isHighlighted
                      ? "border-[#1D4ED8] bg-blue-50/40 ring-2 ring-[#1D4ED8]/20"
                      : "border-slate-200 bg-slate-50/70"
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          {formatDisplayModel(device.model, developerDetails)}
                        </h3>
                        {isEvidenceMock ? (
                          <p className="mt-0.5 text-xs font-medium text-[#0D9488]">
                            {getScenarioCaption(device)}
                          </p>
                        ) : null}
                      </div>
                      {isEvidenceMock || device.simulated ? (
                        <SimulatedBadge />
                      ) : null}
                    </div>
                    {developerDetails ? (
                      <p className="font-mono text-xs break-all text-slate-600">
                        UUID: {device.deviceId}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      <IdentityStatusBadge status={device.identityStatus} />
                      <ComplianceStatusBadge status={device.complianceStatus} />
                    </div>
                    {device.provenanceNote ? (
                      <p className="text-xs leading-relaxed text-slate-600">
                        {formatDisplayText(
                          device.provenanceNote,
                          developerDetails
                        )}
                      </p>
                    ) : null}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3">
                    <span className="text-xs text-slate-500">
                      Inspection reports: {device.evidenceIds.length}
                    </span>
                    <Link
                      href={`/passport/${device.deviceId}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                    >
                      <span>Open Passport</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
