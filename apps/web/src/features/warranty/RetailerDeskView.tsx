"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Lock,
  Search,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { DemoResetControl } from "@/components/ui/DemoResetControl";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  ComplianceStatusBadge,
  IdentityStatusBadge,
  SimulatedBadge,
  WarrantyStateBadge,
} from "@/components/ui/StatusBadge";
import {
  TxLifecyclePanel,
  type TxLifecyclePhase,
} from "@/components/ui/TxLifecyclePanel";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import { useWallet } from "@/features/wallet/WalletContext";
import {
  type WarrantyFundingErrors,
  validateWarrantyFundingForm,
} from "@/features/warranty/validation";
import {
  type DeviceDetailsResult,
  getChainAdapter,
  getEvidenceApiClient,
  getSimulatedDemoClockMs,
  getSimulatedEvidenceCounts,
} from "@/lib/adapters";
import {
  DEMO_ACTOR_PRESETS,
  DEMO_POLICY_DEFAULTS,
} from "@/lib/demo-presets";
import {
  formatDisplayModel,
  formatDisplayTestAda,
  formatDisplayText,
  formatUtcDate,
  formatWarrantyLabel,
  formatWarrantyStateLabel,
} from "@/lib/format";
import type { DevicePassport, TxResult, Warranty } from "@/types/shared.temp";

interface RetailerDeskViewProps {
  initialDevices: DevicePassport[];
  initialWarranties: Warranty[];
  isMockMode: boolean;
  chainIntegrated: boolean;
  evidenceUnavailableMsg?: string | null;
  chainUnavailableMsg?: string | null;
}

const FRIENDLY_SELLERS = ["Seller: Shop A", "Seller: Shop B"] as const;
const FRIENDLY_BUYERS = ["Buyer: Buyer A", "Buyer: Buyer B"] as const;
const FRIENDLY_INSPECTORS = [
  "Inspector: Inspector A",
  "Inspector: Inspector B",
] as const;

function formatExpirySummaryDate(dateInput: string): string {
  const parts = dateInput.split("-");
  if (parts.length === 3) {
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    if (
      Number.isInteger(year) &&
      Number.isInteger(month) &&
      Number.isInteger(day)
    ) {
      const ms = Date.UTC(year, month - 1, day);
      return formatUtcDate(ms);
    }
  }
  return dateInput || "31 Mar 2027";
}

