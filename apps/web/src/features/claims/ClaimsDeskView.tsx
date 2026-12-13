"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileWarning,
  Gavel,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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
import {
  TxLifecyclePanel,
  type TxLifecyclePhase,
} from "@/components/ui/TxLifecyclePanel";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import { useWallet } from "@/features/wallet/WalletContext";
import {
  type ClaimCreationErrors,
  validateClaimCreationForm,
  validateClaimDecisionInput,
} from "@/features/warranty/validation";
import {
  getChainAdapter,
  getEvidenceApiClient,
  getSimulatedDemoClockMs,
  getSimulatedEvidenceCounts,
  type PrivateClaimEvidence,
} from "@/lib/adapters";
import {
  DEMO_ACTOR_PRESETS,
  DEMO_POLICY_DEFAULTS,
} from "@/lib/demo-presets";
import {
  formatClaimLabel,
  formatDisplayModel,
  formatDisplayTestAda,
  formatDisplayText,
  formatUtcDateTime,
  formatWarrantyLabel,
  formatWarrantyStateLabel,
} from "@/lib/format";
import { isClaimOverdue } from "@/lib/warranty-rules";
import type {
  Claim,
  DevicePassport,
  InspectionEvidence,
  TxResult,
  Warranty,
} from "@/types/shared.temp";

interface ClaimsDeskViewProps {
  initialClaims: Claim[];
  initialWarranties: Warranty[];
  initialDevices: DevicePassport[];
  initialWarrantyId?: string;
  isMockMode: boolean;
  chainIntegrated: boolean;
  chainUnavailableMsg?: string | null;
}

type ClaimsTabId = "buyer" | "inspector";

const FRIENDLY_BUYERS = ["Buyer: Buyer A", "Buyer: Buyer B"] as const;
const FRIENDLY_INSPECTORS = [
  "Inspector: Inspector A",
  "Inspector: Inspector B",
] as const;

