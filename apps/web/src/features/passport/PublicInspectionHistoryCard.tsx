"use client";

import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Loader2,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import {
  FindingStatusBadge,
  SimulatedBadge,
} from "@/components/ui/StatusBadge";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import { getHttpEvidenceApiClient } from "@/lib/adapters";
import {
  formatCheckLabel,
  formatLimitationLabel,
  mapPublicVerificationStatusToMessage,
  type PublicPassportInspectionDto,
  type PublicVerificationStatus,
  type SignedInspectionEnvelopeDto,
} from "@/lib/adapters/evidence-dto";
import { formatUtcDateTime, shortenHex } from "@/lib/format";
import type { FindingStatus } from "@/types/shared.temp";

interface PublicInspectionHistoryCardProps {
  passportId: string;
  entry: PublicPassportInspectionDto;
  onPassportRefresh?: () => Promise<void> | void;
}

type RecheckState =
  | { status: "idle" }
  | { status: "checking" }
  | {
      status: "verified_envelope";
      verificationStatus: PublicVerificationStatus;
      verified: boolean;
      reason: string;
      envelope: SignedInspectionEnvelopeDto;
    }
  | {
      status: "refreshed_passport";
      verificationStatus: PublicVerificationStatus;
      reason: string;
    }
  | { status: "error"; message: string };

function mapIdentityToFindingStatus(
  identity: PublicPassportInspectionDto["findings"]["identity"]
): FindingStatus {
  switch (identity) {
    case "CONSISTENT":
      return "supported";
    case "CONFLICT":
      return "disputed";
    case "INCONCLUSIVE":
      return "unknown";
  }
}

function VerificationPill({
  status,
}: {
  status: PublicVerificationStatus;
}) {
  const isVerified = status === "VERIFIED";
  const cls = isVerified
    ? "border-teal-200 bg-teal-50 text-teal-900"
    : "border-red-200 bg-red-50 text-red-900";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}
    >
      {isVerified ? (
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
      ) : (
        <XCircle className="h-3 w-3" aria-hidden="true" />
      )}
      <span>{status}</span>
    </span>
  );
}

