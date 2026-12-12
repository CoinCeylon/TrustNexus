import { Suspense } from "react";
import { LoadingState } from "@/components/ui/LoadingState";
import { PassportDetailView } from "@/features/passport/PassportDetailView";
import { type DeviceDetailsResult, getEvidenceApiClient } from "@/lib/adapters";
import { getAppConfig } from "@/lib/config";

async function PassportDetailLoader({
  params,
}: {
  params: Promise<{ deviceId: string }>;
}) {
  const { deviceId } = await params;
  const decodedId = decodeURIComponent(deviceId);
  const config = getAppConfig();
  const client = getEvidenceApiClient();

  let details: DeviceDetailsResult | null = null;
  let initialLoadError: string | null = null;

  try {
    details = await client.getDevice(decodedId);
  } catch (err) {
    initialLoadError =
      err instanceof Error
        ? err.message
        : "Evidence API unavailable. Check the configured backend URL or contact the integration team.";
  }

  return (
    <PassportDetailView
      deviceId={decodedId}
      details={details}
      isMockMode={config.isMockMode}
      evidenceMode={config.evidenceMode}
      initialLoadError={initialLoadError}
    />
  );
}

export default function PassportDetailPage({
  params,
}: {
  params: Promise<{ deviceId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <LoadingState
          title="Loading device passport..."
          description="Loading inspection findings and warranty status."
        />
      }
    >
      <PassportDetailLoader params={params} />
    </Suspense>
  );
}