export function ClaimsDeskView({
  initialClaims,
  initialWarranties,
  initialDevices,
  initialWarrantyId,
  isMockMode,
  chainIntegrated,
  chainUnavailableMsg = null,
}: ClaimsDeskViewProps) {
  const searchParams = useSearchParams();
  const { developerDetails } = useUiPreferences();
  const { session } = useWallet();

  const queryWarrantyId = isMockMode
    ? searchParams.get("warranty")?.trim() ||
      searchParams.get("warrantyId")?.trim() ||
      ""
    : "";

  const [activeTab, setActiveTab] = useState<ClaimsTabId>("buyer");
  const buyerTabRef = useRef<HTMLButtonElement>(null);
  const inspectorTabRef = useRef<HTMLButtonElement>(null);

  const [claims, setClaims] = useState<Claim[]>(initialClaims);
  const [warranties, setWarranties] = useState<Warranty[]>(initialWarranties);
  const [devices, setDevices] = useState<DevicePassport[]>(initialDevices);
  const [deviceEvidences, setDeviceEvidences] = useState<InspectionEvidence[]>(
    []
  );
  const [allKnownEvidences, setAllKnownEvidences] = useState<
    InspectionEvidence[]
  >([]);
  const [privateClaimMap, setPrivateClaimMap] = useState<
    Record<string, PrivateClaimEvidence>
  >({});
  const [nowMs, setNowMs] = useState<number>(() => Date.UTC(2026, 11, 12));
  const [hasCustomData, setHasCustomData] = useState(false);

  const [selectedWarrantyId, setSelectedWarrantyId] = useState<string>(() => {
    const preferred = queryWarrantyId || initialWarrantyId;
    if (preferred && initialWarranties.some((w) => w.warrantyId === preferred)) {
      return preferred;
    }
    const activeW = initialWarranties.find((w) => w.state === "ACTIVE");
    return activeW?.warrantyId ?? initialWarranties[0]?.warrantyId ?? "";
  });
  const [buyerRoleHash, setBuyerRoleHash] = useState<string>(
    DEMO_ACTOR_PRESETS.buyers[0].pkh
  );
  const [selectedBaselineEvidenceId, setSelectedBaselineEvidenceId] =
    useState<string>("");
  const [claimReason, setClaimReason] = useState("");
  const [faultCode, setFaultCode] = useState<"POWER_FAILURE" | "DISPLAY_FAILURE">(
    "POWER_FAILURE"
  );
  const [faultDescription, setFaultDescription] = useState("");
  const [cardanoRuntime, setCardanoRuntime] = useState<{
    isEmulator: boolean;
    emulatorNowMs: number | null;
    emulatorActors: Array<{ role: string; label: string; address: string; pkh: string }>;
  }>({ isEmulator: false, emulatorNowMs: null, emulatorActors: [] });
  const [simEvidenceFail, setSimEvidenceFail] = useState(false);
  const [simChainFail, setSimChainFail] = useState(false);
  const [claimErrors, setClaimErrors] = useState<ClaimCreationErrors>({});
  const [isReviewingClaim, setIsReviewingClaim] = useState(false);
  const [claimTxPhase, setClaimTxPhase] = useState<TxLifecyclePhase>("idle");
  const [claimTxResult, setClaimTxResult] = useState<TxResult | null>(null);
  const [evidenceStageError, setEvidenceStageError] = useState<string | null>(
    null
  );
  const [pendingEvidence, setPendingEvidence] = useState<{
    warrantyId: string;
    evidenceId: string;
    baselineId: string;
  } | null>(null);
  const [createdClaimInfo, setCreatedClaimInfo] = useState<Claim | null>(null);
  const claimSubmitLockRef = useRef(false);

  const [inspectorRoleHash, setInspectorRoleHash] = useState<string>(
    DEMO_ACTOR_PRESETS.inspectors[0].pkh
  );
  const [decisionReason, setDecisionReason] = useState("");
  const [simDecisionFail, setSimDecisionFail] = useState(false);
  const [adjudicatingClaimId, setAdjudicatingClaimId] = useState<string>(
    initialClaims.find((c) => c.status === "OPEN")?.claimId ?? ""
  );
  const [pendingDecisionType, setPendingDecisionType] = useState<
    "APPROVE" | "REJECT" | null
  >(null);
  const [decisionErrors, setDecisionErrors] = useState<{
    actorPkh?: string;
    decisionReason?: string;
  }>({});
  const [decisionTxPhase, setDecisionTxPhase] =
    useState<TxLifecyclePhase>("idle");
  const [decisionTxResult, setDecisionTxResult] = useState<TxResult | null>(
    null
  );
  const [lastDecisionSummary, setLastDecisionSummary] = useState<{
    claimId: string;
    decision: "APPROVE" | "REJECT";
    txHash: string;
  } | null>(null);
  const decisionLockRef = useRef(false);

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    current: ClaimsTabId
  ) {
    let next: ClaimsTabId | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      next = current === "buyer" ? "inspector" : "buyer";
    } else if (event.key === "Home") {
      next = "buyer";
    } else if (event.key === "End") {
      next = "inspector";
    }
    if (!next) return;
    event.preventDefault();
    setActiveTab(next);
    if (next === "buyer") {
      buyerTabRef.current?.focus();
    } else {
      inspectorTabRef.current?.focus();
    }
  }

  async function syncAllState(preferWarrantyId?: string) {
    const evidenceService = getEvidenceApiClient();
    const chainService = getChainAdapter();

    if (!isMockMode) {
      if (!chainIntegrated) return;
      const [nextWarranties, nextClaims, statusRes] = await Promise.all([
        chainService.listWarranties(),
        chainService.listClaims(),
        fetch("/api/cardano/status", { cache: "no-store" })
          .then((r) => r.json())
          .catch(() => null),
      ]);
      setWarranties(nextWarranties);
      setClaims(nextClaims);

      let activeActors: Array<{ role: string; label: string; address: string; pkh: string }> = [];
      let activeIsEmu = false;
      if (statusRes && typeof statusRes === "object") {
        activeIsEmu = Boolean(statusRes.isEmulator);
        activeActors = Array.isArray(statusRes.emulatorActors)
          ? statusRes.emulatorActors
          : [];
        setCardanoRuntime({
          isEmulator: activeIsEmu,
          emulatorNowMs:
            typeof statusRes.emulatorNowMs === "number"
              ? statusRes.emulatorNowMs
              : null,
          emulatorActors: activeActors,
        });
        setNowMs(
          typeof statusRes.emulatorNowMs === "number"
            ? statusRes.emulatorNowMs
            : Date.now()
        );
        const emuBuyer = activeActors.find((a) => a.role === "buyer");
        const emuAdj = activeActors.find((a) => a.role === "adjudicator");
        if (emuBuyer) setBuyerRoleHash((prev) => (prev === DEMO_ACTOR_PRESETS.buyers[0].pkh ? emuBuyer.pkh : prev));
        if (emuAdj) setInspectorRoleHash((prev) => (prev === DEMO_ACTOR_PRESETS.inspectors[0].pkh ? emuAdj.pkh : prev));
      } else {
        setNowMs(Date.now());
      }

      const uniqueDeviceIds = Array.from(
        new Set(nextWarranties.map((w) => w.deviceId))
      );
      const detailsList = await Promise.all(
        uniqueDeviceIds.map((id) => evidenceService.getDevice(id).catch(() => null))
      );
      const resolvedDevices = detailsList
        .filter((d): d is NonNullable<typeof d> => Boolean(d))
        .map((d) => d.passport);
      const flattenedEv = detailsList.flatMap((det) => det?.evidences ?? []);
      setDevices(resolvedDevices);
      setAllKnownEvidences(flattenedEv);

      const targetWId =
        preferWarrantyId ??
        (selectedWarrantyId &&
        nextWarranties.some((w) => w.warrantyId === selectedWarrantyId)
          ? selectedWarrantyId
          : nextWarranties.find((w) => w.state === "ACTIVE")?.warrantyId ??
            nextWarranties[0]?.warrantyId ??
            "");
      if (targetWId !== selectedWarrantyId) {
        setSelectedWarrantyId(targetWId);
      }
      const targetWarranty = nextWarranties.find(
        (w) => w.warrantyId === targetWId
      );
      if (targetWarranty) {
        const matchedEvs = flattenedEv.filter(
          (ev) => ev.deviceId === targetWarranty.deviceId
        );
        setDeviceEvidences(matchedEvs);
        if (
          !selectedBaselineEvidenceId ||
          !matchedEvs.some((ev) => ev.evidenceId === selectedBaselineEvidenceId)
        ) {
          setSelectedBaselineEvidenceId(matchedEvs[0]?.evidenceId ?? "");
        }
      }

      const openC = nextClaims.find((c) => c.status === "OPEN" || c.status === "OVERDUE");
      if (
        openC &&
        !nextClaims.some(
          (c) =>
            c.claimId === adjudicatingClaimId &&
            (c.status === "OPEN" || c.status === "OVERDUE")
        )
      ) {
        setAdjudicatingClaimId(openC.claimId);
      }

      // Fetch private claim intake only for the assigned inspector PKH
      const effInspectorPkh =
        !activeIsEmu && session.walletPkh
          ? session.walletPkh
          : activeActors.find((a) => a.role === "adjudicator")?.pkh ?? inspectorRoleHash;
      const privEntries: Record<string, PrivateClaimEvidence> = {};
      await Promise.all(
        nextClaims
          .filter((c) => c.status === "OPEN" || c.status === "OVERDUE")
          .map(async (c) => {
            try {
              const r = await fetch("/api/cardano/claims/private", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  claimId: c.claimId,
                  actorPkh: effInspectorPkh,
                }),
              });
              if (r.ok) {
                const p = (await r.json()) as {
                  evidenceId: string;
                  warrantyId: string;
                  deviceId: string;
                  faultCode: string;
                  faultSummary: string;
                  baselineEvidenceId?: string;
                };
                privEntries[p.evidenceId] = {
                  evidenceId: p.evidenceId,
                  warrantyId: p.warrantyId,
                  deviceId: p.deviceId,
                  submittedAtMs: c.openedAt,
                  faultSummary: `[${p.faultCode}] ${p.faultSummary}`,
                  supportingBaselineEvidenceId: p.baselineEvidenceId,
                  commitment: "",
                  simulated: true,
                };
              }
            } catch {
              // Ignore unauthorized or absent private record
            }
          })
      );
      setPrivateClaimMap(privEntries);
      return;
    }

    const [nextDevices, nextWarranties, nextClaims] = await Promise.all([
      evidenceService.listDevices(),
      chainService.listWarranties(),
      chainService.listClaims(),
    ]);

    setDevices(nextDevices);
    setWarranties(nextWarranties);
    setClaims(nextClaims);
    setNowMs(getSimulatedDemoClockMs());
    setHasCustomData(getSimulatedEvidenceCounts().hasStateMutations);

    const detailsList = await Promise.all(
      nextDevices.map((d) => evidenceService.getDevice(d.deviceId))
    );
    const flattenedEv = detailsList.flatMap((det) => det?.evidences ?? []);
    setAllKnownEvidences(flattenedEv);

    const targetWId =
      preferWarrantyId ??
      (queryWarrantyId &&
      nextWarranties.some((w) => w.warrantyId === queryWarrantyId)
        ? queryWarrantyId
        : selectedWarrantyId);
    if (targetWId && targetWId !== selectedWarrantyId) {
      setSelectedWarrantyId(targetWId);
    }

    const targetWarranty = nextWarranties.find(
      (w) => w.warrantyId === targetWId
    );
    if (targetWarranty) {
      const matchedEvs = flattenedEv.filter(
        (ev) => ev.deviceId === targetWarranty.deviceId
      );
      setDeviceEvidences(matchedEvs);
      if (
        !selectedBaselineEvidenceId ||
        !flattenedEv.some((ev) => ev.evidenceId === selectedBaselineEvidenceId)
      ) {
        setSelectedBaselineEvidenceId(matchedEvs[0]?.evidenceId ?? "");
      }
    }

    const privEntries: Record<string, PrivateClaimEvidence> = {};
    if (evidenceService.getPrivateClaimEvidence) {
      const results = await Promise.all(
        nextClaims.map((c) =>
          evidenceService.getPrivateClaimEvidence!(c.evidenceId)
        )
      );
      results.forEach((rec) => {
        if (rec) {
          privEntries[rec.evidenceId] = rec;
        }
      });
    }
    setPrivateClaimMap(privEntries);

    const openC = nextClaims.find((c) => c.status === "OPEN");
    if (
      openC &&
      !nextClaims.some(
        (c) => c.claimId === adjudicatingClaimId && c.status === "OPEN"
      )
    ) {
      setAdjudicatingClaimId(openC.claimId);
    }
  }

  useEffect(() => {
    if (!isMockMode && !chainIntegrated) return;
    let cancelled = false;
    async function init() {
      try {
        await syncAllState();
      } catch {
        // Keep initial SSR props on transient failure.
      }
      if (cancelled) return;
    }
    void init();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMockMode, chainIntegrated, queryWarrantyId]);

  async function handleSelectWarranty(nextWarrantyId: string) {
    setSelectedWarrantyId(nextWarrantyId);
    setIsReviewingClaim(false);
    setClaimTxPhase("idle");
    setClaimTxResult(null);
    setEvidenceStageError(null);
    setCreatedClaimInfo(null);
    setPendingEvidence(null);

    const target = warranties.find((w) => w.warrantyId === nextWarrantyId);
    if (target) {
      const matched = allKnownEvidences.filter(
        (ev) => ev.deviceId === target.deviceId
      );
      setDeviceEvidences(matched);
      setSelectedBaselineEvidenceId(matched[0]?.evidenceId ?? "");
    } else {
      setDeviceEvidences([]);
      setSelectedBaselineEvidenceId("");
    }
  }

  const realModeBlockReason: string | null = isMockMode
    ? null
    : !chainIntegrated
      ? "Blockchain settlement is not connected yet."
      : cardanoRuntime.isEmulator
        ? null
        : session.status !== "connected"
          ? "Connect a compatible Cardano testnet wallet before continuing."
          : session.isMainnetBlocked
            ? "Mainnet is not supported for this competition demo. Switch your wallet to the configured testnet."
            : null;

  const selectedWarranty =
    warranties.find((w) => w.warrantyId === selectedWarrantyId) ?? null;
  const selectedWarrantyDevice = selectedWarranty
    ? devices.find((d) => d.deviceId === selectedWarranty.deviceId) ?? null
    : null;
  const existingOpenOnSelected = selectedWarranty
    ? claims.find(
        (c) => c.warrantyId === selectedWarranty.warrantyId && c.status === "OPEN"
      )
    : undefined;

  let claimEligibilityReason: string | null = null;
  if (!selectedWarranty) {
    claimEligibilityReason = chainUnavailableMsg ?? "No warranty selected.";
  } else if (selectedWarranty.state !== "ACTIVE") {
    claimEligibilityReason = `Claims can only be opened on active warranties (current status: ${
      developerDetails
        ? selectedWarranty.state
        : formatWarrantyStateLabel(selectedWarranty.state)
    }).`;
  } else if (nowMs >= selectedWarranty.expiryMs) {
    claimEligibilityReason =
      "Warranty has expired; claims must be opened before expiry.";
  } else if (existingOpenOnSelected) {
    claimEligibilityReason = developerDetails
      ? `This warranty already has an open claim (${existingOpenOnSelected.claimId}).`
      : "This warranty already has an open claim.";
  }

  function handleReviewClaim(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chainIntegrated || realModeBlockReason) return;

    setEvidenceStageError(null);
    setClaimTxPhase("idle");
    setClaimTxResult(null);
    setCreatedClaimInfo(null);

    const activeBuyerPkh =
      !isMockMode && !cardanoRuntime.isEmulator && session.walletPkh
        ? session.walletPkh
        : buyerRoleHash;

    const check = validateClaimCreationForm({
      warrantyId: selectedWarrantyId,
      actorPkh: activeBuyerPkh,
      evidenceId: selectedBaselineEvidenceId,
      claimReason,
      faultDescription,
    });
    setClaimErrors(check.errors);
    if (!check.valid) {
      setIsReviewingClaim(false);
      return;
    }
    setIsReviewingClaim(true);
  }

  async function executeOpenClaimWorkflow(retryOnlyChain = false) {
    if (
      !chainIntegrated ||
      realModeBlockReason ||
      claimSubmitLockRef.current ||
      claimTxPhase === "processing" ||
      claimTxPhase === "submitted" ||
      !selectedWarranty
    ) {
      return;
    }

    claimSubmitLockRef.current = true;
    setEvidenceStageError(null);
    setClaimTxPhase("processing");
    setClaimTxResult(null);
    setCreatedClaimInfo(null);

    try {
      const evidenceService = getEvidenceApiClient();
      const chainService = getChainAdapter();

      if (!isMockMode) {
        const activeBuyerPkh =
          !cardanoRuntime.isEmulator && session.walletPkh
            ? session.walletPkh
            : buyerRoleHash.trim();
        const txRes = await chainService.openClaim({
          warrantyId: selectedWarranty.warrantyId,
          evidenceId: selectedBaselineEvidenceId,
          actorPkh: activeBuyerPkh,
          resolutionDeadlineMs: nowMs + 600_000,
          faultCode,
          faultSummary: `${claimReason.trim()}: ${faultDescription.trim()}`,
          walletAddress: session.walletAddressBech32 ?? undefined,
          walletSignTx: session.api?.signTx,
          onTxStateChange: (update) => {
            setClaimTxResult(update);
            if (update.state === "submitted") {
              setClaimTxPhase("submitted");
            }
          },
        });
        setClaimTxResult(txRes);
        if (txRes.state === "confirmed") {
          setClaimTxPhase("confirmed");
          setPendingEvidence(null);
          setIsReviewingClaim(false);
          setClaimReason("");
          setFaultDescription("");
          await syncAllState(selectedWarranty.warrantyId);
          const updatedClaims = await chainService.listClaims();
          const newest =
            updatedClaims.find(
              (c) =>
                c.warrantyId === selectedWarranty.warrantyId &&
                (c.status === "OPEN" || c.status === "OVERDUE")
            ) ?? null;
          setCreatedClaimInfo(newest);
        } else if (txRes.state === "submitted") {
          setClaimTxPhase("submitted");
        } else {
          setClaimTxPhase("failed");
        }
        return;
      }

      let claimEvidenceIdToLink: string;
      const canReusePending =
        pendingEvidence &&
        pendingEvidence.warrantyId === selectedWarranty.warrantyId &&
        pendingEvidence.baselineId === selectedBaselineEvidenceId;

      if (retryOnlyChain && canReusePending) {
        claimEvidenceIdToLink = pendingEvidence.evidenceId;
      } else if (canReusePending) {
        claimEvidenceIdToLink = pendingEvidence.evidenceId;
      } else {
        const selectedBaselineEv = allKnownEvidences.find(
          (ev) => ev.evidenceId === selectedBaselineEvidenceId
        );
        const isCrossDeviceTest =
          selectedBaselineEv &&
          selectedBaselineEv.deviceId !== selectedWarranty.deviceId;

        if (isCrossDeviceTest) {
          claimEvidenceIdToLink = selectedBaselineEv.evidenceId;
        } else {
          const submittedEv = await evidenceService.submitClaimEvidence({
            warrantyId: selectedWarranty.warrantyId,
            deviceId: selectedWarranty.deviceId,
            supportingBaselineEvidenceId:
              selectedBaselineEvidenceId || undefined,
            faultSummary: `${claimReason.trim()}: ${faultDescription.trim()}`,
            findings: [
              {
                claimKey: "buyer_reported_fault",
                label: claimReason.trim(),
                status: "unknown",
                detail:
                  "Buyer-reported fault submitted privately for assigned inspector review.",
              },
            ],
            simulateError: simEvidenceFail,
          });
          claimEvidenceIdToLink = submittedEv.evidenceId;
          setPendingEvidence({
            warrantyId: selectedWarranty.warrantyId,
            evidenceId: submittedEv.evidenceId,
            baselineId: selectedBaselineEvidenceId,
          });
        }
      }

      const resolutionDeadlineMs = Math.min(
        nowMs + DEMO_POLICY_DEFAULTS.CLAIM_RESOLUTION_WINDOW_MS,
        selectedWarranty.expiryMs
      );
      const txRes = await chainService.openClaim({
        warrantyId: selectedWarranty.warrantyId,
        evidenceId: claimEvidenceIdToLink,
        actorPkh: buyerRoleHash.trim(),
        resolutionDeadlineMs:
          resolutionDeadlineMs > nowMs
            ? resolutionDeadlineMs
            : nowMs + 24 * 60 * 60 * 1000,
        simulateTxState: simChainFail ? "failed" : "confirmed",
        onTxStateChange: (update) => {
          setClaimTxResult(update);
          if (update.state === "submitted") {
            setClaimTxPhase("submitted");
          }
        },
      });

      setClaimTxResult(txRes);
      if (txRes.state === "confirmed") {
        setClaimTxPhase("confirmed");
        setPendingEvidence(null);
        setIsReviewingClaim(false);
        setClaimReason("");
        setFaultDescription("");
        await syncAllState(selectedWarranty.warrantyId);
        const updatedClaims = await chainService.listClaims();
        const newest =
          updatedClaims.find(
            (c) =>
              c.warrantyId === selectedWarranty.warrantyId &&
              c.status === "OPEN"
          ) ?? null;
        setCreatedClaimInfo(newest);
      } else {
        setClaimTxPhase("failed");
      }
    } catch (err) {
      setClaimTxPhase("idle");
      setEvidenceStageError(
        err instanceof Error
          ? err.message
          : "Submitting private fault evidence failed; the claim was not opened."
      );
    } finally {
      claimSubmitLockRef.current = false;
    }
  }

  const openClaims = claims.filter(
    (c) => c.status === "OPEN" || c.status === "OVERDUE"
  );
  const resolvedClaims = claims.filter(
    (c) => c.status !== "OPEN" && c.status !== "OVERDUE"
  );
  const activeAdjudicationClaim =
    openClaims.find((c) => c.claimId === adjudicatingClaimId) ??
    openClaims[0] ??
    null;
  const activeAdjudicationWarranty = activeAdjudicationClaim
    ? warranties.find(
        (w) => w.warrantyId === activeAdjudicationClaim.warrantyId
      ) ?? null
    : null;
  const activeAdjudicationDevice = activeAdjudicationWarranty
    ? devices.find((d) => d.deviceId === activeAdjudicationWarranty.deviceId) ??
      null
    : null;
  const activePrivateEvidence = activeAdjudicationClaim
    ? privateClaimMap[activeAdjudicationClaim.evidenceId] ?? null
    : null;

  function handlePrepareDecision(decision: "APPROVE" | "REJECT") {
    if (!chainIntegrated || realModeBlockReason) return;
    setLastDecisionSummary(null);
    setDecisionTxPhase("idle");
    setDecisionTxResult(null);
    const activeInspectorPkh =
      !isMockMode && !cardanoRuntime.isEmulator && session.walletPkh
        ? session.walletPkh
        : inspectorRoleHash;
    const errs = validateClaimDecisionInput(activeInspectorPkh, decisionReason);
    setDecisionErrors(errs);
    if (Object.keys(errs).length > 0) {
      setPendingDecisionType(null);
      return;
    }
    setPendingDecisionType(decision);
  }

  async function handleConfirmDecision() {
    if (
      !chainIntegrated ||
      realModeBlockReason ||
      decisionLockRef.current ||
      decisionTxPhase === "processing" ||
      decisionTxPhase === "submitted" ||
      !activeAdjudicationClaim ||
      !activeAdjudicationWarranty ||
      !pendingDecisionType
    ) {
      return;
    }

    const decision = pendingDecisionType;
    decisionLockRef.current = true;
    setDecisionTxPhase("processing");
    setDecisionTxResult(null);
    setLastDecisionSummary(null);

    try {
      const chainService = getChainAdapter();
      const activeInspectorPkh =
        !isMockMode && !cardanoRuntime.isEmulator && session.walletPkh
          ? session.walletPkh
          : inspectorRoleHash.trim();
      const res = await chainService.decideClaim({
        claimId: activeAdjudicationClaim.claimId,
        warrantyId: activeAdjudicationWarranty.warrantyId,
        actorPkh: activeInspectorPkh,
        decision,
        decisionReason: decisionReason.trim(),
        evidenceId: activeAdjudicationClaim.evidenceId,
        walletAddress: session.walletAddressBech32 ?? undefined,
        walletSignTx: session.api?.signTx,
        simulateTxState: isMockMode
          ? simDecisionFail
            ? "failed"
            : "confirmed"
          : undefined,
        onTxStateChange: (update) => {
          setDecisionTxResult(update);
          if (update.state === "submitted") {
            setDecisionTxPhase("submitted");
          }
        },
      });

      setDecisionTxResult(res);
      if (res.state === "confirmed") {
        setDecisionTxPhase("confirmed");
        setPendingDecisionType(null);
        setLastDecisionSummary({
          claimId: activeAdjudicationClaim.claimId,
          decision,
          txHash: res.txHash,
        });
        setDecisionReason("");
        await syncAllState();
      } else if (res.state === "submitted") {
        setDecisionTxPhase("submitted");
      } else {
        setDecisionTxPhase("failed");
      }
    } catch (err) {
      setDecisionTxPhase("failed");
      setDecisionTxResult({
        txHash: "",
        state: "failed",
        error:
          err instanceof Error
            ? err.message
            : "Claim decision transaction failed.",
      });
    } finally {
      decisionLockRef.current = false;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Warranty Claims Center
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Buyers open claims with private fault evidence, and the assigned
            inspector reviews evidence and settles or rejects payouts.
          </p>
        </div>
        {isMockMode && developerDetails ? (
          <div className="flex flex-wrap items-center gap-2">
            <DemoResetControl
              hasCustomData={hasCustomData}
              showClockToggle={true}
              onClockChanged={() => syncAllState()}
              onResetComplete={() => {
                setPendingEvidence(null);
                setCreatedClaimInfo(null);
                setLastDecisionSummary(null);
                setClaimTxPhase("idle");
                setDecisionTxPhase("idle");
                return syncAllState();
              }}
            />
          </div>
        ) : null}
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
        {isMockMode
          ? "Fault descriptions are shown only in the inspector view below, never on public passport or warranty pages. In mock mode, inspector-only visibility is simulated—browser-local storage is not a secure private database."
          : "Fault descriptions are shared only with the assigned inspector, never on public passport or warranty pages."}
      </p>

      {realModeBlockReason ? (
        <ErrorState
          title="Live Claim Operations Unavailable"
          message={realModeBlockReason}
        />
      ) : null}

      {/* ACCESSIBLE WORKFLOW TABS */}
      <div>
        <div
          role="tablist"
          aria-label="Claims workflows"
          className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
        >
          <button
            ref={buyerTabRef}
            id="tab-buyer-claim"
            role="tab"
            type="button"
            aria-selected={activeTab === "buyer"}
            aria-controls="panel-buyer-claim"
            tabIndex={activeTab === "buyer" ? 0 : -1}
            onClick={() => setActiveTab("buyer")}
            onKeyDown={(e) => handleTabKeyDown(e, "buyer")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
              activeTab === "buyer"
                ? "bg-[#0B192C] text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span>Buyer: open a claim</span>
          </button>
          <button
            ref={inspectorTabRef}
            id="tab-inspector-decide"
            role="tab"
            type="button"
            aria-selected={activeTab === "inspector"}
            aria-controls="panel-inspector-decide"
            tabIndex={activeTab === "inspector" ? 0 : -1}
            onClick={() => setActiveTab("inspector")}
            onKeyDown={(e) => handleTabKeyDown(e, "inspector")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
              activeTab === "inspector"
                ? "bg-[#0B192C] text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span>Inspector: decide</span>
            {openClaims.length > 0 ? (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  activeTab === "inspector"
                    ? "bg-white/20 text-white"
                    : "bg-amber-100 text-amber-900"
                }`}
              >
                {openClaims.length}
              </span>
            ) : null}
          </button>
        </div>

        {/* TABPANEL 1: BUYER CLAIM CREATION */}
        <div
          id="panel-buyer-claim"
          role="tabpanel"
          aria-labelledby="tab-buyer-claim"
          hidden={activeTab !== "buyer"}
          className="mt-4"
        >
          {activeTab === "buyer" ? (
            <Card>
              <CardHeader
                title="Buyer: open a claim"
                subtitle="Attach private fault details for an active warranty before its expiry date."
                action={isMockMode ? <SimulatedBadge /> : undefined}
              />
              <CardBody className="space-y-4">
                <form
                  onSubmit={handleReviewClaim}
                  noValidate
                  className="space-y-4"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="claim-warranty-select"
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Select Warranty
                      </label>
                      <select
                        id="claim-warranty-select"
                        value={selectedWarrantyId}
                        disabled={!chainIntegrated || warranties.length === 0}
                        onChange={(e) => handleSelectWarranty(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 disabled:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                      >
                        {warranties.length === 0 ? (
                          <option value="">No warranties available</option>
                        ) : (
                          warranties.map((w) => (
                            <option key={w.warrantyId} value={w.warrantyId}>
                              {formatWarrantyLabel(w, devices, developerDetails)}
                            </option>
                          ))
                        )}
                      </select>
                      {claimErrors.warrantyId ? (
                        <p role="alert" className="mt-1 text-xs text-red-700">
                          {claimErrors.warrantyId}
                        </p>
                      ) : null}
                    </div>

                    {isMockMode ? (
                      <div>
                        <label
                          htmlFor="claim-buyer-role"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          {developerDetails
                            ? "Buyer Actor Hash"
                            : "Buyer Role"}
                        </label>
                        <select
                          id="claim-buyer-role"
                          value={buyerRoleHash}
                          onChange={(e) => {
                            setBuyerRoleHash(e.target.value);
                            setIsReviewingClaim(false);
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
                        {claimErrors.actorPkh ? (
                          <p role="alert" className="mt-1 text-xs text-red-700">
                            {claimErrors.actorPkh}
                          </p>
                        ) : null}
                      </div>
                    ) : cardanoRuntime.isEmulator ? (
                      <div>
                        <label
                          htmlFor="claim-emu-buyer"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Emulator Buyer Wallet (PKH)
                        </label>
                        <select
                          id="claim-emu-buyer"
                          value={buyerRoleHash}
                          onChange={(e) => {
                            setBuyerRoleHash(e.target.value);
                            setIsReviewingClaim(false);
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                        >
                          {cardanoRuntime.emulatorActors.map((actor) => (
                            <option key={actor.pkh} value={actor.pkh}>
                              {actor.label} ({actor.pkh.slice(0, 12)}...)
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                        Connected CIP-30 Buyer PKH:{" "}
                        <code className="font-mono font-semibold text-slate-900">
                          {session.walletPkh ?? "Connect testnet wallet"}
                        </code>
                      </div>
                    )}
                  </div>

                  {selectedWarranty ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          Device:{" "}
                          {selectedWarrantyDevice
                            ? formatDisplayModel(
                                selectedWarrantyDevice.model,
                                developerDetails
                              )
                            : selectedWarranty.deviceId}
                        </span>
                        <WarrantyStateBadge state={selectedWarranty.state} />
                      </div>
                      <p className="mt-1 text-slate-600">
                        Collateral:{" "}
                        {formatDisplayTestAda(
                          selectedWarranty.collateralLovelace,
                          developerDetails
                        )}{" "}
                        • Expiry: {formatUtcDateTime(selectedWarranty.expiryMs)}
                      </p>
                      {selectedWarranty.policySummary ? (
                        <p className="mt-1 text-slate-700">
                          Coverage:{" "}
                          {formatDisplayText(
                            selectedWarranty.policySummary,
                            developerDetails
                          )}
                        </p>
                      ) : null}
                      {claimEligibilityReason ? (
                        <p className="mt-2 font-semibold text-amber-800">
                          {claimEligibilityReason}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="claim-evidence-select"
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Supporting Inspection Report
                      </label>
                      <select
                        id="claim-evidence-select"
                        value={selectedBaselineEvidenceId}
                        disabled={!chainIntegrated}
                        onChange={(e) => {
                          setSelectedBaselineEvidenceId(e.target.value);
                          setIsReviewingClaim(false);
                        }}
                        className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 disabled:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                          developerDetails ? "font-mono text-xs" : "text-sm"
                        }`}
                      >
                        <option value="">
                          -- Select inspection report --
                        </option>
                        {deviceEvidences.map((ev) => (
                          <option key={ev.evidenceId} value={ev.evidenceId}>
                            {formatDisplayText(
                              ev.issuerLabel ?? "Inspection report",
                              developerDetails
                            )}
                            {developerDetails ? ` (${ev.evidenceId})` : ""}
                          </option>
                        ))}
                        {developerDetails
                          ? allKnownEvidences
                              .filter(
                                (ev) =>
                                  ev.deviceId !== selectedWarranty?.deviceId
                              )
                              .map((ev) => (
                                <option
                                  key={ev.evidenceId}
                                  value={ev.evidenceId}
                                >
                                  {ev.evidenceId} (Different device mismatch
                                  test)
                                </option>
                              ))
                          : null}
                      </select>
                      {claimErrors.evidenceId ? (
                        <p role="alert" className="mt-1 text-xs text-red-700">
                          {claimErrors.evidenceId}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="claim-reason-input"
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Claim Reason — Short summary
                      </label>
                      <input
                        id="claim-reason-input"
                        type="text"
                        value={claimReason}
                        disabled={!chainIntegrated}
                        onChange={(e) => {
                          setClaimReason(e.target.value);
                          setIsReviewingClaim(false);
                        }}
                        placeholder="e.g. Display backlight failure (5–120 chars)"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                      />
                      {claimErrors.claimReason ? (
                        <p role="alert" className="mt-1 text-xs text-red-700">
                          {claimErrors.claimReason}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-slate-500">
                          Never include personal names, IMEIs, or serial
                          numbers.
                        </p>
                      )}
                    </div>
                  </div>

                  {!isMockMode ? (
                    <div>
                      <label
                        htmlFor="claim-fault-code"
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Fault Category (Private Off-Chain Claim Report)
                      </label>
                      <select
                        id="claim-fault-code"
                        value={faultCode}
                        disabled={!chainIntegrated}
                        onChange={(e) =>
                          setFaultCode(
                            e.target.value as "POWER_FAILURE" | "DISPLAY_FAILURE"
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      >
                        <option value="POWER_FAILURE">
                          POWER_FAILURE (Power / Battery Subsystem)
                        </option>
                        <option value="DISPLAY_FAILURE">
                          DISPLAY_FAILURE (Display / Backlight Subsystem)
                        </option>
                      </select>
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="claim-fault-desc"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Fault Description — Shared only with the assigned
                      inspector
                    </label>
                    <textarea
                      id="claim-fault-desc"
                      rows={2}
                      value={faultDescription}
                      disabled={!chainIntegrated}
                      onChange={(e) => {
                        setFaultDescription(e.target.value);
                        setIsReviewingClaim(false);
                      }}
                      placeholder="Describe the hardware fault symptoms for the assigned inspector. Stored privately and never shown publicly."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                    />
                    {claimErrors.faultDescription ? (
                      <p role="alert" className="mt-1 text-xs text-red-700">
                        {claimErrors.faultDescription}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                    {isMockMode && developerDetails ? (
                      <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                        <label className="inline-flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={simEvidenceFail}
                            onChange={(e) =>
                              setSimEvidenceFail(e.target.checked)
                            }
                            className="h-4 w-4 rounded border-slate-300"
                          />
                          <span>Simulate evidence service failure</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={simChainFail}
                            onChange={(e) => setSimChainFail(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300"
                          />
                          <span>Simulate transaction failure</span>
                        </label>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-500">
                        {isMockMode
                          ? "Review your claim details before submitting."
                          : chainIntegrated
                            ? cardanoRuntime.isEmulator
                              ? "Submits openClaim to the local Cardano emulator and keeps fault details off-chain."
                              : "Submits openClaim via your connected CIP-30 wallet and keeps fault details off-chain."
                            : "Live claim submission requires a connected wallet and Cardano service."}
                      </span>
                    )}

                    <Button
                      type="submit"
                      variant="primary"
                      disabled={
                        !chainIntegrated ||
                        Boolean(realModeBlockReason) ||
                        Boolean(claimEligibilityReason) ||
                        claimTxPhase === "processing" ||
                        claimTxPhase === "submitted"
                      }
                    >
                      {chainIntegrated ? "Review Claim" : "Open Claim Unavailable"}
                    </Button>
                  </div>
                </form>

                {isReviewingClaim && chainIntegrated ? (
                  <div
                    role="region"
                    aria-label="Review buyer claim before submission"
                    className="space-y-3 rounded-xl border-2 border-[#1D4ED8] bg-blue-50/40 p-5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0B192C]">
                        Confirm Opening Warranty Claim
                      </h3>
                      {isMockMode ? (
                        <SimulatedBadge />
                      ) : cardanoRuntime.isEmulator ? (
                        <span className="rounded bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-900">
                          Cardano Emulator
                        </span>
                      ) : null}
                    </div>
                    <p className="text-slate-700">
                      Device:{" "}
                      <strong>
                        {selectedWarrantyDevice
                          ? formatDisplayModel(
                              selectedWarrantyDevice.model,
                              developerDetails
                            )
                          : selectedWarranty?.deviceId}
                      </strong>{" "}
                      • Reason: <strong>{claimReason.trim()}</strong>
                    </p>
                    <p className="text-slate-700">
                      Your fault description is shared privately with the
                      assigned inspector, and collateral stays locked until the
                      inspector decides.
                    </p>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIsReviewingClaim(false)}
                      >
                        Back to Edit
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={
                          claimTxPhase === "processing" ||
                          claimTxPhase === "submitted"
                        }
                        onClick={() => executeOpenClaimWorkflow(false)}
                      >
                        Confirm &amp; Open Claim
                      </Button>
                    </div>
                  </div>
                ) : null}

                {evidenceStageError ? (
                  <ErrorState
                    title="Private Evidence Submission Failed"
                    message={evidenceStageError}
                  />
                ) : null}

                {pendingEvidence && claimTxPhase === "failed" ? (
                  <div
                    role="status"
                    className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950"
                  >
                    <p className="font-semibold">
                      Private Fault Evidence Saved ({pendingEvidence.evidenceId}
                      )
                    </p>
                    <p className="mt-1">
                      Private evidence was recorded, but opening the claim
                      failed. Your warranty remains active. Retrying reuses the
                      saved evidence without creating duplicates.
                    </p>
                  </div>
                ) : null}

                <TxLifecyclePanel
                  operationName="Open warranty claim"
                  phase={claimTxPhase}
                  txResult={claimTxResult}
                  isMockRecord={isMockMode}
                  successMessage={
                    createdClaimInfo
                      ? developerDetails
                        ? `Claim ${createdClaimInfo.claimId} is now open (resolution deadline: ${formatUtcDateTime(createdClaimInfo.resolutionDeadlineMs)}).`
                        : `Claim opened (resolution deadline: ${formatUtcDateTime(createdClaimInfo.resolutionDeadlineMs)}).`
                      : "Claim opened and warranty collateral locked."
                  }
                  onRetry={
                    claimTxPhase === "failed"
                      ? () => executeOpenClaimWorkflow(true)
                      : undefined
                  }
                  retryLabel="Retry Opening Claim"
                />

                {createdClaimInfo ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 p-3.5 text-xs text-teal-950">
                    <span>
                      {developerDetails ? (
                        <>
                          Claim{" "}
                          <code className="font-mono font-semibold">
                            {createdClaimInfo.claimId}
                          </code>{" "}
                          is now open.
                        </>
                      ) : (
                        "Claim is now open."
                      )}{" "}
                      Switch to the <strong>Inspector: decide</strong> tab to
                      adjudicate it.
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setAdjudicatingClaimId(createdClaimInfo.claimId);
                          setActiveTab("inspector");
                        }}
                      >
                        Decide Claim
                      </Button>
                      <LinkButton
                        href={`/warranty/${createdClaimInfo.warrantyId}`}
                        variant="outline"
                        size="sm"
                      >
                        View Warranty Details
                      </LinkButton>
                    </div>
                  </div>
                ) : null}
              </CardBody>
            </Card>
          ) : null}
        </div>

        {/* TABPANEL 2: INSPECTOR CLAIM ADJUDICATION */}
        <div
          id="panel-inspector-decide"
          role="tabpanel"
          aria-labelledby="tab-inspector-decide"
          hidden={activeTab !== "inspector"}
          className="mt-4"
        >
          {activeTab === "inspector" ? (
            <Card>
              <CardHeader
                title={`Inspector: decide (${openClaims.length} open)`}
                subtitle={
                  isMockMode
                    ? "Review private fault evidence and approve a 25 test ADA payout or reject the claim."
                    : "Claim decisions require a connected inspector wallet and Cardano service."
                }
                action={isMockMode ? <SimulatedBadge /> : undefined}
              />
              <CardBody className="space-y-5">
                {!chainIntegrated ? (
                  <p className="text-xs text-slate-600">
                    {chainUnavailableMsg ??
                      "Blockchain settlement is not connected yet."}
                  </p>
                ) : openClaims.length === 0 ? (
                  <p className="text-sm text-slate-600">
                    No open claims waiting for review. Switch to{" "}
                    <button
                      type="button"
                      onClick={() => setActiveTab("buyer")}
                      className="font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                    >
                      Buyer: open a claim
                    </button>{" "}
                    to submit a new claim.
                  </p>
                ) : (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="adj-claim-select"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Select Open Claim
                        </label>
                        <select
                          id="adj-claim-select"
                          value={activeAdjudicationClaim?.claimId ?? ""}
                          onChange={(e) => {
                            setAdjudicatingClaimId(e.target.value);
                            setPendingDecisionType(null);
                            setDecisionTxPhase("idle");
                            setDecisionTxResult(null);
                          }}
                          className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                            developerDetails ? "font-mono text-xs" : "text-sm"
                          }`}
                        >
                          {openClaims.map((c) => (
                            <option key={c.claimId} value={c.claimId}>
                              {formatClaimLabel(
                                c,
                                warranties,
                                devices,
                                developerDetails
                              )}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="adj-inspector-role"
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          {isMockMode
                            ? developerDetails
                              ? "Inspector Actor Hash"
                              : "Inspector Role"
                            : cardanoRuntime.isEmulator
                              ? "Emulator Adjudicator Wallet (PKH)"
                              : "Connected Adjudicator PKH"}
                        </label>
                        {isMockMode ? (
                          <select
                            id="adj-inspector-role"
                            value={inspectorRoleHash}
                            onChange={(e) => {
                              setInspectorRoleHash(e.target.value);
                              setPendingDecisionType(null);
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
                        ) : cardanoRuntime.isEmulator ? (
                          <select
                            id="adj-inspector-role"
                            value={inspectorRoleHash}
                            onChange={(e) => {
                              setInspectorRoleHash(e.target.value);
                              setPendingDecisionType(null);
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
                          >
                            {cardanoRuntime.emulatorActors.map((actor) => (
                              <option key={actor.pkh} value={actor.pkh}>
                                {actor.label} ({actor.pkh.slice(0, 12)}...)
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800">
                            {session.walletPkh ?? "Connect testnet wallet"}
                          </div>
                        )}
                        {decisionErrors.actorPkh ? (
                          <p role="alert" className="mt-1 text-xs text-red-700">
                            {decisionErrors.actorPkh}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {activeAdjudicationClaim && activeAdjudicationWarranty ? (
                      <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-bold text-slate-900 ${
                                developerDetails ? "font-mono" : ""
                              }`}
                            >
                              {formatClaimLabel(
                                activeAdjudicationClaim,
                                warranties,
                                devices,
                                developerDetails
                              )}
                            </span>
                            <ClaimStatusBadge
                              status={activeAdjudicationClaim.status}
                            />
                            <WarrantyStateBadge
                              state={activeAdjudicationWarranty.state}
                            />
                          </div>
                          {isClaimOverdue(activeAdjudicationClaim, nowMs) ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 font-semibold text-red-800">
                              <AlertTriangle
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Overdue (refund blocked)</span>
                            </span>
                          ) : null}
                        </div>

                        <p className="text-slate-700">
                          Device:{" "}
                          <strong>
                            {activeAdjudicationDevice
                              ? formatDisplayModel(
                                  activeAdjudicationDevice.model,
                                  developerDetails
                                )
                              : activeAdjudicationWarranty.deviceId}
                          </strong>{" "}
                          • Escrowed Collateral:{" "}
                          <strong>
                            {formatDisplayTestAda(
                              activeAdjudicationWarranty.collateralLovelace,
                              developerDetails
                            )}
                          </strong>
                        </p>
                        <p className="text-slate-600">
                          Opened:{" "}
                          {formatUtcDateTime(activeAdjudicationClaim.openedAt)}{" "}
                          • Resolution Deadline:{" "}
                          {formatUtcDateTime(
                            activeAdjudicationClaim.resolutionDeadlineMs
                          )}
                        </p>
                        {developerDetails ? (
                          <p className="font-mono text-[11px] break-all text-slate-600">
                            Assigned Inspector Hash:{" "}
                            {activeAdjudicationWarranty.inspectorPkh}
                          </p>
                        ) : null}
                        {activeAdjudicationWarranty.policySummary ? (
                          <p className="text-slate-700">
                            Warranty Policy:{" "}
                            {formatDisplayText(
                              activeAdjudicationWarranty.policySummary,
                              developerDetails
                            )}
                          </p>
                        ) : null}

                        <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-3">
                          <div className="flex items-center gap-1.5 font-semibold text-indigo-950">
                            <Eye
                              className="h-4 w-4 text-indigo-700"
                              aria-hidden="true"
                            />
                            <span>
                              {isMockMode
                                ? "Private Fault Description (Simulated Inspector-Only View)"
                                : "Private Fault Description (Assigned Inspector View Only)"}
                            </span>
                          </div>
                          {isMockMode ? (
                            <p className="mt-1 text-[11px] text-indigo-900">
                              Simulated privacy in mock mode: browser-local
                              storage is not a secure private database.
                            </p>
                          ) : null}
                          {activePrivateEvidence ? (
                            <div className="mt-1.5 space-y-1 text-indigo-950">
                              <p>
                                {formatDisplayText(
                                  activePrivateEvidence.faultSummary,
                                  developerDetails
                                )}
                              </p>
                              {developerDetails ? (
                                <p className="font-mono text-[11px] text-indigo-800">
                                  Evidence: {activePrivateEvidence.evidenceId} •
                                  Commitment:{" "}
                                  {activePrivateEvidence.commitment.slice(
                                    0,
                                    16
                                  )}
                                  ...
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <p className="mt-1 text-indigo-900">
                              {developerDetails
                                ? `Evidence reference: ${activeAdjudicationClaim.evidenceId}`
                                : "Private fault evidence attached."}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="adj-decision-reason"
                            className="mb-1 block font-semibold text-slate-700"
                          >
                            Decision Explanation (Required, 5–400 chars)
                          </label>
                          <textarea
                            id="adj-decision-reason"
                            rows={2}
                            value={decisionReason}
                            onChange={(e) => {
                              setDecisionReason(e.target.value);
                              setPendingDecisionType(null);
                            }}
                            placeholder="Explain why the reported fault is approved for payout or rejected under the warranty policy."
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                          />
                          {decisionErrors.decisionReason ? (
                            <p role="alert" className="mt-1 text-xs text-red-700">
                              {decisionErrors.decisionReason}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          {isMockMode && developerDetails ? (
                            <label className="inline-flex items-center gap-2 text-slate-600">
                              <input
                                type="checkbox"
                                checked={simDecisionFail}
                                onChange={(e) =>
                                  setSimDecisionFail(e.target.checked)
                                }
                                className="h-4 w-4 rounded border-slate-300"
                              />
                              <span>
                                Simulate decision failure (keeps claim open)
                              </span>
                            </label>
                          ) : (
                            <span className="text-[11px] text-slate-500">
                              Approved payouts do not require a seller
                              signature.
                            </span>
                          )}

                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={
                                !chainIntegrated ||
                                Boolean(realModeBlockReason) ||
                                decisionTxPhase === "processing" ||
                                decisionTxPhase === "submitted"
                              }
                              onClick={() => handlePrepareDecision("APPROVE")}
                            >
                              <Gavel
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Approve Claim (25 test ADA Payout)</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={
                                !chainIntegrated ||
                                Boolean(realModeBlockReason) ||
                                decisionTxPhase === "processing" ||
                                decisionTxPhase === "submitted"
                              }
                              onClick={() => handlePrepareDecision("REJECT")}
                            >
                              <FileWarning
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Reject Claim</span>
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {pendingDecisionType &&
                    activeAdjudicationClaim &&
                    chainIntegrated ? (
                      <div
                        role="region"
                        aria-label="Confirm claim decision"
                        className="space-y-3 rounded-xl border-2 border-[#0B192C] bg-slate-100 p-4 text-xs"
                      >
                        <p className="font-bold text-slate-900">
                          Confirm Inspector Decision:{" "}
                          {pendingDecisionType === "APPROVE"
                            ? `Approve Claim & Pay 25 ${isMockMode ? "Simulated " : ""}Test ADA to Buyer`
                            : "Reject Claim (No Buyer Payout)"}
                        </p>
                        {pendingDecisionType === "APPROVE" ? (
                          <p className="text-slate-700">
                            Approved payout marks the warranty{" "}
                            <strong>PAID</strong> without requiring a seller
                            signature.
                          </p>
                        ) : (
                          <p className="text-slate-700">
                            Rejecting marks this claim <strong>REJECTED</strong>{" "}
                            and returns the warranty to <strong>ACTIVE</strong>{" "}
                            with collateral preserved until expiry.
                          </p>
                        )}
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setPendingDecisionType(null)}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={
                              decisionTxPhase === "processing" ||
                              decisionTxPhase === "submitted"
                            }
                            onClick={handleConfirmDecision}
                          >
                            Confirm Decision
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </>
                )}

                <TxLifecyclePanel
                  operationName="Claim decision"
                  phase={decisionTxPhase}
                  txResult={decisionTxResult}
                  isMockRecord={isMockMode}
                  successMessage={
                    lastDecisionSummary?.decision === "APPROVE"
                      ? developerDetails
                        ? `Claim ${lastDecisionSummary.claimId} approved; 25 test ADA paid to buyer and warranty marked paid.`
                        : "Claim approved; 25 test ADA paid to buyer and warranty marked paid."
                      : lastDecisionSummary
                        ? developerDetails
                          ? `Claim ${lastDecisionSummary.claimId} rejected; warranty returned to active with collateral held until expiry.`
                          : "Claim rejected; warranty returned to active with collateral held until expiry."
                        : "Decision confirmed."
                  }
                  onRetry={
                    decisionTxPhase === "failed" && pendingDecisionType
                      ? () => handleConfirmDecision()
                      : undefined
                  }
                />

                {lastDecisionSummary?.decision === "APPROVE" ? (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 p-3.5 text-xs text-teal-950"
                  >
                    <div className="flex items-center gap-2">
                      <ShieldCheck
                        className="h-4 w-4 shrink-0 text-teal-700"
                        aria-hidden="true"
                      />
                      <span>
                        25 test ADA payout complete. Duplicate payouts are
                        blocked.
                      </span>
                    </div>
                    <CheckCircle2
                      className="h-4 w-4 text-teal-700"
                      aria-hidden="true"
                    />
                  </div>
                ) : null}
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>

      {/* CLAIM HISTORY */}
      <Card>
        <CardHeader
          title={`All Claims History (${claims.length})`}
          subtitle="Public claim status records only; private fault descriptions are omitted."
        />
        <CardBody className="space-y-3">
          {!chainIntegrated ? (
            <p className="text-xs text-slate-600">
              Blockchain settlement is not connected yet.
            </p>
          ) : (
            claims.map((claim) => (
              <div
                key={claim.claimId}
                className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-xs font-semibold text-slate-900 ${
                        developerDetails ? "font-mono" : ""
                      }`}
                    >
                      {formatClaimLabel(
                        claim,
                        warranties,
                        devices,
                        developerDetails
                      )}
                    </span>
                    <ClaimStatusBadge status={claim.status} />
                    {claim.simulated ? <SimulatedBadge /> : null}
                  </div>
                  <p className="text-xs text-slate-600">
                    Opened: {formatUtcDateTime(claim.openedAt)} • Deadline:{" "}
                    {formatUtcDateTime(claim.resolutionDeadlineMs)}
                  </p>
                  {developerDetails ? (
                    <p className="font-mono text-[11px] break-all text-slate-500">
                      Evidence: {claim.evidenceId} • Decision Tx:{" "}
                      {claim.decisionTxHash ?? "Pending decision"}
                    </p>
                  ) : null}
                  {claim.decisionNote ? (
                    <p className="text-xs font-medium text-slate-800">
                      {formatDisplayText(claim.decisionNote, developerDetails)}
                    </p>
                  ) : null}
                </div>
                <Link
                  href={`/warranty/${claim.warrantyId}`}
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                >
                  <span>View Warranty</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            ))
          )}
          {resolvedClaims.length > 0 ? (
            <p className="text-[11px] text-slate-500">
              Resolved claims ({resolvedClaims.length}) cannot be decided again.
            </p>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