export function PublicInspectionHistoryCard({
  passportId,
  entry,
  onPassportRefresh,
}: PublicInspectionHistoryCardProps) {
  const { developerDetails } = useUiPreferences();
  const [recheck, setRecheck] = useState<RecheckState>({ status: "idle" });

  const handleRecheckVerification = useCallback(async () => {
    if (recheck.status === "checking") return;
    setRecheck({ status: "checking" });

    try {
      const client = getHttpEvidenceApiClient();
      const envelope = await client.getSignedInspection(entry.evidenceId);
      if (envelope) {
        const result = await client.verifyPublicInspection(envelope);
        setRecheck({
          status: "verified_envelope",
          verificationStatus: result.verificationStatus,
          verified: result.verified,
          reason: result.reason,
          envelope,
        });
        return;
      }

      if (onPassportRefresh) {
        await onPassportRefresh();
      }
      setRecheck({
        status: "refreshed_passport",
        verificationStatus: entry.verificationStatus,
        reason:
          "Issued with the demo bench signer; signature trust status was refreshed directly from persistent passport history.",
      });
    } catch (err) {
      setRecheck({
        status: "error",
        message:
          err instanceof Error
            ? err.message
            : "Evidence verification unavailable.",
      });
    }
  }, [entry.evidenceId, entry.verificationStatus, onPassportRefresh, recheck.status]);

  const activeVerificationStatus =
    recheck.status === "verified_envelope" ||
    recheck.status === "refreshed_passport"
      ? recheck.verificationStatus
      : entry.verificationStatus;

  const isRevoked = activeVerificationStatus === "REVOKED_KEY";
  const isUntrusted = activeVerificationStatus !== "VERIFIED";

  return (
    <Card>
      <CardHeader
        title={entry.issuerLabel}
        subtitle={
          developerDetails
            ? `Evidence ${entry.evidenceId} • Passport ${passportId}`
            : `Inspection observed ${formatUtcDateTime(entry.observedAtMs)}`
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <VerificationPill status={activeVerificationStatus} />
            <SimulatedBadge />
          </div>
        }
      />
      <CardBody className="space-y-4">
        {isRevoked ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-950"
          >
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-red-900">
                Revoked Inspector Key ({activeVerificationStatus})
              </p>
              <p className="mt-0.5 text-red-900">
                This report remains visible for audit transparency, but the
                issuing inspector key has been revoked and should no longer be
                trusted.
              </p>
            </div>
          </div>
        ) : isUntrusted ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-amber-900">
                Verification Warning ({activeVerificationStatus})
              </p>
              <p className="mt-0.5 text-amber-900">
                {mapPublicVerificationStatusToMessage(activeVerificationStatus)}
              </p>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <UserCheck
              className="h-3.5 w-3.5 text-slate-500"
              aria-hidden="true"
            />
            <span>
              Inspector:{" "}
              <strong className="text-slate-900">{entry.issuerLabel}</strong>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar
              className="h-3.5 w-3.5 text-slate-500"
              aria-hidden="true"
            />
            <span>Observed: {formatUtcDateTime(entry.observedAtMs)}</span>
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">
                Observed Hardware Identity
              </span>
              <FindingStatusBadge
                status={mapIdentityToFindingStatus(entry.findings.identity)}
              />
            </div>
            <p className="mt-1 text-xs text-slate-700">
              Recorded identity finding:{" "}
              <strong className="font-semibold text-slate-900">
                {entry.findings.identity}
              </strong>
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">
                Reported Physical Condition
              </span>
              <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                {entry.findings.condition}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-700">
              Recorded condition tier:{" "}
              <strong className="font-semibold text-slate-900">
                {entry.findings.condition}
              </strong>
            </p>
          </div>
        </div>

        <div className="space-y-2 text-xs">
          <p className="font-semibold text-slate-900">Recorded Checks</p>
          {entry.findings.checks.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {entry.findings.checks.map((chk) => (
                <li
                  key={chk}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                >
                  {formatCheckLabel(chk)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-600">
              No individual bench checklist items were specified in this public
              summary.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
          <p className="font-semibold text-amber-900">Inspection Limitations</p>
          {entry.findings.limitations.length > 0 ? (
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {entry.findings.limitations.map((lim) => (
                <li key={lim}>{formatLimitationLabel(lim)}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1">
              Public summary excludes private inspector notes and does not certify
              legal import status or physical authenticity.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={recheck.status === "checking"}
            onClick={() => void handleRecheckVerification()}
          >
            {recheck.status === "checking" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {recheck.status === "checking"
                ? "Verifying..."
                : "Re-verify Evidence Integrity"}
            </span>
          </Button>
          <span className="text-[11px] text-slate-600">
            Evidence ID: <code className="font-mono">{entry.evidenceId}</code>
          </span>
        </div>

        {recheck.status === "verified_envelope" ? (
          <div
            role="status"
            className={`rounded-lg border p-3 text-xs ${
              recheck.verified
                ? "border-teal-200 bg-teal-50 text-teal-950"
                : "border-red-200 bg-red-50 text-red-950"
            }`}
          >
            <p className="font-semibold">
              {recheck.verificationStatus}: {recheck.reason}
            </p>
            <p className="mt-1 text-[11px] opacity-85">
              A verified inspection signature confirms report integrity and issuer
              key status in this simulated environment—it never proves physical
              authenticity or legal compliance.
            </p>
          </div>
        ) : recheck.status === "refreshed_passport" ? (
          <div
            role="status"
            className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800"
          >
            <p className="font-semibold">
              Passport history status: {recheck.verificationStatus}
            </p>
            <p className="mt-1 text-[11px] text-slate-600">{recheck.reason}</p>
          </div>
        ) : recheck.status === "error" ? (
          <div
            role="alert"
            className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
          >
            {recheck.message}
          </div>
        ) : null}

        {developerDetails ? (
          <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
            <summary className="flex cursor-pointer items-center justify-between font-semibold text-slate-800">
              <span>Technical Public Evidence Identifiers</span>
              <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
            </summary>
            <dl className="mt-2.5 grid gap-2 text-[11px] text-slate-700 sm:grid-cols-2">
              <div>
                <dt className="font-semibold text-slate-500">Evidence ID</dt>
                <dd className="font-mono break-all">{entry.evidenceId}</dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-500">
                  Verification Status
                </dt>
                <dd className="font-mono">{activeVerificationStatus}</dd>
              </div>
              {recheck.status === "verified_envelope" ? (
                <>
                  <div>
                    <dt className="font-semibold text-slate-500">Issuer UUID</dt>
                    <dd className="font-mono break-all">
                      {recheck.envelope.payload.issuerId}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-slate-500">Key ID</dt>
                    <dd className="font-mono break-all">
                      {recheck.envelope.payload.keyId}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-semibold text-slate-500">
                      Evidence Hash
                    </dt>
                    <dd className="font-mono break-all">
                      {shortenHex(recheck.envelope.evidenceHash, 16, 12)}
                    </dd>
                  </div>
                </>
              ) : null}
            </dl>
          </details>
        ) : null}
      </CardBody>
    </Card>
  );
}
