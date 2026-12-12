import { Suspense } from "react";
import { LoadingState } from "@/components/ui/LoadingState";
import { InspectorDeskView } from "@/features/inspection/InspectorDeskView";
import { getEvidenceApiClient } from "@/lib/adapters";
import { getAppConfig } from "@/lib/config";
import type { DevicePassport } from "@/types/shared.temp";

async function InspectorDeskLoader({
  searchParams,
}: {
  searchParams: Promise<{ deviceId?: string | string[] }>;
}) {
  const config = getAppConfig();
  const client = getEvidenceApiClient();
  const resolvedSearch = await searchParams;
  const rawDeviceId = resolvedSearch.deviceId;
  const initialDeviceId = Array.isArray(rawDeviceId)
    ? rawDeviceId[0]
    : rawDeviceId;

  let devices: DevicePassport[] = [];
  let directoryUnavailableReason: string | null = null;

  try {
    devices = await client.listDevices();
  } catch (err) {
    directoryUnavailableReason =
      err instanceof Error
        ? err.message
        : "Device directory unavailable; enter a passport UUID or register a new device.";
  }

  return (
    <InspectorDeskView
      devices={devices}
      initialDeviceId={initialDeviceId}
      isMockMode={config.isMockMode}
      evidenceMode={config.evidenceMode}
      directoryUnavailableReason={directoryUnavailableReason}
    />
  );
}

export default function InspectorPage({
  searchParams,
}: {
  searchParams: Promise<{ deviceId?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <LoadingState
          title="Loading Inspector Desk..."
          description="Preparing device list and inspection workspace."
        />
      }
    >
      <InspectorDeskLoader searchParams={searchParams} />
    </Suspense>
  );
}
