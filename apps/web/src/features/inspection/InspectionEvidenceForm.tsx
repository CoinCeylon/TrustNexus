"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { useRef, useState } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  FindingStatusBadge,
  SimulatedBadge,
} from "@/components/ui/StatusBadge";
import {
  type FindingDraft,
  type InspectionFormErrors,
  toInspectionFindings,
  validateInspectionForm,
} from "@/features/inspection/validation";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import { getEvidenceApiClient } from "@/lib/adapters";
import {
  formatDisplayModel,
  formatUtcDateTime,
  shortenHex,
} from "@/lib/format";
import type {
  DevicePassport,
  FindingStatus,
  InspectionEvidence,
} from "@/types/shared.temp";

interface ExampleCategoryPreset {
  claimKey: string;
  label: string;
}

const EXAMPLE_FINDING_PRESETS: readonly ExampleCategoryPreset[] = [
  {
    claimKey: "observed_hardware_identity",
    label: "Observed hardware identity",
  },
  { claimKey: "physical_condition", label: "Physical condition" },
  { claimKey: "functional_test", label: "Functional test" },
  { claimKey: "battery_condition", label: "Battery condition" },
  {
    claimKey: "import_documentation_evidence",
    label: "Import documentation evidence",
  },
];

function createEmptyFinding(seedIndex: number): FindingDraft {
  return {
    id: `draft-${seedIndex}`,
    claimKey: "",
    label: "",
    status: "supported",
    detail: "",
    limitations: "",
  };
}

interface InspectionEvidenceFormProps {
  selectedDevice: DevicePassport | null;
  onSubmitted: (evidence: InspectionEvidence) => void;
  isMockMode: boolean;
}

