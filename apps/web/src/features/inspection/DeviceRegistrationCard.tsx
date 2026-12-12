"use client";

import { CheckCircle2, Loader2, PlusCircle } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { SimulatedBadge } from "@/components/ui/StatusBadge";
import {
  type DeviceRegistrationErrors,
  validateDeviceRegistration,
} from "@/features/inspection/validation";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import { getEvidenceApiClient } from "@/lib/adapters";
import { formatDisplayModel } from "@/lib/format";
import type {
  ComplianceStatus,
  DevicePassport,
  IdentityStatus,
} from "@/types/shared.temp";

interface DeviceRegistrationCardProps {
  onDeviceRegistered: (device: DevicePassport) => void;
  isMockMode: boolean;
}

export function DeviceRegistrationCard({
  onDeviceRegistered,
  isMockMode,
}: DeviceRegistrationCardProps) {
  const { developerDetails } = useUiPreferences();
  const [model, setModel] = useState("");
  const [identityStatus, setIdentityStatus] =
    useState<IdentityStatus>("unknown");
  const [complianceStatus, setComplianceStatus] =
    useState<ComplianceStatus>("not_verified");
  const [provenanceNote, setProvenanceNote] = useState("");
  const [simulateError, setSimulateError] = useState(false);

  const [errors, setErrors] = useState<DeviceRegistrationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdDevice, setCreatedDevice] = useState<DevicePassport | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  async function handleRegister(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || isSubmitting) return;

    const nextErrors = validateDeviceRegistration({
      model,
      identityStatus,
      complianceStatus,
      provenanceNote,
    });
    setErrors(nextErrors);
    setSubmitError(null);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const service = getEvidenceApiClient();
      const created = await service.createDevice({
        model: model.trim(),
        identityStatus,
        complianceStatus,
        provenanceNote: provenanceNote.trim() || undefined,
        simulateError: isMockMode ? simulateError : undefined,
      });
      setCreatedDevice(created);
      onDeviceRegistered(created);
      setModel("");
      setProvenanceNote("");
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Device registration failed."
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Create a New Device Passport
          </h2>
          <p className="text-xs text-slate-500">
            Creates an opaque passport UUID with non-personal device details.
          </p>
        </div>
        {isMockMode ? <SimulatedBadge /> : null}
      </div>

      <form onSubmit={handleRegister} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <label
              htmlFor="reg-device-model"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Device Model (Required)
            </label>
            <input
              id="reg-device-model"
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. Pixel 8a 128GB"
              aria-invalid={Boolean(errors.model)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            />
            {errors.model ? (
              <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                {errors.model}
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500">
                Never enter raw IMEI, serial numbers, or owner names.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-identity-status"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Initial Identity Status
            </label>
            <select
              id="reg-identity-status"
              value={identityStatus}
              onChange={(e) =>
                setIdentityStatus(e.target.value as IdentityStatus)
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              <option value="unknown">Unknown</option>
              <option value="consistent">Consistent</option>
              <option value="conflict">Conflict</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="reg-compliance-status"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Initial Compliance Status
            </label>
            <select
              id="reg-compliance-status"
              value={complianceStatus}
              onChange={(e) =>
                setComplianceStatus(e.target.value as ComplianceStatus)
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            >
              <option value="not_verified">Not verified</option>
              <option value="documented">Documented</option>
              <option value="non_compliant_flagged">
                Flagged non-compliant
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="reg-provenance-note"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Provenance Note (Optional)
            </label>
            <input
              id="reg-provenance-note"
              type="text"
              value={provenanceNote}
              onChange={(e) => setProvenanceNote(e.target.value)}
              placeholder="Bench intake note"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
            />
            {errors.provenanceNote ? (
              <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                {errors.provenanceNote}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          {isMockMode && developerDetails ? (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={simulateError}
                onChange={(e) => setSimulateError(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              <span>Simulate registration failure</span>
            </label>
          ) : (
            <span className="text-[11px] text-slate-500">
              Generates an opaque passport identifier.
            </span>
          )}

          <Button
            type="submit"
            variant="secondary"
            size="sm"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isSubmitting ? "Registering..." : "Register Device"}</span>
          </Button>
        </div>
      </form>

      {submitError ? (
        <ErrorState title="Device Registration Failed" message={submitError} />
      ) : null}

      {createdDevice ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-lg border border-teal-200 bg-teal-50 p-3.5 text-xs text-teal-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Device registered:{" "}
                {formatDisplayModel(createdDevice.model, developerDetails)}
              </p>
              {developerDetails ? (
                <p className="mt-0.5 font-mono break-all">
                  UUID: {createdDevice.deviceId}
                </p>
              ) : null}
            </div>
          </div>
          <Link
            href={`/passport/${createdDevice.deviceId}`}
            className="shrink-0 font-semibold text-[#1D4ED8] hover:underline"
          >
            View Buyer Passport →
          </Link>
        </div>
      ) : null}
    </div>
  );
}
