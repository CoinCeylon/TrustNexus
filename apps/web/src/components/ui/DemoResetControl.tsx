"use client";

import { Clock, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  getSimulatedDemoClockOverrideMs,
  resetSimulatedEvidenceData,
  setSimulatedDemoClockOverrideMs,
} from "@/lib/adapters";
import { DEMO_POLICY_DEFAULTS } from "@/lib/demo-presets";
import { formatUtcDateTime } from "@/lib/format";

interface DemoResetControlProps {
  hasCustomData: boolean;
  onResetComplete: () => Promise<void> | void;
  showClockToggle?: boolean;
  onClockChanged?: () => Promise<void> | void;
}

export function DemoResetControl({
  hasCustomData,
  onResetComplete,
  showClockToggle = false,
  onClockChanged,
}: DemoResetControlProps) {
  const [confirming, setConfirming] = useState(false);
  const [clockOverride, setClockOverride] = useState<number | null>(() => {
    try {
      return getSimulatedDemoClockOverrideMs();
    } catch {
      return null;
    }
  });

  async function handleConfirmReset() {
    resetSimulatedEvidenceData();
    setClockOverride(null);
    setConfirming(false);
    await onResetComplete();
  }

  async function handleTogglePostExpiryClock() {
    const next =
      clockOverride === null ? DEMO_POLICY_DEFAULTS.POST_EXPIRY_DEMO_MS : null;
    setSimulatedDemoClockOverrideMs(next);
    setClockOverride(next);
    if (onClockChanged) {
      await onClockChanged();
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {showClockToggle ? (
        <Button
          type="button"
          variant={clockOverride !== null ? "secondary" : "outline"}
          size="sm"
          onClick={handleTogglePostExpiryClock}
          title="Mock-only demo clock for testing expiry/refund eligibility without changing system time"
        >
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {clockOverride !== null
              ? `Mock Clock: ${formatUtcDateTime(clockOverride)} (Click for Live)`
              : "Demo Clock: Live (Simulate Post-Expiry)"}
          </span>
        </Button>
      ) : null}

      {hasCustomData || clockOverride !== null ? (
        confirming ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs text-amber-950">
            <span className="font-medium">
              Reset all TrueCircuit simulated data?
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleConfirmReset}
            >
              Confirm Reset
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setConfirming(true)}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Simulated Data</span>
          </Button>
        )
      ) : null}
    </div>
  );
}
