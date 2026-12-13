"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  ChevronDown,
  Coins,
  Lock,
  RotateCcw,
  Shield,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { DemoResetControl } from "@/components/ui/DemoResetControl";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  ClaimStatusBadge,
  SimulatedBadge,
  WarrantyStateBadge,
} from "@/components/ui/StatusBadge";
import { TxExplorerLink } from "@/components/ui/TxExplorerLink";
import {
  TxLifecyclePanel,
  type TxLifecyclePhase,
} from "@/components/ui/TxLifecyclePanel";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import { useWallet } from "@/features/wallet/WalletContext";
import {
  getChainAdapter,
  getEvidenceApiClient,
  getSimulatedDemoClockMs,
  getSimulatedEvidenceCounts,
  type WarrantyDetailsResult,
} from "@/lib/adapters";
import { getAppConfig } from "@/lib/config";
import { DEMO_ACTOR_PRESETS } from "@/lib/demo-presets";
import {
  formatClaimLabel,
  formatDisplayModel,
  formatDisplayTestAda,
  formatDisplayText,
  formatUtcDateTime,
  formatWarrantyLabel,
} from "@/lib/format";
import {
  evaluateRefundEligibility,
  isClaimOverdue,
} from "@/lib/warranty-rules";
import type { TxResult } from "@/types/shared.temp";

interface WarrantyDetailViewProps {
  warrantyId: string;
  details: WarrantyDetailsResult | null;
  deviceModel?: string | null;
  isMockMode: boolean;
  chainIntegrated: boolean;
  unavailableReason?: string | null;
}

const FRIENDLY_SELLERS = ["Seller: Shop A", "Seller: Shop B"] as const;
const FRIENDLY_BUYERS = ["Buyer: Buyer A", "Buyer: Buyer B"] as const;
const FRIENDLY_INSPECTORS = [
  "Inspector: Inspector A",
  "Inspector: Inspector B",
] as const;

function resolveFriendlyPartyLabel(
  hash: string,
  presets: readonly { label: string; pkh: string }[],
  friendlyNames: readonly string[],
  fallback: string
): string {
  const index = presets.findIndex((p) => p.pkh === hash);
  if (index >= 0 && friendlyNames[index]) {
    return friendlyNames[index];
  }
  return fallback;
}

