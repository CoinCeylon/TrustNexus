"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SimulatedBadge, TxStateBadge } from "@/components/ui/StatusBadge";
import { TxExplorerLink } from "@/components/ui/TxExplorerLink";
import { getAppConfig } from "@/lib/config";
import type { TxResult } from "@/types/shared.temp";

export type TxLifecyclePhase =
  | "idle"
  | "awaiting_wallet"
  | "awaiting_signature"
  | "submitting"
  | "processing"
  | "submitted"
  | "waiting_confirmation"
  | "confirmed"
  | "failed"
  | "confirmation_unavailable";

interface TxLifecyclePanelProps {
  operationName: string;
  phase: TxLifecyclePhase;
  txResult: TxResult | null;
  successMessage?: string;
  isMockRecord?: boolean;
  onRetry?: () => void;
  retryLabel?: string;
  onRefreshState?: () => void;
}

function getPhaseHeading(phase: TxLifecyclePhase, isMockMode: boolean): string {
  const prefix = isMockMode ? "Simulated Transaction" : "Transaction";
  switch (phase) {
    case "awaiting_wallet":
      return "Awaiting wallet connection...";
    case "awaiting_signature":
      return "Awaiting wallet signature...";
    case "submitting":
    case "processing":
      return `Submitting ${prefix.toLowerCase()}...`;
    case "submitted":
      return `${prefix} submitted (awaiting confirmation)`;
    case "waiting_confirmation":
      return "Waiting for confirmation...";
    case "confirmed":
      return `${prefix} confirmed`;
    case "confirmation_unavailable":
      return "Submitted — confirmation unavailable";
    case "failed":
      return `${prefix} failed`;
    case "idle":
    default:
      return "";
  }
}

export function TxLifecyclePanel({
  operationName,
  phase,
  txResult,
  successMessage,
  isMockRecord,
  onRetry,
  retryLabel = "Retry Operation",
  onRefreshState,
}: TxLifecyclePanelProps) {
  if (phase === "idle") {
    return null;
  }

  const config = getAppConfig();
  const effectiveIsMock = isMockRecord ?? config.isMockMode;
  const isPending =
    phase === "awaiting_wallet" ||
    phase === "awaiting_signature" ||
    phase === "submitting" ||
    phase === "processing" ||
    phase === "submitted" ||
    phase === "waiting_confirmation";

  const submittedReached =
    phase === "submitted" ||
    phase === "waiting_confirmation" ||
    phase === "confirmed" ||
    phase === "confirmation_unavailable" ||
    Boolean(txResult?.txHash);
  const confirmedReached = phase === "confirmed";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border-2 p-4 text-xs shadow-sm ${
        phase === "confirmed"
          ? "border-teal-300 bg-teal-50 text-teal-950"
          : phase === "failed"
            ? "border-red-300 bg-red-50 text-red-950"
            : phase === "confirmation_unavailable"
              ? "border-amber-300 bg-amber-50 text-amber-950"
              : "border-blue-300 bg-blue-50 text-blue-950"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {isPending ? (
            <Loader2
              className="h-4 w-4 shrink-0 animate-spin text-blue-700"
              aria-hidden="true"
            />
          ) : phase === "confirmed" ? (
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-teal-700"
              aria-hidden="true"
            />
          ) : phase === "confirmation_unavailable" ? (
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
          ) : (
            <XCircle
              className="h-4 w-4 shrink-0 text-red-700"
              aria-hidden="true"
            />
          )}
          <span>
            {operationName}: {getPhaseHeading(phase, effectiveIsMock)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {txResult ? <TxStateBadge state={txResult.state} /> : null}
          {txResult?.isEmulator ? (
            <span className="inline-flex items-center rounded-md border border-indigo-300 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-900">
              Cardano Emulator
            </span>
          ) : null}
          {effectiveIsMock ? <SimulatedBadge /> : null}
        </div>
      </div>

      {/* Step indicator: Submitted -> Confirmed */}
      <ol
        aria-label="Transaction progress steps"
        className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold"
      >
        <li
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 ${
            submittedReached
              ? "border-teal-300 bg-white text-teal-900"
              : phase === "failed"
                ? "border-red-300 bg-white text-red-900"
                : "border-blue-300 bg-white text-blue-900"
          }`}
        >
          <span>1.</span>
          <span>Submitted</span>
        </li>
        <span aria-hidden="true" className="text-slate-400">
          →
        </span>
        <li
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 ${
            confirmedReached
              ? "border-teal-300 bg-white text-teal-900"
              : phase === "failed"
                ? "border-red-300 bg-white text-red-900"
                : phase === "submitted" || phase === "waiting_confirmation"
                  ? "border-blue-300 bg-white text-blue-900"
                  : "border-slate-200 bg-white/70 text-slate-500"
          }`}
        >
          <span>2.</span>
          <span>{phase === "failed" ? "Failed" : "Confirmed"}</span>
        </li>
      </ol>

      {phase === "submitted" || phase === "waiting_confirmation" ? (
        <p className="mt-2.5 flex items-center gap-1.5 text-blue-900">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Waiting for confirmation before updating final status. Duplicate
            actions remain disabled.
          </span>
        </p>
      ) : null}

      {phase === "confirmation_unavailable" ? (
        <div className="mt-2.5 space-y-2 text-amber-900">
          <p>
            Confirmation status could not be verified yet. Refresh current
            status before attempting another submission.
          </p>
          {onRefreshState ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefreshState}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh Status</span>
            </Button>
          ) : null}
        </div>
      ) : null}

      {phase === "confirmed" && successMessage ? (
        <p className="mt-2.5 font-medium text-teal-900">{successMessage}</p>
      ) : null}

      {txResult?.txHash ? (
        <div className="mt-2.5 space-y-1">
          <p className="font-mono text-[11px] break-all opacity-90">
            {effectiveIsMock
              ? `Simulated Tx Hash: ${txResult.txHash}`
              : `Tx Hash: ${txResult.txHash}`}
          </p>
          <TxExplorerLink
            txHash={txResult.txHash}
            isMockRecord={effectiveIsMock}
            isEmulator={Boolean(txResult.isEmulator)}
            isMockMode={config.isMockMode}
            network={config.cardanoNetwork}
            explorerBaseUrl={config.explorerBaseUrl}
          />
        </div>
      ) : null}

      {phase === "failed" && txResult?.error ? (
        <p className="mt-2.5 font-medium text-red-900">{txResult.error}</p>
      ) : null}

      {phase === "failed" && onRetry ? (
        <div className="mt-3">
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{retryLabel}</span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