export function InspectionEvidenceForm({
  selectedDevice,
  onSubmitted,
  isMockMode,
}: InspectionEvidenceFormProps) {
  const { developerDetails } = useUiPreferences();
  const [issuerId, setIssuerId] = useState("issuer-sim-colombo-bench-01");
  const [scope, setScope] = useState("");
  const [findings, setFindings] = useState<FindingDraft[]>([
    {
      id: "draft-1",
      claimKey: "observed_hardware_identity",
      label: "Observed hardware identity",
      status: "supported",
      detail: "",
      limitations: "",
    },
  ]);
  const [limitationsText, setLimitationsText] = useState(
    "Reflects observed bench condition only; does not constitute a universal authenticity guarantee."
  );
  const [simulateError, setSimulateError] = useState(false);

  const [errors, setErrors] = useState<InspectionFormErrors>({
    findingsByIndex: {},
  });
  const [isReviewing, setIsReviewing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] =
    useState<InspectionEvidence | null>(null);

  const nextDraftSeqRef = useRef(2);
  const submittingRef = useRef(false);

  function addFinding(preset?: ExampleCategoryPreset) {
    if (findings.length >= 10) return;
    const seq = nextDraftSeqRef.current;
    nextDraftSeqRef.current += 1;
    setFindings((prev) => [
      ...prev,
      {
        id: `draft-${seq}`,
        claimKey: preset?.claimKey ?? "",
        label: preset?.label ?? "",
        status: "supported",
        detail: "",
        limitations: "",
      },
    ]);
    setIsReviewing(false);
  }

  function removeFinding(index: number) {
    setFindings((prev) => prev.filter((_, i) => i !== index));
    setIsReviewing(false);
  }

  function updateFinding(index: number, patch: Partial<FindingDraft>) {
    setFindings((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
    );
    setIsReviewing(false);
  }

  function handleReviewStep(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setSubmittedRecord(null);

    const result = validateInspectionForm({
      deviceId: selectedDevice?.deviceId ?? "",
      issuerId,
      scope,
      findings,
      limitationsText,
    });
    setErrors(result.errors);
    if (!result.valid) {
      setIsReviewing(false);
      return;
    }
    setIsReviewing(true);
  }

  async function handleConfirmSubmit() {
    if (submittingRef.current || isSubmitting || !selectedDevice) return;

    const result = validateInspectionForm({
      deviceId: selectedDevice.deviceId,
      issuerId,
      scope,
      findings,
      limitationsText,
    });
    setErrors(result.errors);
    if (!result.valid) {
      setIsReviewing(false);
      return;
    }

    const parsedLimitations = limitationsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const service = getEvidenceApiClient();
      const created = await service.createInspection({
        deviceId: selectedDevice.deviceId,
        issuerId: issuerId.trim(),
        scope: scope.trim(),
        findings: toInspectionFindings(findings),
        limitations:
          parsedLimitations.length > 0 ? parsedLimitations : undefined,
        simulateError: isMockMode ? simulateError : undefined,
      });
      setSubmittedRecord(created);
      setIsReviewing(false);
      onSubmitted(created);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Inspection submission failed. Your form entries were preserved."
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  function handleStartAnother() {
    setSubmittedRecord(null);
    setSubmitError(null);
    setScope("");
    setFindings([createEmptyFinding(nextDraftSeqRef.current++)]);
    setIsReviewing(false);
  }

  return (
    <Card>
      <CardHeader
        title="2. Add findings &amp; 3. Publish evidence"
        subtitle="Record structured findings for the selected device, review them, and publish the report."
        action={isMockMode ? <SimulatedBadge /> : undefined}
      />
      <CardBody className="space-y-5">
        {submittedRecord ? (
          <div
            role="status"
            className="space-y-4 rounded-xl border border-teal-200 bg-teal-50 p-5 text-teal-950"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-teal-700"
                aria-hidden="true"
              />
              <div className="space-y-1 text-sm">
                <p className="font-bold text-teal-900">
                  Inspection Evidence Published
                </p>
                <p className="text-xs text-teal-900">
                  {developerDetails ? (
                    <>
                      Report ID:{" "}
                      <code className="font-mono font-semibold">
                        {submittedRecord.evidenceId}
                      </code>{" "}
                      •{" "}
                    </>
                  ) : null}
                  Issued: {formatUtcDateTime(submittedRecord.issuedAt)}
                </p>
                {developerDetails ? (
                  <p className="text-xs text-teal-800">
                    Commitment:{" "}
                    <code className="font-mono">
                      {shortenHex(submittedRecord.commitment)}
                    </code>
                  </p>
                ) : null}
                <p className="text-xs text-teal-800">
                  The report is now visible on the buyer&apos;s device passport.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <LinkButton
                href={`/passport/${submittedRecord.deviceId}`}
                variant="primary"
                size="sm"
              >
                View Device Passport
              </LinkButton>
              <Button
                variant="outline"
                size="sm"
                onClick={handleStartAnother}
              >
                Submit Another Inspection
              </Button>
            </div>
          </div>
        ) : null}

        <form onSubmit={handleReviewStep} noValidate className="space-y-5">
          {errors.deviceId ? (
            <ErrorState
              title="Device Selection Required"
              message={errors.deviceId}
            />
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="insp-device-id"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Selected Device
              </label>
              <input
                id="insp-device-id"
                type="text"
                readOnly
                value={
                  selectedDevice
                    ? developerDetails
                      ? `${selectedDevice.model} (${selectedDevice.deviceId})`
                      : formatDisplayModel(selectedDevice.model, false)
                    : "None selected"
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700"
              />
            </div>

            <div>
              <label
                htmlFor="insp-issuer-id"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Inspector / Issuer Identifier (Required)
              </label>
              <input
                id="insp-issuer-id"
                type="text"
                value={issuerId}
                onChange={(e) => {
                  setIssuerId(e.target.value);
                  setIsReviewing(false);
                }}
                placeholder="e.g. issuer-sim-colombo-bench-01"
                aria-invalid={Boolean(errors.issuerId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              />
              {errors.issuerId ? (
                <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                  {errors.issuerId}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-500">
                  No private keys or seed phrases are ever requested here.
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="insp-scope"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Inspection Scope (Required, 10–400 characters)
            </label>
            <textarea
              id="insp-scope"
              rows={2}
              value={scope}
              onChange={(e) => {
                setScope(e.target.value);
                setIsReviewing(false);
              }}
              placeholder="Describe what was inspected (e.g. Pre-sale bench diagnostics covering display, battery health, and presented packaging)."
              aria-invalid={Boolean(errors.scope)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            />
            {errors.scope ? (
              <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                {errors.scope}
              </p>
            ) : null}
          </div>

          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Inspection Findings ({findings.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Add one or more findings labeled Supported, Disputed, or
                  Unknown.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={findings.length >= 10}
                onClick={() => addFinding()}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Blank Finding</span>
              </Button>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Quick-Add Inspection Categories
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXAMPLE_FINDING_PRESETS.map((preset) => (
                  <button
                    key={preset.claimKey}
                    type="button"
                    disabled={findings.length >= 10}
                    onClick={() => addFinding(preset)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {errors.findingsRoot ? (
              <p role="alert" className="text-xs font-medium text-red-700">
                {errors.findingsRoot}
              </p>
            ) : null}

            <div className="space-y-3">
              {findings.map((finding, index) => {
                const fErr = errors.findingsByIndex[index] ?? {};
                return (
                  <div
                    key={finding.id}
                    className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Finding #{index + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFinding(index)}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                        aria-label={`Remove finding ${index + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>

                    <div
                      className={`grid gap-3 ${
                        developerDetails ? "sm:grid-cols-3" : "sm:grid-cols-2"
                      }`}
                    >
                      <div>
                        <label
                          htmlFor={`finding-label-${index}`}
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Finding Label (Required)
                        </label>
                        <input
                          id={`finding-label-${index}`}
                          type="text"
                          value={finding.label}
                          onChange={(e) => {
                            const nextLabel = e.target.value;
                            const autoKey = nextLabel
                              .toLowerCase()
                              .replace(/[^a-z0-9]+/g, "_")
                              .replace(/^_|_$/g, "")
                              .slice(0, 40);
                            updateFinding(index, {
                              label: nextLabel,
                              claimKey:
                                !developerDetails || !finding.claimKey
                                  ? autoKey || finding.claimKey
                                  : finding.claimKey,
                            });
                          }}
                          placeholder="e.g. Battery condition"
                          aria-invalid={Boolean(fErr.label)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                        />
                        {fErr.label ? (
                          <p role="alert" className="mt-1 text-xs text-red-700">
                            {fErr.label}
                          </p>
                        ) : null}
                      </div>

                      {developerDetails ? (
                        <div>
                          <label
                            htmlFor={`finding-key-${index}`}
                            className="mb-1 block text-xs font-semibold text-slate-700"
                          >
                            Category Key (Required)
                          </label>
                          <input
                            id={`finding-key-${index}`}
                            type="text"
                            value={finding.claimKey}
                            onChange={(e) =>
                              updateFinding(index, { claimKey: e.target.value })
                            }
                            placeholder="e.g. battery_condition"
                            aria-invalid={Boolean(fErr.claimKey)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                          />
                          {fErr.claimKey ? (
                            <p role="alert" className="mt-1 text-xs text-red-700">
                              {fErr.claimKey}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      <div>
                        <label
                          htmlFor={`finding-status-${index}`}
                          className="mb-1 block text-xs font-semibold text-slate-700"
                        >
                          Finding Status (Required)
                        </label>
                        <select
                          id={`finding-status-${index}`}
                          value={finding.status}
                          onChange={(e) =>
                            updateFinding(index, {
                              status: e.target.value as FindingStatus,
                            })
                          }
                          aria-invalid={Boolean(fErr.status)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                        >
                          <option value="supported">Supported</option>
                          <option value="disputed">Disputed</option>
                          <option value="unknown">Unknown</option>
                        </select>
                        {fErr.status ? (
                          <p role="alert" className="mt-1 text-xs text-red-700">
                            {fErr.status}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`finding-detail-${index}`}
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Finding Details (Required, 5–500 characters)
                      </label>
                      <textarea
                        id={`finding-detail-${index}`}
                        rows={2}
                        value={finding.detail}
                        onChange={(e) =>
                          updateFinding(index, { detail: e.target.value })
                        }
                        placeholder="Describe observed measurements or discrepancies without raw IMEIs or personal details."
                        aria-invalid={Boolean(fErr.detail)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                      />
                      {fErr.detail ? (
                        <p role="alert" className="mt-1 text-xs text-red-700">
                          {fErr.detail}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor={`finding-limitation-${index}`}
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Finding-Specific Limitation (Optional)
                      </label>
                      <input
                        id={`finding-limitation-${index}`}
                        type="text"
                        value={finding.limitations}
                        onChange={(e) =>
                          updateFinding(index, { limitations: e.target.value })
                        }
                        placeholder="e.g. Visual inspection only; internal seal not opened."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                      />
                      {fErr.limitations ? (
                        <p role="alert" className="mt-1 text-xs text-red-700">
                          {fErr.limitations}
                        </p>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="insp-limitations"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Inspection Limitations &amp; Notes (One per line, optional)
            </label>
            <textarea
              id="insp-limitations"
              rows={2}
              value={limitationsText}
              onChange={(e) => {
                setLimitationsText(e.target.value);
                setIsReviewing(false);
              }}
              aria-invalid={Boolean(errors.limitationsText)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            />
            {errors.limitationsText ? (
              <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                {errors.limitationsText}
              </p>
            ) : null}
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <p>
              Inspectors record specific findings only. TrueCircuit never
              issues a blanket &ldquo;Verified Genuine&rdquo; authenticity
              certification.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            {isMockMode && developerDetails ? (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={simulateError}
                  onChange={(e) => setSimulateError(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Simulate submission failure (preserves form values)</span>
              </label>
            ) : (
              <span className="text-[11px] text-slate-500">
                Step 3: Review your findings before publishing.
              </span>
            )}

            <Button type="submit" variant="secondary" disabled={isSubmitting}>
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              <span>Review Evidence</span>
            </Button>
          </div>
        </form>

        {isReviewing ? (
          <div
            role="region"
            aria-label="3. Publish evidence"
            className="space-y-4 rounded-xl border-2 border-[#1D4ED8] bg-blue-50/40 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#0B192C]">
                3. Publish evidence — Confirm Report
              </h3>
              {isMockMode ? <SimulatedBadge /> : null}
            </div>

            <dl className="grid gap-2 text-xs sm:grid-cols-2">
              <div>
                <dt className="font-semibold text-slate-600">Device</dt>
                <dd className="text-slate-900">
                  {selectedDevice
                    ? formatDisplayModel(selectedDevice.model, developerDetails)
                    : ""}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-600">Issuer</dt>
                <dd className="font-mono text-slate-900">{issuerId.trim()}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="font-semibold text-slate-600">Scope</dt>
                <dd className="text-slate-900">{scope.trim()}</dd>
              </div>
            </dl>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Findings to Publish ({findings.length})
              </p>
              <ul className="space-y-1.5">
                {findings.map((f) => (
                  <li
                    key={f.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <span>
                      <strong>{f.label.trim()}</strong>: {f.detail.trim()}
                    </span>
                    <FindingStatusBadge status={f.status} />
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-blue-200 pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmitting}
                onClick={() => setIsReviewing(false)}
              >
                Back to Edit
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isSubmitting}
                onClick={handleConfirmSubmit}
              >
                {isSubmitting ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : null}
                <span>
                  {isSubmitting ? "Publishing..." : "Publish Evidence"}
                </span>
              </Button>
            </div>
          </div>
        ) : null}

        {submitError ? (
          <ErrorState
            title="Evidence Submission Failed"
            message={submitError}
          />
        ) : null}
      </CardBody>
    </Card>
  );
}
