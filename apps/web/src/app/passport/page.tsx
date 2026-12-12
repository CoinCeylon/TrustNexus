import { Suspense } from "react";
import { LoadingState } from "@/components/ui/LoadingState";
import { PassportLookupView } from "@/features/passport/PassportLookupView";
import { getEvidenceApiClient } from "@/lib/adapters";
import { getAppConfig } from "@/lib/config";
import type { DevicePassport } from "@/types/shared.temp";

async function PassportLookupLoader() {
  const config = getAppConfig();
  const client = getEvidenceApiClient();
  let devices: DevicePassport[] = [];
  let directoryUnavailableReason: string | null = null;

  try {
    devices = await client.listDevices();
  } catch (err) {
    directoryUnavailableReason =
      err instanceof Error
        ? err.message
        : "Device directory is unavailable in real mode.";
  }

  return (
    <PassportLookupView
      devices={devices}
      isMockMode={config.isMockMode}
      evidenceMode={config.evidenceMode}
      directoryUnavailableReason={directoryUnavailableReason}
    />
  );
}

export default function PassportPage() {
  return (
    <Suspense
      fallback={
        <LoadingState
          title="Loading device passport lookup..."
          description="Preparing device passport directory."
        />
      }
    >
      <PassportLookupLoader />
    </Suspense>
  );
}
