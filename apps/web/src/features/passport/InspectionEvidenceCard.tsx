"use client";

import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  HelpCircle,
  Loader2,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import {
  FindingStatusBadge,
  SimulatedBadge,
} from "@/components/ui/StatusBadge";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import {
  getEvidenceApiClient,
  type VerifyEvidenceResult,
} from "@/lib/adapters";
import {
  formatDisplayText,
  formatUtcDateTime,
  shortenHex,
} from "@/lib/format";
import type { InspectionEvidence } from "@/types/shared.temp";

interface InspectionEvidenceCardProps {
  evidence: InspectionEvidence;
  isMockMode: boolean;
}

export function InspectionEvidenceCard({
  evidence,
  isMockMode,
}: InspectionEvidenceCardProps) {
  const { developerDetails } = useUiPreferences();
  const [verifyResult, setVerifyResult] = useState<VerifyEvidenceResult | null>(
    null
  );
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  async function handleVerify(simulateOutcome?: "pass" | "fail" | "unavailable") {
    if (isVerifying) return;
    setIsVerifying(true);
    setVerifyError(null);
    try {
      const service = getEvidenceApiClient();
      const result = await service.verifyEvidence({
        evidenceId: evidence.evidenceId,
        expectedCommitment: evidence.commitment,
        simulateOutcome: isMockMode ? simulateOutcome : undefined,
      });
      setVerifyResult(result);
    } catch (err) {
      setVerifyResult(null);
      setVerifyError(
        err instanceof Error
          ? `Evidence verification unavailable. (${err.message})`
          : "Evidence verification unavailable."
      );
    } finally {
      setIsVerifying(false);
    }
  }

  return (
    <Card>
      <CardHeader
        title={formatDisplayText(
          evidence.issuerLabel ?? evidence.issuerId,
          developerDetails
        )}
        subtitle={
          developerDetails
            ? `Report ${evidence.evidenceId} • Passport ${evidence.deviceId}`
            : `Inspection report issued ${formatUtcDateTime(evidence.issuedAt)}`
        }
        action={isMockMode || evidence.simulated ? <SimulatedBadge /> : undefined}
      />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <UserCheck
              className="h-3.5 w-3.5 text-slate-500"
              aria-hidden="true"
            />
            {developerDetails ? (
              <>
                Issuer: <code className="font-mono">{evidence.issuerId}</code>
              </>
            ) : (
              <span>
                Inspector:{" "}
                {formatDisplayText(
                  evidence.issuerLabel ?? evidence.issuerId,
                  false
                )}
              </span>
            )}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar
              className="h-3.5 w-3.5 text-slate-500"
              aria-hidden="true"
            />
            Issued: {formatUtcDateTime(evidence.issuedAt)}
          </span>
          {developerDetails ? (
            <span className="inline-flex items-center gap-1.5">
              <FileCheck2
                className="h-3.5 w-3.5 text-slate-500"
                aria-hidden="true"
              />
              Commitment:{" "}
              <code className="font-mono" title={evidence.commitment}>
                {shortenHex(evidence.commitment)}
              </code>
            </span>
          ) : null}
        </div>

        {evidence.scope ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">
              Inspection Scope:
            </span>{" "}
            {formatDisplayText(evidence.scope, developerDetails)}
          </div>
        ) : null}

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Reported Findings
          </p>
          <ul className="space-y-2">
            {evidence.findings.map((finding, idx) => (
              <li
                key={`${finding.claimKey}-${idx}`}
                className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">
                    {formatDisplayText(finding.label, developerDetails)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {formatDisplayText(finding.detail, developerDetails)}
                  </p>
                  {finding.limitations ? (
                    <p className="mt-1 text-xs italic text-slate-500">
                      Limitation:{" "}
                      {formatDisplayText(finding.limitations, developerDetails)}
                    </p>
                  ) : null}
                </div>
                <div className="shrink-0">
                  <FindingStatusBadge status={finding.status} />
                </div>
              </li>
            ))}
          </ul>
        </div>

        {evidence.limitations && evidence.limitations.length > 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <p className="font-semibold text-slate-800">
              Scope &amp; Limitations
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {evidence.limitations.map((lim) => (
                <li key={lim}>{formatDisplayText(lim, developerDetails)}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                {isMockMode
                  ? "Simulated Report Integrity Check"
                  : "Evidence Integrity Verification"}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600">
                Checks report integrity separately from findings and physical
                device authenticity. Passing does not turn Disputed into
                Supported.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={isVerifying}
                onClick={() => handleVerify(isMockMode ? "pass" : undefined)}
              >
                {isVerifying ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {isMockMode
                    ? "Check Report Integrity (Simulated)"
                    : "Verify Evidence Integrity"}
                </span>
              </Button>
              {isMockMode && developerDetails ? (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isVerifying}
                    onClick={() => handleVerify("fail")}
                    title="Preview simulated integrity check failure"
                  >
                    Simulate Fail
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isVerifying}
                    onClick={() => handleVerify("unavailable")}
                    title="Preview simulated unavailable record result"
                  >
                    Simulate Unavailable
                  </Button>
                </>
              ) : null}
            </div>
          </div>

          {verifyError ? (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"
            >
              {verifyError}
            </div>
          ) : null}

          {verifyResult ? (
            <div
              role="status"
              className={`mt-3 rounded-lg border px-3 py-2.5 text-xs ${
                verifyResult.outcome === "passed"
                  ? "border-teal-200 bg-teal-50 text-teal-950"
                  : verifyResult.outcome === "failed"
                    ? "border-red-200 bg-red-50 text-red-950"
                    : "border-amber-200 bg-amber-50 text-amber-950"
              }`}
            >
              <div className="flex items-start gap-2">
                {verifyResult.outcome === "passed" ? (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
                    aria-hidden="true"
                  />
                ) : verifyResult.outcome === "failed" ? (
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
                <div className="space-y-1">
                  <p className="font-semibold">
                    {formatDisplayText(verifyResult.reason, developerDetails)}
                  </p>
                  <p className="text-[11px] opacity-85">
                    Checked{verifyResult.simulated ? " (Simulated)" : ""}:{" "}
                    {formatUtcDateTime(verifyResult.checkedAtMs)} • Finding,
                    identity, and compliance statuses remain independent.
                  </p>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {developerDetails ? (
          <details className="group rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
            <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-slate-700">
              <span>
                {isMockMode
                  ? "Technical Identifiers (Simulated — Non-Cryptographic)"
                  : "Technical Identifiers"}
              </span>
              <ChevronDown
                className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <dl className="mt-3 grid gap-2 border-t border-slate-100 pt-2.5 sm:grid-cols-2">
              <div>
                <dt className="font-medium text-slate-500">Evidence ID</dt>
                <dd className="font-mono break-all text-slate-900">
                  {evidence.evidenceId}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-slate-500">
                  Key ID &amp; Schema Version
                </dt>
                <dd className="font-mono text-slate-900">
                  {evidence.keyId} ({evidence.schemaVersion})
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="font-medium text-slate-500">
                  Evidence Commitment (64-char hex)
                </dt>
                <dd className="font-mono break-all text-slate-900">
                  {evidence.commitment}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="font-medium text-slate-500">
                  {isMockMode
                    ? "Simulated Signature (placeholder — not cryptographically valid)"
                    : "Issuer Signature"}
                </dt>
                <dd className="font-mono break-all text-slate-900">
                  {evidence.signature}
                </dd>
              </div>
            </dl>
          </details>
        ) : null}
      </CardBody>
    </Card>
  );
}