export function WarrantyDetailView({
  warrantyId,
  details: initialDetails,
  deviceModel: initialDeviceModel = null,
  isMockMode,
  chainIntegrated,
  unavailableReason = null,
}: WarrantyDetailViewProps) {
  const config = getAppConfig();
  const { developerDetails } = useUiPreferences();
  const { session } = useWallet();
  const [details, setDetails] = useState<WarrantyDetailsResult | null>(
    initialDetails
  );
  const [deviceModel, setDeviceModel] = useState<string | null>(
    initialDeviceModel
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.UTC(2026, 11, 12));
  const [hasCustomData, setHasCustomData] = useState(false);
  const [isEmulatorMode, setIsEmulatorMode] = useState(
    Boolean(initialDetails?.warranty.isEmulator)
  );
  const [advancingSlots, setAdvancingSlots] = useState(false);

  const [refundSellerHash, setRefundSellerHash] = useState<string>(
    initialDetails?.warranty.sellerPkh ?? DEMO_ACTOR_PRESETS.sellers[0].pkh
  );
  const [simulateRefundFail, setSimulateRefundFail] = useState(false);
  const [confirmingRefund, setConfirmingRefund] = useState(false);
  const [refundTxPhase, setRefundTxPhase] = useState<TxLifecyclePhase>("idle");
  const [refundTxResult, setRefundTxResult] = useState<TxResult | null>(null);
  const refundLockRef = useRef(false);

  async function refreshWarranty() {
    if (!isMockMode && !chainIntegrated) return;
    const service = getChainAdapter();
    const latest = await service.getWarrantyState(warrantyId);
    setDetails(latest);
    if (latest?.warranty.deviceId) {
      try {
        const dev = await getEvidenceApiClient().getDevice(
          latest.warranty.deviceId
        );
        if (dev) setDeviceModel(dev.passport.model);
      } catch {
        // Ignore lookup error.
      }
    }
    if (isMockMode) {
      setNowMs(getSimulatedDemoClockMs());
      setHasCustomData(getSimulatedEvidenceCounts().hasStateMutations);
    } else {
      const statusRes = await fetch("/api/cardano/status", { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => null);
      if (statusRes && typeof statusRes === "object") {
        setIsEmulatorMode(Boolean(statusRes.isEmulator));
        setNowMs(
          typeof statusRes.emulatorNowMs === "number"
            ? statusRes.emulatorNowMs
            : Date.now()
        );
      } else {
        setNowMs(Date.now());
      }
    }
    if (latest?.warranty.sellerPkh) {
      setRefundSellerHash(latest.warranty.sellerPkh);
    }
  }

  useEffect(() => {
    if (!isMockMode && !chainIntegrated) return;
    let cancelled = false;
    async function syncOnMount() {
      try {
        const service = getChainAdapter();
        const latest = await service.getWarrantyState(warrantyId);
        if (!cancelled && latest) {
          setDetails(latest);
          if (latest.warranty.sellerPkh) {
            setRefundSellerHash(latest.warranty.sellerPkh);
          }
          if (latest.warranty.isEmulator) {
            setIsEmulatorMode(true);
          }
        }
        if (isMockMode) {
          if (!cancelled) {
            setNowMs(getSimulatedDemoClockMs());
            setHasCustomData(getSimulatedEvidenceCounts().hasStateMutations);
          }
        } else {
          const statusRes = await fetch("/api/cardano/status", {
            cache: "no-store",
          })
            .then((r) => r.json())
            .catch(() => null);
          if (!cancelled) {
            if (statusRes && typeof statusRes === "object") {
              setIsEmulatorMode(Boolean(statusRes.isEmulator));
              setNowMs(
                typeof statusRes.emulatorNowMs === "number"
                  ? statusRes.emulatorNowMs
                  : Date.now()
              );
            } else {
              setNowMs(Date.now());
            }
          }
        }
        if (!cancelled && latest?.warranty.deviceId && !initialDeviceModel) {
          try {
            const dev = await getEvidenceApiClient().getDevice(
              latest.warranty.deviceId
            );
            if (!cancelled && dev) setDeviceModel(dev.passport.model);
          } catch {
            // Keep fallback label.
          }
        }
      } catch {
        // Keep initial SSR details if sync fails.
      }
    }
    void syncOnMount();
    return () => {
      cancelled = true;
    };
  }, [warrantyId, isMockMode, chainIntegrated, initialDeviceModel]);

  async function handleAdvanceEmulatorSlots(slots = 200) {
    if (advancingSlots || !isEmulatorMode) return;
    setAdvancingSlots(true);
    try {
      const res = await fetch("/api/cardano/emulator/advance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slots }),
      });
      if (res.ok) {
        await refreshWarranty();
      }
    } finally {
      setAdvancingSlots(false);
    }
  }

  if (unavailableReason) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <ErrorState
          title="Cardano Warranty Service Unavailable"
          message={unavailableReason}
          action={
            <LinkButton href="/retailer" variant="outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Warranty Desk</span>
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
          title="Warranty Record Not Found"
          message={`No warranty matches "${warrantyId}". Check the warranty ID or pick a warranty from the Retailer Warranty Desk.`}
          action={
            <LinkButton href="/retailer" variant="outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Warranty Desk</span>
            </LinkButton>
          }
        />
      </div>
    );
  }

  const { warranty, claims } = details;
  const refundEligibility = evaluateRefundEligibility(warranty, claims, nowMs);

  const friendlyBuyer = resolveFriendlyPartyLabel(
    warranty.buyerPkh,
    DEMO_ACTOR_PRESETS.buyers,
    FRIENDLY_BUYERS,
    "Buyer"
  );
  const friendlySeller = resolveFriendlyPartyLabel(
    warranty.sellerPkh,
    DEMO_ACTOR_PRESETS.sellers,
    FRIENDLY_SELLERS,
    "Seller"
  );
  const friendlyInspector = resolveFriendlyPartyLabel(
    warranty.inspectorPkh,
    DEMO_ACTOR_PRESETS.inspectors,
    FRIENDLY_INSPECTORS,
    "Assigned Inspector"
  );

  const deviceList = deviceModel
    ? [{ deviceId: warranty.deviceId, model: deviceModel }]
    : [];
  const headerTitle = formatWarrantyLabel(
    warranty,
    deviceList,
    developerDetails
  );
  const displayModel = deviceModel
    ? formatDisplayModel(deviceModel, developerDetails)
    : "Linked Device";

  async function handleExecuteRefund() {
    if (
      !chainIntegrated ||
      refundLockRef.current ||
      refundTxPhase === "processing" ||
      refundTxPhase === "submitted"
    ) {
      return;
    }

    refundLockRef.current = true;
    setRefundTxPhase("processing");
    setRefundTxResult(null);

    try {
      const service = getChainAdapter();
      const actorPkh =
        !isMockMode && !isEmulatorMode && session.walletPkh
          ? session.walletPkh
          : refundSellerHash.trim();
      const result = await service.refundWarranty({
        warrantyId: warranty.warrantyId,
        actorPkh,
        walletAddress: session.walletAddressBech32 ?? undefined,
        walletSignTx: session.api?.signTx,
        simulateTxState: isMockMode
          ? simulateRefundFail
            ? "failed"
            : "confirmed"
          : undefined,
        onTxStateChange: (update) => {
          setRefundTxResult(update);
          if (update.state === "submitted") {
            setRefundTxPhase("submitted");
          }
        },
      });
      setRefundTxResult(result);
      if (result.state === "confirmed") {
        setRefundTxPhase("confirmed");
        setConfirmingRefund(false);
        await refreshWarranty();
      } else if (result.state === "submitted") {
        setRefundTxPhase("submitted");
      } else {
        setRefundTxPhase("failed");
      }
    } catch (err) {
      setRefundTxPhase("failed");
      setRefundTxResult({
        txHash: "",
        state: "failed",
        error:
          err instanceof Error
            ? err.message
            : "Seller refund failed.",
      });
    } finally {
      refundLockRef.current = false;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/retailer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Retailer Warranty Desk</span>
        </Link>
        {isMockMode && developerDetails ? (
          <div className="flex flex-wrap items-center gap-2">
            <DemoResetControl
              hasCustomData={hasCustomData}
              showClockToggle={true}
              onClockChanged={refreshWarranty}
              onResetComplete={refreshWarranty}
            />
          </div>
        ) : null}
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
        Documented compliance does not guarantee physical authenticity.
      </p>

      {warranty.state === "PAID" ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950"
        >
          <ShieldCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-blue-700"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">
              Payout completed —{" "}
              {formatDisplayTestAda(
                warranty.collateralLovelace,
                developerDetails
              )}
            </p>
            <p className="mt-0.5 text-xs">
              Paid to buyer after inspector approval. No further claims or
              seller refunds can occur.
            </p>
          </div>
        </div>
      ) : null}

      {warranty.state === "REFUNDED" ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-slate-300 bg-slate-100 p-4 text-sm text-slate-900"
        >
          <RotateCcw
            className="mt-0.5 h-5 w-5 shrink-0 text-slate-700"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">
              Seller refund completed —{" "}
              {formatDisplayTestAda(
                warranty.collateralLovelace,
                developerDetails
              )}
            </p>
            <p className="mt-0.5 text-xs text-slate-700">
              Collateral returned to seller after expiry. No further claims or
              refunds are permitted.
            </p>
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader
          title={headerTitle}
          subtitle={
            developerDetails
              ? `Linked Device Passport: ${warranty.deviceId}`
              : `${friendlySeller} • ${friendlyBuyer} • ${friendlyInspector}`
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <WarrantyStateBadge state={warranty.state} />
              {warranty.simulated ? <SimulatedBadge /> : null}
            </div>
          }
        />
        <CardBody className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Coins
                  className="h-3.5 w-3.5 text-[#0D9488]"
                  aria-hidden="true"
                />
                <span>Collateral</span>
              </div>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formatDisplayTestAda(
                  warranty.collateralLovelace,
                  developerDetails
                )}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Calendar
                  className="h-3.5 w-3.5 text-[#1D4ED8]"
                  aria-hidden="true"
                />
                <span>Warranty Expiry</span>
              </div>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {formatUtcDateTime(warranty.expiryMs)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Shield
                  className="h-3.5 w-3.5 text-slate-700"
                  aria-hidden="true"
                />
                <span>{displayModel}</span>
              </div>
              <div className="mt-1">
                <Link
                  href={`/passport/${warranty.deviceId}`}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                >
                  Inspect Device Passport →
                </Link>
              </div>
            </div>
          </div>

          {warranty.policySummary ? (
            <p className="text-sm text-slate-700">
              {formatDisplayText(warranty.policySummary, developerDetails)}
            </p>
          ) : null}

          {!developerDetails ? (
            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-3">
              <div>
                <span className="font-medium text-slate-500">Buyer</span>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {friendlyBuyer}
                </p>
              </div>
              <div>
                <span className="font-medium text-slate-500">Seller</span>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {friendlySeller}
                </p>
              </div>
              <div>
                <span className="font-medium text-slate-500">
                  Assigned Inspector
                </span>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {friendlyInspector}
                </p>
              </div>
              <div className="sm:col-span-3">
                <TxExplorerLink
                  txHash={warranty.txHash}
                  isMockRecord={Boolean(warranty.simulated)}
                  isEmulator={Boolean(warranty.isEmulator)}
                  isMockMode={config.isMockMode}
                  network={config.cardanoNetwork}
                  explorerBaseUrl={config.explorerBaseUrl}
                />
              </div>
            </div>
          ) : (
            <details className="group rounded-lg border border-slate-200 bg-slate-50 p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-700">
                <span>
                  {isMockMode
                    ? "Simulated Datum, Key Hashes & Transaction IDs"
                    : "Datum, Key Hashes & Transaction IDs"}
                </span>
                <ChevronDown
                  className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <dl className="mt-3 grid gap-2.5 border-t border-slate-200 pt-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="font-medium text-slate-500">Buyer Hash</dt>
                  <dd className="mt-0.5 font-mono break-all text-slate-900">
                    {warranty.buyerPkh}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Seller Hash</dt>
                  <dd className="mt-0.5 font-mono break-all text-slate-900">
                    {warranty.sellerPkh}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">
                    Assigned Inspector Hash
                  </dt>
                  <dd className="mt-0.5 font-mono break-all text-slate-900">
                    {warranty.inspectorPkh}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">UTxO Ref</dt>
                  <dd className="mt-0.5 font-mono break-all text-slate-900">
                    {warranty.utxoRef}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Policy Hash</dt>
                  <dd className="mt-0.5 font-mono break-all text-slate-900">
                    {warranty.policyHash}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">
                    Evidence Commitment
                  </dt>
                  <dd className="mt-0.5 font-mono break-all text-slate-900">
                    {warranty.evidenceCommitment}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="font-medium text-slate-500">
                    Transaction Hash
                  </dt>
                  <dd className="mt-0.5 space-y-1 font-mono break-all text-slate-900">
                    <p>{warranty.txHash}</p>
                    <TxExplorerLink
                      txHash={warranty.txHash}
                      isMockRecord={Boolean(warranty.simulated)}
                      isEmulator={Boolean(warranty.isEmulator)}
                      isMockMode={config.isMockMode}
                      network={config.cardanoNetwork}
                      explorerBaseUrl={config.explorerBaseUrl}
                    />
                  </dd>
                </div>
              </dl>
            </details>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Warranty Actions"
          subtitle="Open a warranty claim as the buyer, or reclaim collateral after expiry as the seller."
          action={
            isMockMode || warranty.simulated ? <SimulatedBadge /> : undefined
          }
        />
        <CardBody className="space-y-4">
          {warranty.state === "ACTIVE" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/60 p-4">
              <div className="text-xs text-slate-700">
                <p className="font-semibold text-slate-900">
                  Buyer: Open a Warranty Claim
                </p>
                <p className="mt-0.5">
                  If a covered fault occurs before{" "}
                  {formatUtcDateTime(warranty.expiryMs)}, opening a claim
                  freezes seller refund while the inspector reviews it.
                </p>
              </div>
              <LinkButton
                href={`/claims?warrantyId=${encodeURIComponent(warranty.warrantyId)}`}
                variant="primary"
                size="sm"
              >
                Open Claim for This Warranty
              </LinkButton>
            </div>
          ) : null}

          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Lock className="h-4 w-4 text-slate-700" aria-hidden="true" />
                <span>Seller Refund</span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  refundEligibility.eligible && chainIntegrated
                    ? "bg-teal-100 text-teal-900"
                    : "bg-amber-100 text-amber-900"
                }`}
              >
                {!chainIntegrated
                  ? "UNAVAILABLE"
                  : refundEligibility.eligible
                    ? "ELIGIBLE"
                    : "UNAVAILABLE"}
              </span>
            </div>

            <p className="text-xs text-slate-700">
              {formatDisplayText(refundEligibility.reason, developerDetails)}
            </p>

            {isEmulatorMode && !isMockMode && warranty.state === "ACTIVE" ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-indigo-200 bg-indigo-50 p-2.5 text-xs text-indigo-950">
                <span>
                  Emulator Ledger Time: {formatUtcDateTime(nowMs)}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={advancingSlots}
                  onClick={() => void handleAdvanceEmulatorSlots(200)}
                >
                  {advancingSlots ? "Advancing..." : "Advance Emulator Time (+200 slots)"}
                </Button>
              </div>
            ) : null}

            {isMockMode ? (
              <div className="grid gap-3 pt-1 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="refund-seller-role"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    {developerDetails ? "Seller Actor Hash" : "Seller Role"}
                  </label>
                  <select
                    id="refund-seller-role"
                    value={refundSellerHash}
                    onChange={(e) => setRefundSellerHash(e.target.value)}
                    className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-900 ${
                      developerDetails ? "font-mono text-xs" : "text-sm"
                    }`}
                  >
                    {DEMO_ACTOR_PRESETS.sellers.map((s, idx) => (
                      <option key={s.pkh} value={s.pkh}>
                        {developerDetails
                          ? `${s.label} (${s.pkh.slice(0, 12)}...)`
                          : FRIENDLY_SELLERS[idx] ?? s.label}
                      </option>
                    ))}
                  </select>
                </div>

                {developerDetails ? (
                  <div className="flex flex-col justify-end">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={simulateRefundFail}
                        onChange={(e) => setSimulateRefundFail(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      <span>Simulate refund transaction failure</span>
                    </label>
                  </div>
                ) : null}
              </div>
            ) : null}

            {confirmingRefund && chainIntegrated ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <span>
                  Confirm refunding 25 {isMockMode ? "simulated " : ""}test ADA
                  back to the seller?
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmingRefund(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={
                      refundTxPhase === "processing" ||
                      refundTxPhase === "submitted"
                    }
                    onClick={handleExecuteRefund}
                  >
                    Confirm Refund
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={
                    refundEligibility.eligible && chainIntegrated
                      ? "secondary"
                      : "outline"
                  }
                  size="sm"
                  disabled={
                    !chainIntegrated ||
                    !refundEligibility.eligible
                  }
                  onClick={() => setConfirmingRefund(true)}
                >
                  {chainIntegrated ? "Refund Expired Warranty" : "Refund Unavailable"}
                </Button>
              </div>
            )}

            <TxLifecyclePanel
              operationName="Seller warranty refund"
              phase={refundTxPhase}
              txResult={refundTxResult}
              isMockRecord={Boolean(warranty.simulated)}
              successMessage="25 test ADA refunded to seller; warranty is now refunded."
              onRetry={
                refundTxPhase === "failed"
                  ? () => handleExecuteRefund()
                  : undefined
              }
            />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={`Claims on This Warranty (${claims.length})`}
          subtitle={
            isMockMode
              ? "Private fault descriptions are hidden here. In mock mode, inspector-only visibility is simulated—browser-local storage is not a secure private database."
              : "Private fault descriptions are shared only with the assigned inspector."
          }
          action={
            isMockMode || warranty.simulated ? <SimulatedBadge /> : undefined
          }
        />
        <CardBody>
          {claims.length === 0 ? (
            <p className="text-sm text-slate-600">
              No claims opened on this warranty.
            </p>
          ) : (
            <div className="space-y-3">
              {claims.map((c) => {
                const overdue = isClaimOverdue(c, nowMs);
                return (
                  <div
                    key={c.claimId}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold text-slate-900 ${
                          developerDetails ? "font-mono" : ""
                        }`}
                      >
                        {formatClaimLabel(
                          c,
                          [warranty],
                          deviceList,
                          developerDetails
                        )}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <ClaimStatusBadge status={c.status} />
                        {overdue ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                            <AlertTriangle
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            <span>Overdue</span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600">
                      <span>Opened: {formatUtcDateTime(c.openedAt)}</span>
                      <span>
                        Resolution Deadline:{" "}
                        {formatUtcDateTime(c.resolutionDeadlineMs)}
                      </span>
                      {developerDetails ? (
                        <span>Evidence ID: {c.evidenceId}</span>
                      ) : null}
                    </div>
                    {c.decisionNote ? (
                      <p className="mt-2 text-xs font-medium text-slate-800">
                        {c.decisionNote}
                      </p>
                    ) : null}
                    {developerDetails && c.decisionTxHash ? (
                      <p className="mt-1 font-mono text-[11px] break-all text-slate-500">
                        Decision Tx: {c.decisionTxHash}
                      </p>
                    ) : null}
                    {c.status === "OPEN" ? (
                      <div className="mt-3">
                        <Link
                          href="/claims"
                          className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                        >
                          Decide Claim in Claims Center →
                        </Link>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