export function RetailerDeskView({
  initialDevices,
  initialWarranties,
  isMockMode,
  chainIntegrated,
  evidenceUnavailableMsg = null,
  chainUnavailableMsg = null,
}: RetailerDeskViewProps) {
  const searchParams = useSearchParams();
  const { developerDetails } = useUiPreferences();
  const { session } = useWallet();

  const queryDeviceId = isMockMode
    ? searchParams.get("device")?.trim() ?? ""
    : "";

  const [devices, setDevices] = useState<DevicePassport[]>(initialDevices);
  const [warranties, setWarranties] = useState<Warranty[]>(initialWarranties);
  const [hasCustomData, setHasCustomData] = useState(false);

  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(() => {
    if (
      queryDeviceId &&
      initialDevices.some((d) => d.deviceId === queryDeviceId)
    ) {
      return queryDeviceId;
    }
    const eligible = initialDevices.find(
      (d) =>
        d.identityStatus !== "conflict" &&
        d.complianceStatus === "documented" &&
        !initialWarranties.some((w) => w.deviceId === d.deviceId)
    );
    return eligible?.deviceId ?? initialDevices[0]?.deviceId ?? "";
  });

  const [selectedDetails, setSelectedDetails] =
    useState<DeviceDetailsResult | null>(null);
  const [uuidLookup, setUuidLookup] = useState("");
  const [uuidLookupError, setUuidLookupError] = useState<string | null>(null);

  const [signingSellerHash, setSigningSellerHash] = useState<string>(
    DEMO_ACTOR_PRESETS.sellers[0].pkh
  );
  const [buyerHash, setBuyerHash] = useState<string>(
    DEMO_ACTOR_PRESETS.buyers[0].pkh
  );
  const [sellerHash, setSellerHash] = useState<string>(
    DEMO_ACTOR_PRESETS.sellers[0].pkh
  );
  const [inspectorHash, setInspectorHash] = useState<string>(
    DEMO_ACTOR_PRESETS.inspectors[0].pkh
  );
  const [evidenceCommitment, setEvidenceCommitment] = useState<string>("");
  const [policyHash] = useState<string>(DEMO_POLICY_DEFAULTS.POLICY_HASH);
  const [expiryDateInput, setExpiryDateInput] = useState<string>(
    DEMO_POLICY_DEFAULTS.DEFAULT_EXPIRY_DATE_INPUT
  );
  const [policySummary, setPolicySummary] = useState<string>(
    DEMO_POLICY_DEFAULTS.POLICY_SUMMARY
  );
  const [simulateFailure, setSimulateFailure] = useState(false);

  const [errors, setErrors] = useState<WarrantyFundingErrors>({});
  const [isReviewing, setIsReviewing] = useState(false);
  const [txPhase, setTxPhase] = useState<TxLifecyclePhase>("idle");
  const [txResult, setTxResult] = useState<TxResult | null>(null);
  const [fundedWarranty, setFundedWarranty] = useState<Warranty | null>(null);
  const submittingRef = useRef(false);

  async function syncAllState(preferDeviceId?: string) {
    if (!isMockMode) return;
    const evidenceService = getEvidenceApiClient();
    const chainService = getChainAdapter();
    const [nextDevices, nextWarranties] = await Promise.all([
      evidenceService.listDevices(),
      chainService.listWarranties(),
    ]);
    setDevices(nextDevices);
    setWarranties(nextWarranties);
    setHasCustomData(getSimulatedEvidenceCounts().hasStateMutations);

    const targetId = preferDeviceId ?? selectedDeviceId;
    if (targetId) {
      const det = await evidenceService.getDevice(targetId);
      setSelectedDetails(det);
      const firstCommit = det?.evidences[0]?.commitment ?? "";
      if (firstCommit) {
        setEvidenceCommitment(firstCommit);
      }
    }
  }

  useEffect(() => {
    if (!isMockMode) return;
    let cancelled = false;
    async function loadInitial() {
      try {
        const evidenceService = getEvidenceApiClient();
        const chainService = getChainAdapter();
        const [nextDevices, nextWarranties] = await Promise.all([
          evidenceService.listDevices(),
          chainService.listWarranties(),
        ]);
        if (cancelled) return;
        setDevices(nextDevices);
        setWarranties(nextWarranties);
        setHasCustomData(getSimulatedEvidenceCounts().hasStateMutations);

        const targetId =
          queryDeviceId && nextDevices.some((d) => d.deviceId === queryDeviceId)
            ? queryDeviceId
            : selectedDeviceId;

        if (targetId) {
          if (targetId !== selectedDeviceId) {
            setSelectedDeviceId(targetId);
          }
          const det = await evidenceService.getDevice(targetId);
          if (!cancelled) {
            setSelectedDetails(det);
            setEvidenceCommitment(det?.evidences[0]?.commitment ?? "");
          }
        }
      } catch {
        // Keep initial SSR props on transient sync failure.
      }
    }
    loadInitial();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMockMode, queryDeviceId]);

  async function handleSelectDevice(nextId: string) {
    setSelectedDeviceId(nextId);
    setUuidLookupError(null);
    setIsReviewing(false);
    setTxPhase("idle");
    setTxResult(null);
    setFundedWarranty(null);

    try {
      const evidenceService = getEvidenceApiClient();
      const det = await evidenceService.getDevice(nextId);
      setSelectedDetails(det);
      setEvidenceCommitment(det?.evidences[0]?.commitment ?? "");
    } catch (err) {
      setUuidLookupError(
        err instanceof Error
          ? err.message
          : "Evidence service unavailable for device lookup."
      );
    }
  }

  async function handleUuidLookup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = uuidLookup.trim();
    if (!trimmed) {
      setUuidLookupError("Enter an opaque device passport UUID.");
      return;
    }
    try {
      const evidenceService = getEvidenceApiClient();
      const det = await evidenceService.getDevice(trimmed);
      if (!det) {
        setUuidLookupError(`No device matches UUID "${trimmed}".`);
        return;
      }
      setUuidLookupError(null);
      setDevices((prev) =>
        prev.some((d) => d.deviceId === det.passport.deviceId)
          ? prev
          : [...prev, det.passport]
      );
      setSelectedDeviceId(det.passport.deviceId);
      setSelectedDetails(det);
      setEvidenceCommitment(det.evidences[0]?.commitment ?? "");
    } catch (err) {
      setUuidLookupError(
        err instanceof Error
          ? err.message
          : "Evidence service unavailable. Check backend configuration."
      );
    }
  }

  const selectedDevice =
    devices.find((d) => d.deviceId === selectedDeviceId) ?? null;
  const deviceWarranties = warranties.filter(
    (w) => w.deviceId === selectedDeviceId
  );
  // MVP: ONE WARRANTY PER DEVICE across ALL states (ACTIVE, CLAIM_OPEN, PAID, REFUNDED)
  const existingDeviceWarranty = deviceWarranties[0] ?? null;

  const eligibilityBlockReason: string | null = !selectedDevice
    ? "Select a device passport first."
    : existingDeviceWarranty
      ? developerDetails
        ? `Funding unavailable: this device already has warranty ${existingDeviceWarranty.warrantyId} (${existingDeviceWarranty.state}). Only one warranty per device is allowed.`
        : `Funding unavailable: this device already has a warranty (${formatWarrantyStateLabel(existingDeviceWarranty.state)}). Only one warranty per device is allowed.`
      : selectedDevice.identityStatus === "conflict"
        ? "Funding unavailable: device has a conflicting identity warning."
        : selectedDevice.complianceStatus !== "documented"
          ? "Funding unavailable: compliance documentation must be Documented before funding collateral."
          : null;

  const realModeBlockReason: string | null = isMockMode
    ? null
    : !chainIntegrated
      ? "Blockchain settlement is not connected yet."
      : session.status !== "connected"
        ? "Connect a compatible Cardano testnet wallet before funding a warranty."
        : session.isMainnetBlocked
          ? "Mainnet is not supported for this competition demo. Switch your wallet to the configured testnet."
          : null;

  function handleOpenReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isMockMode || !chainIntegrated || eligibilityBlockReason) {
      return;
    }

    setTxPhase("idle");
    setTxResult(null);
    setFundedWarranty(null);

    const nowMs = getSimulatedDemoClockMs();
    const check = validateWarrantyFundingForm(
      {
        deviceId: selectedDeviceId,
        actorPkh: signingSellerHash,
        buyerPkh: buyerHash,
        sellerPkh: sellerHash,
        inspectorPkh: inspectorHash,
        policyHash,
        evidenceCommitment,
        collateralLovelace: DEMO_POLICY_DEFAULTS.COLLATERAL_LOVELACE,
        expiryDateInput,
        policySummary,
      },
      nowMs
    );
    setErrors(check.errors);
    if (!check.valid) {
      setIsReviewing(false);
      return;
    }
    setIsReviewing(true);
  }

  async function handleConfirmFunding() {
    if (
      !isMockMode ||
      !chainIntegrated ||
      eligibilityBlockReason ||
      submittingRef.current ||
      txPhase === "processing" ||
      txPhase === "submitted"
    ) {
      return;
    }

    const nowMs = getSimulatedDemoClockMs();
    const check = validateWarrantyFundingForm(
      {
        deviceId: selectedDeviceId,
        actorPkh: signingSellerHash,
        buyerPkh: buyerHash,
        sellerPkh: sellerHash,
        inspectorPkh: inspectorHash,
        policyHash,
        evidenceCommitment,
        collateralLovelace: DEMO_POLICY_DEFAULTS.COLLATERAL_LOVELACE,
        expiryDateInput,
        policySummary,
      },
      nowMs
    );
    setErrors(check.errors);
    if (!check.valid) {
      setIsReviewing(false);
      return;
    }

    submittingRef.current = true;
    setTxPhase("processing");
    setTxResult(null);
    setFundedWarranty(null);

    try {
      const chainService = getChainAdapter();
      const result = await chainService.fundWarranty({
        deviceId: selectedDeviceId,
        actorPkh: signingSellerHash.trim(),
        buyerPkh: buyerHash.trim(),
        sellerPkh: sellerHash.trim(),
        inspectorPkh: inspectorHash.trim(),
        policyHash: policyHash.trim(),
        evidenceCommitment: evidenceCommitment.trim(),
        collateralLovelace: DEMO_POLICY_DEFAULTS.COLLATERAL_LOVELACE,
        expiryMs: check.expiryMs,
        policySummary: policySummary.trim(),
        simulateTxState: simulateFailure ? "failed" : "confirmed",
        onTxStateChange: (update) => {
          setTxResult(update);
          if (update.state === "submitted") {
            setTxPhase("submitted");
          }
        },
      });

      setTxResult(result);
      if (result.state === "confirmed") {
        setTxPhase("confirmed");
        setIsReviewing(false);
        const latestWarranties = await chainService.listWarranties();
        setWarranties(latestWarranties);
        setHasCustomData(getSimulatedEvidenceCounts().hasStateMutations);
        const match =
          latestWarranties.find((w) => w.txHash === result.txHash) ?? null;
        setFundedWarranty(match);
        await syncAllState(selectedDeviceId);
      } else {
        setTxPhase("failed");
      }
    } catch (err) {
      setTxPhase("failed");
      setTxResult({
        txHash: "",
        state: "failed",
        error:
          err instanceof Error
            ? err.message
            : "Warranty funding failed. Entered form values were preserved.",
      });
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Retailer: Warranty Desk
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review a device passport and lock 25 test ADA warranty collateral on
            behalf of a buyer.
          </p>
        </div>
        {isMockMode && developerDetails ? (
          <div className="flex flex-wrap items-center gap-2">
            <DemoResetControl
              hasCustomData={hasCustomData}
              onResetComplete={() => syncAllState()}
            />
          </div>
        ) : null}
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
        Documented compliance does not guarantee physical authenticity.
      </p>

      {realModeBlockReason ? (
        <ErrorState
          title="Live Warranty Funding Unavailable"
          message={realModeBlockReason}
        />
      ) : null}

      {!isMockMode && evidenceUnavailableMsg ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
          <span className="font-semibold">Evidence Directory Note:</span>{" "}
          {evidenceUnavailableMsg} Use the passport UUID lookup below when the
          evidence service is reachable.
        </div>
      ) : null}

      <Card>
        <CardHeader
          title="1. Select Device &amp; Review Evidence"
          subtitle="Pick a device passport or look up one by UUID."
          action={isMockMode ? <SimulatedBadge /> : undefined}
        />
        <CardBody className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {devices.length > 0 ? (
              <div>
                <label
                  htmlFor="retailer-device-select"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Devices ({devices.length})
                </label>
                <select
                  id="retailer-device-select"
                  value={selectedDeviceId}
                  onChange={(e) => handleSelectDevice(e.target.value)}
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
              onSubmit={handleUuidLookup}
              noValidate
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <label
                  htmlFor="retailer-uuid-lookup"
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
                    id="retailer-uuid-lookup"
                    type="text"
                    value={uuidLookup}
                    onChange={(e) => {
                      setUuidLookup(e.target.value);
                      if (uuidLookupError) setUuidLookupError(null);
                    }}
                    placeholder="Paste opaque passport UUID"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 font-mono text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  />
                </div>
              </div>
              <Button type="submit" variant="outline" size="md">
                Find Device
              </Button>
            </form>
          </div>

          {uuidLookupError ? (
            <p role="alert" className="text-xs font-medium text-red-700">
              {uuidLookupError}
            </p>
          ) : null}

          {selectedDevice ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {formatDisplayModel(selectedDevice.model, developerDetails)}
                  </h3>
                  {developerDetails ? (
                    <p className="font-mono text-xs break-all text-slate-600">
                      UUID: {selectedDevice.deviceId}
                    </p>
                  ) : null}
                </div>
                <Link
                  href={`/passport/${selectedDevice.deviceId}`}
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                >
                  <span>Open Buyer Passport</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="flex flex-wrap gap-2">
                <IdentityStatusBadge status={selectedDevice.identityStatus} />
                <ComplianceStatusBadge
                  status={selectedDevice.complianceStatus}
                />
              </div>

              <p className="text-xs font-medium text-slate-700">
                {eligibilityBlockReason
                  ? eligibilityBlockReason
                  : "Eligible: documented compliance and no existing warranty."}
              </p>

              <p className="text-[11px] text-slate-500">
                Documented compliance does not guarantee physical authenticity.
              </p>

              {selectedDevice.identityStatus === "conflict" ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900"
                >
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                    aria-hidden="true"
                  />
                  <span>
                    Warning: Conflicting identity evidence flagged for this
                    device.
                  </span>
                </div>
              ) : null}

              {selectedDevice.complianceStatus === "not_verified" ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <span>
                    Import &amp; compliance record is NOT VERIFIED. Missing
                    records do not prove the device is illegal or counterfeit.
                  </span>
                </div>
              ) : null}

              <div className="grid gap-3 pt-1 sm:grid-cols-2">
                <div className="rounded border border-slate-200 bg-white p-3 text-xs">
                  <p className="font-semibold text-slate-800">
                    Inspection Reports ({selectedDetails?.evidences.length ?? 0})
                  </p>
                  {selectedDetails && selectedDetails.evidences.length > 0 ? (
                    <ul className="mt-1.5 space-y-1 text-slate-600">
                      {selectedDetails.evidences.map((ev) => (
                        <li key={ev.evidenceId} className="text-xs">
                          {formatDisplayText(
                            ev.issuerLabel ?? ev.issuerId,
                            developerDetails
                          )}{" "}
                          • {ev.findings.length} findings
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-slate-500">
                      No inspection report attached yet.
                    </p>
                  )}
                </div>

                <div className="rounded border border-slate-200 bg-white p-3 text-xs">
                  <p className="font-semibold text-slate-800">
                    Existing Warranty ({deviceWarranties.length})
                  </p>
                  {deviceWarranties.length === 0 ? (
                    <p className="mt-1 text-teal-800">
                      {eligibilityBlockReason
                        ? "No warranty funded yet."
                        : "Eligible: documented compliance and no existing warranty."}
                    </p>
                  ) : (
                    <ul className="mt-1.5 space-y-1">
                      {deviceWarranties.map((w) => (
                        <li
                          key={w.warrantyId}
                          className="flex items-center justify-between gap-2"
                        >
                          <Link
                            href={`/warranty/${w.warrantyId}`}
                            className={`text-xs font-semibold text-[#1D4ED8] hover:underline ${
                              developerDetails ? "font-mono text-[11px]" : ""
                            }`}
                          >
                            {formatWarrantyLabel(w, devices, developerDetails)}
                          </Link>
                          <WarrantyStateBadge state={w.state} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="2. Warranty Summary &amp; Funding"
          subtitle="One warranty per device. Fixed 25 test ADA collateral held in escrow until payout or expiry refund."
          action={isMockMode ? <SimulatedBadge /> : undefined}
        />
        <CardBody className="space-y-5">
          {!realModeBlockReason && eligibilityBlockReason ? (
            <ErrorState
              title="Warranty Funding Unavailable"
              message={eligibilityBlockReason}
              action={
                existingDeviceWarranty ? (
                  <LinkButton
                    href={`/warranty/${existingDeviceWarranty.warrantyId}`}
                    variant="outline"
                    size="sm"
                  >
                    Open Existing Warranty
                  </LinkButton>
                ) : undefined
              }
            />
          ) : null}

          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
            <p className="text-base font-bold text-[#0B192C]">
              Lock 25 test ADA for this device until{" "}
              {formatExpirySummaryDate(expiryDateInput)}
            </p>
            <p className="mt-1 text-xs text-slate-700">
              {policySummary.trim() || DEMO_POLICY_DEFAULTS.POLICY_SUMMARY}
            </p>
          </div>

          <form onSubmit={handleOpenReview} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {isMockMode ? (
                <>
                  <div>
                    <label
                      htmlFor="fund-actor-role"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      {developerDetails
                        ? "Signing Seller Actor (Mock Hash)"
                        : "Seller Role"}
                    </label>
                    <select
                      id="fund-actor-role"
                      value={signingSellerHash}
                      onChange={(e) => {
                        setSigningSellerHash(e.target.value);
                        if (!developerDetails) {
                          setSellerHash(e.target.value);
                        }
                        setIsReviewing(false);
                      }}
                      className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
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
                    {errors.actorPkh ? (
                      <p role="alert" className="mt-1 text-xs text-red-700">
                        {errors.actorPkh}
                      </p>
                    ) : null}
                  </div>

                  {developerDetails ? (
                    <div>
                      <label
                        htmlFor="fund-seller-hash"
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Warranty Seller PKH (56-char hex)
                      </label>
                      <input
                        id="fund-seller-hash"
                        type="text"
                        value={sellerHash}
                        onChange={(e) => {
                          setSellerHash(e.target.value);
                          setIsReviewing(false);
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                      />
                      {errors.sellerPkh ? (
                        <p role="alert" className="mt-1 text-xs text-red-700">
                          {errors.sellerPkh}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="fund-buyer-role"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      {developerDetails
                        ? "Buyer PKH (56-char hex)"
                        : "Buyer Role"}
                    </label>
                    <select
                      id="fund-buyer-role"
                      value={buyerHash}
                      onChange={(e) => {
                        setBuyerHash(e.target.value);
                        setIsReviewing(false);
                      }}
                      className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                        developerDetails ? "font-mono text-xs" : "text-sm"
                      }`}
                    >
                      {DEMO_ACTOR_PRESETS.buyers.map((b, idx) => (
                        <option key={b.pkh} value={b.pkh}>
                          {developerDetails
                            ? `${b.label} (${b.pkh.slice(0, 12)}...)`
                            : FRIENDLY_BUYERS[idx] ?? b.label}
                        </option>
                      ))}
                    </select>
                    {errors.buyerPkh ? (
                      <p role="alert" className="mt-1 text-xs text-red-700">
                        {errors.buyerPkh}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="fund-inspector-role"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      {developerDetails
                        ? "Named Inspector PKH (56-char hex)"
                        : "Assigned Inspector"}
                    </label>
                    <select
                      id="fund-inspector-role"
                      value={inspectorHash}
                      onChange={(e) => {
                        setInspectorHash(e.target.value);
                        setIsReviewing(false);
                      }}
                      className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                        developerDetails ? "font-mono text-xs" : "text-sm"
                      }`}
                    >
                      {DEMO_ACTOR_PRESETS.inspectors.map((ins, idx) => (
                        <option key={ins.pkh} value={ins.pkh}>
                          {developerDetails
                            ? `${ins.label} (${ins.pkh.slice(0, 12)}...)`
                            : FRIENDLY_INSPECTORS[idx] ?? ins.label}
                        </option>
                      ))}
                    </select>
                    {errors.inspectorPkh ? (
                      <p role="alert" className="mt-1 text-xs text-red-700">
                        {errors.inspectorPkh}
                      </p>
                    ) : null}
                  </div>
                </>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 sm:col-span-2">
                  In real mode, seller identity must come from your connected
                  Cardano wallet.
                </div>
              )}

              <div>
                <label
                  htmlFor="fund-expiry"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Warranty Expiry Date (UTC)
                </label>
                <input
                  id="fund-expiry"
                  type="date"
                  value={expiryDateInput}
                  onChange={(e) => {
                    setExpiryDateInput(e.target.value);
                    setIsReviewing(false);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                />
                {errors.expiryDateInput ? (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {errors.expiryDateInput}
                  </p>
                ) : null}
              </div>

              {developerDetails ? (
                <>
                  <div>
                    <label
                      htmlFor="fund-collateral"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Collateral (Lovelace String)
                    </label>
                    <input
                      id="fund-collateral"
                      type="text"
                      readOnly
                      value={`${DEMO_POLICY_DEFAULTS.COLLATERAL_LOVELACE} (25 ${isMockMode ? "simulated " : ""}test ADA)`}
                      className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-xs text-slate-800"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="fund-evidence-commitment"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Bound Inspection Evidence Commitment (64-char hex)
                    </label>
                    <input
                      id="fund-evidence-commitment"
                      type="text"
                      value={evidenceCommitment}
                      onChange={(e) => {
                        setEvidenceCommitment(e.target.value);
                        setIsReviewing(false);
                      }}
                      placeholder="Select a device with inspection evidence or paste 64-char hex commitment"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                    />
                    {errors.evidenceCommitment ? (
                      <p role="alert" className="mt-1 text-xs text-red-700">
                        {errors.evidenceCommitment}
                      </p>
                    ) : null}
                  </div>
                </>
              ) : errors.evidenceCommitment ? (
                <div className="sm:col-span-2">
                  <p role="alert" className="text-xs text-red-700">
                    {errors.evidenceCommitment}
                  </p>
                </div>
              ) : null}

              <div className="sm:col-span-2">
                <label
                  htmlFor="fund-policy-summary"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Warranty Policy Summary
                </label>
                <textarea
                  id="fund-policy-summary"
                  rows={2}
                  value={policySummary}
                  onChange={(e) => {
                    setPolicySummary(e.target.value);
                    setIsReviewing(false);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                />
                {errors.policySummary ? (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {errors.policySummary}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
              {isMockMode && developerDetails ? (
                <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={simulateFailure}
                    onChange={(e) => setSimulateFailure(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Simulate funding transaction failure</span>
                </label>
              ) : (
                <span className="text-[11px] text-slate-500">
                  {isMockMode
                    ? "Simulated escrow lock: 25 test ADA."
                    : "Connect wallet and Cardano service to fund."}
                </span>
              )}

              <Button
                type="submit"
                variant="primary"
                disabled={
                  !isMockMode ||
                  !chainIntegrated ||
                  Boolean(eligibilityBlockReason) ||
                  txPhase === "processing" ||
                  txPhase === "submitted"
                }
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Fund warranty</span>
              </Button>
            </div>
          </form>

          {isReviewing && isMockMode ? (
            <div
              role="region"
              aria-label="Confirm warranty funding"
              className="space-y-3 rounded-xl border-2 border-[#1D4ED8] bg-blue-50/40 p-5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0B192C]">
                  Confirm Collateral Lock
                </h3>
                <SimulatedBadge />
              </div>
              <p className="text-slate-700">
                Device:{" "}
                <strong>
                  {selectedDevice
                    ? formatDisplayModel(selectedDevice.model, developerDetails)
                    : ""}
                </strong>
              </p>
              <p className="text-slate-700">
                Lock{" "}
                <strong>25 simulated test ADA</strong> until{" "}
                <strong>{formatExpirySummaryDate(expiryDateInput)}</strong>
              </p>
              <p className="text-slate-700">Policy: {policySummary.trim()}</p>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={txPhase === "processing" || txPhase === "submitted"}
                  onClick={() => setIsReviewing(false)}
                >
                  Back to Edit
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={txPhase === "processing" || txPhase === "submitted"}
                  onClick={handleConfirmFunding}
                >
                  Confirm &amp; Lock 25 Test ADA
                </Button>
              </div>
            </div>
          ) : null}

          <TxLifecyclePanel
            operationName="Warranty collateral lock"
            phase={txPhase}
            txResult={txResult}
            isMockRecord={isMockMode}
            successMessage={
              fundedWarranty
                ? developerDetails
                  ? `Warranty ${fundedWarranty.warrantyId} is active with 25 test ADA locked.`
                  : "Warranty is active with 25 test ADA locked."
                : "Warranty funded and active."
            }
            onRetry={
              txPhase === "failed" ? () => handleConfirmFunding() : undefined
            }
            retryLabel="Retry Warranty Funding"
          />

          {fundedWarranty ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50 p-4 text-xs text-teal-950"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-teal-700"
                  aria-hidden="true"
                />
                <span>
                  {developerDetails ? (
                    <>
                      Warranty ID:{" "}
                      <code className="font-mono font-semibold">
                        {fundedWarranty.warrantyId}
                      </code>
                    </>
                  ) : (
                    <span>
                      {formatWarrantyLabel(
                        fundedWarranty,
                        devices,
                        false
                      )}{" "}
                      is ready.
                    </span>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <LinkButton
                  href={`/warranty/${fundedWarranty.warrantyId}`}
                  variant="primary"
                  size="sm"
                >
                  View Warranty Details
                </LinkButton>
                <LinkButton
                  href={`/passport/${fundedWarranty.deviceId}`}
                  variant="outline"
                  size="sm"
                >
                  View Buyer Passport
                </LinkButton>
              </div>
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={
            isMockMode
              ? `Active & Historical Warranties (${warranties.length})`
              : "Warranty Records"
          }
          subtitle={
            isMockMode
              ? "Click a warranty to inspect terms, open a claim, or check refund eligibility."
              : "Loaded from Cardano warranty service."
          }
        />
        <CardBody className="space-y-3">
          {chainUnavailableMsg ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
              <p className="font-semibold">
                Blockchain settlement is not connected yet.
              </p>
              <p className="mt-1">{chainUnavailableMsg}</p>
            </div>
          ) : (
            warranties.map((w) => (
              <div
                key={w.warrantyId}
                className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-sm font-semibold text-slate-900 ${
                        developerDetails ? "font-mono text-xs" : ""
                      }`}
                    >
                      {formatWarrantyLabel(w, devices, developerDetails)}
                    </span>
                    <WarrantyStateBadge state={w.state} />
                    {w.simulated ? <SimulatedBadge /> : null}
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

                <Link
                  href={`/warranty/${w.warrantyId}`}
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                >
                  <span>Open Warranty</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            ))
          )}
        </CardBody>
      </Card>
    </div>
  );
}
