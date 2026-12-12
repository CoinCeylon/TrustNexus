import { FlaskConical } from "lucide-react";
import type { EvidenceMode } from "@/lib/config";

export function MockModeBanner({
  evidenceMode = "mock",
}: {
  evidenceMode?: EvidenceMode;
}) {
  return (
    <div
      role="region"
      aria-label="Mock mode notice"
      className="border-b border-amber-300 bg-amber-50 text-amber-950"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-2 text-xs font-medium sm:px-6">
        <FlaskConical
          className="h-4 w-4 shrink-0 text-amber-700"
          aria-hidden="true"
        />
        {evidenceMode === "http" ? (
          <span>
            MOCK MODE — Evidence: live simulated API • Blockchain: not connected
            (mock chain actions disabled in HTTP evidence mode). No real
            blockchain activity.
          </span>
        ) : (
          <span>
            MOCK MODE — Frontend-only mock mode. Simulated inspection evidence
            and transactions. No real blockchain activity.
          </span>
        )}
      </div>
    </div>
  );
}
