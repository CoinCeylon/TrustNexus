"use client";

import { ArrowRight, ChevronDown, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { DemoResetControl } from "@/components/ui/DemoResetControl";
import {
  ComplianceStatusBadge,
  IdentityStatusBadge,
  SimulatedBadge,
} from "@/components/ui/StatusBadge";
import { DeviceRegistrationCard } from "@/features/inspection/DeviceRegistrationCard";
import { HttpInspectorDeskPanel } from "@/features/inspection/HttpInspectorDeskPanel";
import { InspectionEvidenceForm } from "@/features/inspection/InspectionEvidenceForm";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import {
  getEvidenceApiClient,
  getSimulatedEvidenceCounts,
} from "@/lib/adapters";
import type { EvidenceMode } from "@/lib/config";
import { formatDisplayModel } from "@/lib/format";
import type { DevicePassport } from "@/types/shared.temp";

interface InspectorDeskViewProps {
  devices: DevicePassport[];
  initialDeviceId?: string;
  isMockMode: boolean;
  evidenceMode?: EvidenceMode;
  directoryUnavailableReason?: string | null;
}

export function InspectorDeskView({
  devices: initialDevices,
  initialDeviceId,
  isMockMode,
  evidenceMode = isMockMode ? "mock" : "http",
  directoryUnavailableReason = null,
}: InspectorDeskViewProps) {
  const { developerDetails } = useUiPreferences();
  const isEvidenceMock = evidenceMode === "mock";

  if (!isEvidenceMock) {
    return <HttpInspectorDeskPanel initialDeviceId={initialDeviceId} />;
  }

  return (
    <MockInspectorDeskInner
      devices={initialDevices}
      initialDeviceId={initialDeviceId}
      isMockMode={isMockMode}
      developerDetails={developerDetails}
      directoryUnavailableReason={directoryUnavailableReason}
    />
  );
}

function MockInspectorDeskInner({
  devices: initialDevices,
  initialDeviceId,
  isMockMode,
  developerDetails,
  directoryUnavailableReason = null,
}: {
  devices: DevicePassport[];
  initialDeviceId?: string;
  isMockMode: boolean;
  developerDetails: boolean;
  directoryUnavailableReason?: string | null;
}) {
  const [devices, setDevices] = useState<DevicePassport[]>(initialDevices);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(() => {
    if (
      initialDeviceId &&
      initialDevices.some((d) => d.deviceId === initialDeviceId)
    ) {
      return initialDeviceId;
    }
    return initialDevices[0]?.deviceId ?? "";
  });
  const [uuidLookupInput, setUuidLookupInput] = useState(
    initialDeviceId ?? ""
  );
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [hasCustomData, setHasCustomData] = useState(false);

  async function refreshDevices(preferId?: string) {
    const service = getEvidenceApiClient();
    const list = await service.listDevices();
    setDevices(list);
    if (isMockMode) {
      setHasCustomData(getSimulatedEvidenceCounts().hasStateMutations);
    }
    if (preferId && list.some((d) => d.deviceId === preferId)) {
      setSelectedDeviceId(preferId);
    } else if (
      initialDeviceId &&
      list.some((d) => d.deviceId === initialDeviceId)
    ) {
      setSelectedDeviceId(initialDeviceId);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function syncOnMount() {
      try {
        const service = getEvidenceApiClient();
        const list = await service.listDevices();
        const counts = isMockMode
          ? getSimulatedEvidenceCounts()
          : { hasStateMutations: false };
        if (!cancelled) {
          setDevices(list);
          setHasCustomData(counts.hasStateMutations);
          if (
            initialDeviceId &&
            list.some((d) => d.deviceId === initialDeviceId)
          ) {
            setSelectedDeviceId(initialDeviceId);
          }
        }
      } catch {
        // Keep initial SSR devices if sync fails.
      }
    }
    syncOnMount();
    return () => {
      cancelled = true;
    };
  }, [initialDeviceId, isMockMode]);

  const selectedDevice =
    devices.find((d) => d.deviceId === selectedDeviceId) ?? null;

  async function handleUuidSelect(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = uuidLookupInput.trim();
    if (!trimmed) {
      setLookupError("Enter an opaque device passport UUID to select.");
      return;
    }

    try {
      const service = getEvidenceApiClient();
      const result = await service.getDevice(trimmed);
      if (!result) {
        setLookupError(
          `No device matches "${trimmed}". Register a new device below or check the UUID.`
        );
        return;
      }

      setLookupError(null);
      setDevices((prev) =>
        prev.some((d) => d.deviceId === result.passport.deviceId)
          ? prev.map((d) =>
              d.deviceId === result.passport.deviceId ? result.passport : d
            )
          : [...prev, result.passport]
      );
      setSelectedDeviceId(result.passport.deviceId);
    } catch (err) {
      setLookupError(
        err instanceof Error
          ? err.message
          : "Evidence service unavailable. Check your backend configuration."
      );
    }
  }

  async function handleResetDemo() {
    if (!isMockMode) return;
    const service = getEvidenceApiClient();
    const list = await service.listDevices();
    setDevices(list);
    setHasCustomData(getSimulatedEvidenceCounts().hasStateMutations);
    setSelectedDeviceId(list[0]?.deviceId ?? "");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Inspector: record findings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select a device passport, record individual bench findings with
            scope and limitations, and publish inspection evidence.
          </p>
        </div>
        {isMockMode && developerDetails ? (
          <div className="flex flex-wrap items-center gap-2">
            <DemoResetControl
              hasCustomData={hasCustomData}
              onResetComplete={handleResetDemo}
            />
          </div>
        ) : null}
      </div>

      <Card>
        <CardHeader
          title="1. Select device"
          subtitle={
            directoryUnavailableReason
              ? "Directory listing unavailable — enter a passport UUID or register a device below."
              : "Choose an existing device passport or look up one by UUID."
          }
          action={<SimulatedBadge />}
        />
        <CardBody className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {devices.length > 0 ? (
              <div>
                <label
                  htmlFor="inspector-device-select"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Available Devices ({devices.length})
                </label>
                <select
                  id="inspector-device-select"
                  value={selectedDeviceId}
                  onChange={(e) => {
                    setSelectedDeviceId(e.target.value);
                    setLookupError(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                >
                  {devices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {formatDisplayModel(d.model, developerDetails)}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <form
              onSubmit={handleUuidSelect}
              noValidate
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <label
                  htmlFor="inspector-uuid-lookup"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Look Up by Passport UUID
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="inspector-uuid-lookup"
                    type="text"
                    value={uuidLookupInput}
                    onChange={(e) => {
                      setUuidLookupInput(e.target.value);
                      if (lookupError) setLookupError(null);
                    }}
                    placeholder="Paste opaque passport UUID"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  />
                </div>
              </div>
              <Button type="submit" variant="outline" size="md">
                Select Device
              </Button>
            </form>
          </div>

          {lookupError ? (
            <p role="alert" className="text-xs font-medium text-red-700">
              {lookupError}
            </p>
          ) : null}

          {selectedDevice ? (
            <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-slate-900">
                  {formatDisplayModel(selectedDevice.model, developerDetails)}
                </p>
                <p className="text-xs text-slate-600">
                  {developerDetails ? (
                    <span className="font-mono break-all">
                      UUID: {selectedDevice.deviceId} •{" "}
                    </span>
                  ) : null}
                  Inspection reports: {selectedDevice.evidenceIds.length}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <IdentityStatusBadge status={selectedDevice.identityStatus} />
                  <ComplianceStatusBadge
                    status={selectedDevice.complianceStatus}
                  />
                </div>
              </div>
              <Link
                href={`/passport/${selectedDevice.deviceId}`}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              >
                <span>Open Buyer Passport</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <details className="group rounded-xl border border-slate-200 bg-white shadow-sm">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]">
          <span>Register new device (optional)</span>
          <ChevronDown
            className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="border-t border-slate-200 p-4 sm:p-5">
          <DeviceRegistrationCard
            isMockMode={true}
            onDeviceRegistered={(created) => {
              setDevices((prev) => [...prev, created]);
              setSelectedDeviceId(created.deviceId);
              refreshDevices(created.deviceId).catch(() => {});
            }}
          />
        </div>
      </details>

      <InspectionEvidenceForm
        selectedDevice={selectedDevice}
        isMockMode={true}
        onSubmitted={(created) => {
          refreshDevices(created.deviceId).catch(() => {});
        }}
      />
    </div>
  );
}
