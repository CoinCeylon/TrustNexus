"use client";

import {
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  Loader2,
  Lock,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import { formatUtcDateTime, shortenHex } from "@/lib/format";
import {
  fetchMidnightBatteryStatus,
  MIDNIGHT_BATTERY_POLICY_HASH,
  MIDNIGHT_BATTERY_THRESHOLD,
  type MidnightBatteryVerificationResult,
  type MidnightInfrastructureStatusDto,
  verifyMidnightBatteryOnServer,
} from "@/lib/privacy/client";

interface MidnightBatteryVerificationCardProps {
  deviceId: string;
  inspections?: ReadonlyArray<{ evidenceId: string; label: string }>;
}

export function MidnightBatteryVerificationCard({
  deviceId,
  inspections = [],
}: MidnightBatteryVerificationCardProps) {
  const { developerDetails } = useUiPreferences();

  const [infraStatus, setInfraStatus] =
    useState<MidnightInfrastructureStatusDto | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [contractAddress, setContractAddress] = useState("");
  const [evidenceId, setEvidenceId] = useState(inspections[0]?.evidenceId ?? "");
  const [txId, setTxId] = useState("");
  const [policyHash, setPolicyHash] = useState(MIDNIGHT_BATTERY_POLICY_HASH);
  const [expectedCommitment, setExpectedCommitment] = useState("");

  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] =
    useState<MidnightBatteryVerificationResult | null>(null);

  const [statusReloadSeq, setStatusReloadSeq] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function syncStatus() {
      try {
        const status = await fetchMidnightBatteryStatus();
        if (cancelled) return;
        setInfraStatus(status);
        setStatusError(null);
        const matching = status.trustedDeployments.find(
          (d) => d.deviceId === deviceId
        );
        if (matching) {
          setContractAddress((prev) => prev || matching.contractAddress);
          if (matching.evidenceId) {
            setEvidenceId((prev) => prev || matching.evidenceId || "");
          }
        }
      } catch (err) {
        if (!cancelled) {
          setStatusError(
            err instanceof Error
              ? err.message
              : "Unable to query Midnight verifier status."
          );
        }
      } finally {
        if (!cancelled) {
          setStatusLoading(false);
        }
      }
    }
    void syncStatus();
    return () => {
      cancelled = true;
    };
  }, [deviceId, statusReloadSeq]);

  const handleRetryStatus = useCallback(() => {
    setStatusLoading(true);
    setStatusError(null);
    setStatusReloadSeq((s) => s + 1);
  }, []);

  async function handleVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (verifying) return;

    const trimmedContract = contractAddress.trim();
    const trimmedTxId = txId.trim();
    if (!trimmedContract || !trimmedTxId) {
      setVerifyResult(null);
      setVerifyError(
        "Enter both a Midnight contract address (64 hex chars) and a Midnight proof transaction ID (66 hex chars)."
      );
      return;
    }

    setVerifying(true);
    setVerifyError(null);
    setVerifyResult(null);

    try {
      const result = await verifyMidnightBatteryOnServer({
        deviceId,
        evidenceId: evidenceId.trim() || undefined,
        contractAddress: trimmedContract,
        txId: trimmedTxId,
        policyHash: policyHash.trim(),
        expectedCommitment: expectedCommitment.trim() || undefined,
      });
      setVerifyResult(result);
    } catch (err) {
      setVerifyError(
        err instanceof Error
          ? err.message
          : "Midnight proof verification request failed."
      );
    } finally {
      setVerifying(false);
    }
  }

  const deviceDeployments = (infraStatus?.trustedDeployments ?? []).filter(
    (d) => !d.deviceId || d.deviceId === deviceId
  );

  const headerPill =
    verifyResult?.outcome === "verified" ? (
      <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Verified on Midnight</span>
      </span>
    ) : verifyResult?.outcome === "rejected" ? (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-900">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Proof Rejected</span>
      </span>
    ) : verifyResult?.outcome === "unavailable" ||
      infraStatus?.status === "unavailable" ? (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Verifier Unavailable</span>
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        <span>ZK Threshold: {MIDNIGHT_BATTERY_THRESHOLD}</span>
      </span>
    );

  return (
    <Card>
      <CardHeader
        title="Midnight Battery Eligibility Verification"
        subtitle={`Zero-knowledge threshold verification (${MIDNIGHT_BATTERY_THRESHOLD} battery health) without disclosing the private reading or 32-byte salt.`}
        action={headerPill}
      />
      <CardBody className="space-y-4">
        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="flex items-center gap-1.5 font-semibold text-slate-900">
              <BatteryCharging
                className="h-4 w-4 text-[#1D4ED8]"
                aria-hidden="true"
              />
              <span>Eligibility Policy Threshold</span>
            </p>
            <p className="mt-1 text-slate-700">
              Confirms committed battery reading is within{" "}
              <strong className="text-slate-900">
                {MIDNIGHT_BATTERY_THRESHOLD}
              </strong>{" "}
              under policy hash{" "}
              <code
                className="font-mono text-[11px]"
                title={MIDNIGHT_BATTERY_POLICY_HASH}
              >
                {shortenHex(MIDNIGHT_BATTERY_POLICY_HASH, 10, 8)}
              </code>
              .
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="flex items-center gap-1.5 font-semibold text-slate-900">
              <ShieldCheck
                className="h-4 w-4 text-teal-700"
                aria-hidden="true"
              />
              <span>Server-Enforced Privacy &amp; Trust</span>
            </p>
            <p className="mt-1 text-slate-700">
              Private battery readings, salts, witnesses, and wallet secrets
              stay off the buyer passport. Expected commitments and trusted
              inspector deployments are resolved strictly on the server.
            </p>
          </div>
        </div>

        {statusLoading ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700"
          >
            <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" aria-hidden="true" />
            <span>Checking Midnight privacy verifier status...</span>
          </div>
        ) : statusError ? (
          <ErrorState
            title="Midnight Status Check Failed"
            message={statusError}
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRetryStatus}
              >
                Retry Status Check
              </Button>
            }
          />
        ) : infraStatus && infraStatus.status === "unavailable" ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold text-amber-900">
                Midnight Verification Infrastructure Unavailable
              </p>
              <p>{infraStatus.reason}</p>
              <p className="text-[11px] text-amber-900/90">
                Verification checks still validate proof format, policy hash,
                and server trust boundaries, and will report unavailable when
                on-chain Compact artifacts or the Midnight public indexer cannot
                be reached.
              </p>
            </div>
          </div>
        ) : infraStatus ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs text-teal-950"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Midnight Verifier Configured ({infraStatus.trustedDeploymentsCount}{" "}
                trusted deployment
                {infraStatus.trustedDeploymentsCount === 1 ? "" : "s"})
              </p>
              <p className="mt-0.5 text-[11px] text-teal-900">
                Public indexer: <code className="font-mono">{infraStatus.indexerSummary}</code>
              </p>
            </div>
          </div>
        ) : null}

        {deviceDeployments.length > 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
            <p className="font-semibold text-slate-900">
              Server-Trusted Inspector Deployments
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {deviceDeployments.map((dep) => (
                <button
                  key={dep.contractAddress}
                  type="button"
                  onClick={() => {
                    setContractAddress(dep.contractAddress);
                    if (dep.evidenceId) {
                      setEvidenceId(dep.evidenceId);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-800 hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                >
                  <span>
                    {dep.inspectorLabel ? `${dep.inspectorLabel}: ` : ""}
                    {shortenHex(dep.contractAddress, 10, 8)}
                    {dep.evidenceId ? ` (${dep.evidenceId})` : ""}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <form onSubmit={handleVerify} noValidate className="space-y-3">
          {inspections.length > 0 ? (
            <div>
              <label
                htmlFor="midnight-evidence-id"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Bound Inspection Report
              </label>
              <select
                id="midnight-evidence-id"
                value={evidenceId}
                onChange={(e) => setEvidenceId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              >
                <option value="">No specific report selected</option>
                {inspections.map((insp) => (
                  <option key={insp.evidenceId} value={insp.evidenceId}>
                    {insp.label} ({insp.evidenceId})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="midnight-contract-address"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Midnight Contract Address (64 hex)
              </label>
              <input
                id="midnight-contract-address"
                type="text"
                autoComplete="off"
                value={contractAddress}
                onChange={(e) => setContractAddress(e.target.value)}
                placeholder="64-character lowercase hex contract address"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              />
            </div>

            <div>
              <label
                htmlFor="midnight-tx-id"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Midnight Proof Transaction ID (66 hex)
              </label>
              <input
                id="midnight-tx-id"
                type="text"
                autoComplete="off"
                value={txId}
                onChange={(e) => setTxId(e.target.value)}
                placeholder="66-character lowercase hex txId (with leading type byte)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              />
            </div>
          </div>

          <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
            <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-slate-800">
              <span>Policy Hash &amp; Optional Commitment Cross-Check</span>
              <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
            </summary>
            <div className="mt-3 grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="midnight-policy-hash"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Policy Hash (64 hex)
                </label>
                <input
                  id="midnight-policy-hash"
                  type="text"
                  autoComplete="off"
                  value={policyHash}
                  onChange={(e) => setPolicyHash(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-[11px] text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                />
              </div>
              <div>
                <label
                  htmlFor="midnight-expected-commitment"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Optional Commitment Cross-Check (64 hex)
                </label>
                <input
                  id="midnight-expected-commitment"
                  type="text"
                  autoComplete="off"
                  value={expectedCommitment}
                  onChange={(e) => setExpectedCommitment(e.target.value)}
                  placeholder="Optional; server resolves authoritative commitment"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-[11px] text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                />
              </div>
            </div>
          </details>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" variant="primary" size="sm" disabled={verifying}>
              {verifying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {verifying
                  ? "Verifying on Midnight..."
                  : "Verify Battery Eligibility Proof"}
              </span>
            </Button>

            <span className="text-[11px] text-slate-500">
              Independent of Member 2 inspection signatures and Cardano escrow.
            </span>
          </div>
        </form>

        {verifyError ? (
          <ErrorState
            title="Midnight Verification Request Error"
            message={verifyError}
          />
        ) : null}

        {verifyResult ? (
          <div
            role={verifyResult.outcome === "rejected" ? "alert" : "status"}
            className={`rounded-xl border p-4 text-xs ${
              verifyResult.outcome === "verified"
                ? "border-teal-300 bg-teal-50 text-teal-950"
                : verifyResult.outcome === "rejected"
                  ? "border-red-300 bg-red-50 text-red-950"
                  : "border-amber-300 bg-amber-50 text-amber-950"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {verifyResult.outcome === "verified" ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
                  aria-hidden="true"
                />
              ) : verifyResult.outcome === "rejected" ? (
                <XCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                  aria-hidden="true"
                />
              ) : (
                <HelpCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold">{verifyResult.label}</p>
                  <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                    {verifyResult.code}
                  </span>
                </div>
                <p>{verifyResult.message}</p>
                <p className="text-[11px] opacity-85">
                  Checked: {formatUtcDateTime(verifyResult.checkedAtMs)} • Policy
                  threshold: {verifyResult.threshold}
                  {verifyResult.inspectorLabel
                    ? ` • Trusted inspector: ${verifyResult.inspectorLabel}`
                    : ""}
                </p>
                {developerDetails && verifyResult.contractAddress ? (
                  <p className="font-mono text-[11px] break-all opacity-85">
                    Contract: {verifyResult.contractAddress}
                    {verifyResult.txId ? ` • Tx: ${verifyResult.txId}` : ""}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
