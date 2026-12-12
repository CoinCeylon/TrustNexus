"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  FileSearch,
  KeyRound,
  Loader2,
  PlusCircle,
  ShieldCheck,
  UserPlus,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { SimulatedBadge } from "@/components/ui/StatusBadge";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import { getHttpEvidenceApiClient } from "@/lib/adapters";
import {
  type EnrolledInspectorDto,
  isSignedInspectionEnvelopeDto,
  type LegacyCredentialDto,
  type LegacyInspectionAuthenticity,
  type LegacyInspectionCondition,
  type LegacyInspectionIdentity,
  type LegacyVerificationStatus,
  type PublicIssuerDto,
  type PublicPassportDto,
} from "@/lib/adapters/evidence-dto";
import { formatUtcDateTime, shortenHex } from "@/lib/format";
import { clearDeprecatedHttpSessionCaches } from "@/lib/http-session-cache";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_64HEX_REGEX = /^[0-9a-f]{64}$/;
const RAW_IMEI_PATTERN = /\b\d{15}\b/;

interface HttpInspectorDeskPanelProps {
  initialDeviceId?: string;
}

export function HttpInspectorDeskPanel({
  initialDeviceId = "",
}: HttpInspectorDeskPanelProps) {
  const { developerDetails } = useUiPreferences();

  // Demo tokens (React memory only — never localStorage/sessionStorage/URLs)
  const [registrationToken, setRegistrationToken] = useState("");
  const [inspectorToken, setInspectorToken] = useState("");
  const [adminToken, setAdminToken] = useState("");

  // Optional Admin enrollment (collapsed by default)
  const [inspectorNameInput, setInspectorNameInput] = useState(
    "Fictional Colombo Inspection Lab"
  );
  const [externalPublicKeyPem, setExternalPublicKeyPem] = useState("");
  const [enrollingInspector, setEnrollingInspector] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [enrolledInspector, setEnrolledInspector] =
    useState<EnrolledInspectorDto | null>(null);
  const enrollLockRef = useRef(false);

  // Public inspector status lookup (GET /v1/inspectors/:id)
  const [issuerLookupId, setIssuerLookupId] = useState("");
  const [checkingIssuer, setCheckingIssuer] = useState(false);
  const [issuerLookupError, setIssuerLookupError] = useState<string | null>(
    null
  );
  const [publicIssuer, setPublicIssuer] = useState<PublicIssuerDto | null>(null);

  // Device registration (POST /v1/devices) and lookup (GET /v1/devices/:passportId)
  const [deviceModel, setDeviceModel] = useState("Fictional NovaPhone X5");
  const [identifierType, setIdentifierType] = useState<"SERIAL" | "IMEI">(
    "SERIAL"
  );
  const [identifierValue, setIdentifierValue] = useState("");
  const [registeringDevice, setRegisteringDevice] = useState(false);
  const [deviceRegisterError, setDeviceRegisterError] = useState<string | null>(
    null
  );
  const registerDeviceLockRef = useRef(false);

  const [lookupPassportId, setLookupPassportId] = useState(initialDeviceId);
  const [lookingUpPassport, setLookingUpPassport] = useState(false);
  const [passportLookupError, setPassportLookupError] = useState<string | null>(
    null
  );
  const [activePassport, setActivePassport] =
    useState<PublicPassportDto | null>(null);

  // Inspection issuance (POST /v1/inspection-credentials)
  const [authenticity, setAuthenticity] =
    useState<LegacyInspectionAuthenticity>("PASS");
  const [condition, setCondition] =
    useState<LegacyInspectionCondition>("GOOD");
  const [identityFinding, setIdentityFinding] =
    useState<LegacyInspectionIdentity>("CONSISTENT");
  const [notes, setNotes] = useState(
    "Synthetic bench inspection observations."
  );
  const [formValidationError, setFormValidationError] = useState<string | null>(
    null
  );
  const [isReviewing, setIsReviewing] = useState(false);
  const [issuingCredential, setIssuingCredential] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [issuedCredential, setIssuedCredential] =
    useState<LegacyCredentialDto | null>(null);
  const [historyConfirmed, setHistoryConfirmed] = useState<boolean | null>(null);
  const issueLockRef = useRef(false);

  // In-memory verification of just-issued credential
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<{
    verificationStatus: LegacyVerificationStatus;
    verified: boolean;
    reason: string;
    verifiedAt: string;
    simulated: boolean;
  } | null>(null);
  const verifyLockRef = useRef(false);

  // Secondary: Externally signed inspection JSON envelope (POST /v1/inspections)
  const [signedJsonInput, setSignedJsonInput] = useState("");
  const [submittingSigned, setSubmittingSigned] = useState(false);
  const [signedError, setSignedError] = useState<string | null>(null);
  const [signedSuccessId, setSignedSuccessId] = useState<string | null>(null);
  const signedLockRef = useRef(false);

  useEffect(() => {
    clearDeprecatedHttpSessionCaches();
  }, []);

  useEffect(() => {
    const trimmed = initialDeviceId.trim();
    if (!trimmed || !UUID_REGEX.test(trimmed)) return;
    let cancelled = false;
    async function loadInitialPassport() {
      try {
        const client = getHttpEvidenceApiClient();
        const found = await client.getPublicPassport(trimmed);
        if (!cancelled && found) {
          setActivePassport(found);
        }
      } catch {
        // User can retry lookup manually.
      }
    }
    void loadInitialPassport();
    return () => {
      cancelled = true;
    };
  }, [initialDeviceId]);

  const hasValidRegistrationToken = TOKEN_64HEX_REGEX.test(
    registrationToken.trim()
  );
  const hasValidInspectorToken = TOKEN_64HEX_REGEX.test(inspectorToken.trim());

  async function handleEnrollInspector(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (enrollLockRef.current || enrollingInspector) return;

    const trimmedName = inspectorNameInput.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setEnrollError("Inspector name must be 2–80 characters.");
      return;
    }
    if (!TOKEN_64HEX_REGEX.test(adminToken.trim())) {
      setEnrollError(
        "Enter the 64-character lowercase hexadecimal admin demo token to enroll an inspector."
      );
      return;
    }

    enrollLockRef.current = true;
    setEnrollingInspector(true);
    setEnrollError(null);

    try {
      const client = getHttpEvidenceApiClient();
      const created = await client.enrollInspector({
        name: trimmedName,
        publicKey: externalPublicKeyPem.trim() || undefined,
        adminToken: adminToken.trim(),
      });
      setEnrolledInspector(created);
      setInspectorToken(created.accessToken);
      setIssuerLookupId(created.id);
      setPublicIssuer({
        id: created.id,
        name: created.name,
        keyId: created.keyId,
        publicKey: created.publicKey,
        status: created.status,
        simulated: created.simulated,
      });
    } catch (err) {
      setEnrollError(
        err instanceof Error
          ? err.message
          : "Failed to enroll simulated inspector."
      );
    } finally {
      enrollLockRef.current = false;
      setEnrollingInspector(false);
    }
  }

  async function handleCheckPublicIssuer(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (checkingIssuer) return;
    const trimmed = issuerLookupId.trim();
    if (!UUID_REGEX.test(trimmed)) {
      setIssuerLookupError("Enter a valid inspector UUID.");
      return;
    }

    setCheckingIssuer(true);
    setIssuerLookupError(null);
    try {
      const client = getHttpEvidenceApiClient();
      const issuer = await client.getPublicIssuer(trimmed);
      if (!issuer) {
        setIssuerLookupError(`Inspector "${trimmed}" was not found.`);
        setPublicIssuer(null);
      } else {
        setPublicIssuer(issuer);
      }
    } catch (err) {
      setIssuerLookupError(
        err instanceof Error ? err.message : "Failed to load inspector status."
      );
    } finally {
      setCheckingIssuer(false);
    }
  }

  async function handleRegisterDevice(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (registerDeviceLockRef.current || registeringDevice) return;

    const trimmedModel = deviceModel.trim();
    const trimmedId = identifierValue.trim();

    if (trimmedModel.length < 2 || trimmedModel.length > 100) {
      setDeviceRegisterError("Enter a device model (2–100 characters).");
      return;
    }
    if (!trimmedId || trimmedId.length < 3 || trimmedId.length > 80) {
      setDeviceRegisterError(
        "Enter a synthetic device identifier (3–80 characters)."
      );
      return;
    }
    if (!hasValidRegistrationToken) {
      setDeviceRegisterError(
        "Enter an in-memory Retailer or Inspector demo bearer token above before registering a device."
      );
      return;
    }

    registerDeviceLockRef.current = true;
    setRegisteringDevice(true);
    setDeviceRegisterError(null);

    try {
      const client = getHttpEvidenceApiClient();
      const created = await client.registerDevice({
        model: trimmedModel,
        identifier: {
          type: identifierType,
          value: trimmedId,
        },
        bearerToken: registrationToken.trim(),
      });
      // Clear raw identifier immediately after registration.
      setIdentifierValue("");
      setActivePassport(created);
      setLookupPassportId(created.passportId);
      setPassportLookupError(null);
      setIssuedCredential(null);
      setVerifyResult(null);
      setHistoryConfirmed(null);
    } catch (err) {
      setDeviceRegisterError(
        err instanceof Error
          ? err.message
          : "Failed to register device passport."
      );
    } finally {
      registerDeviceLockRef.current = false;
      setRegisteringDevice(false);
    }
  }

  async function handleLookupPassport(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (lookingUpPassport) return;

    const trimmed = lookupPassportId.trim();
    if (!UUID_REGEX.test(trimmed)) {
      setPassportLookupError("Enter a valid passport UUID.");
      return;
    }

    setLookingUpPassport(true);
    setPassportLookupError(null);

    try {
      const client = getHttpEvidenceApiClient();
      const found = await client.getPublicPassport(trimmed);
      if (!found) {
        setPassportLookupError(`Device passport "${trimmed}" was not found.`);
        return;
      }
      setActivePassport(found);
      setIssuedCredential(null);
      setVerifyResult(null);
      setHistoryConfirmed(null);
    } catch (err) {
      setPassportLookupError(
        err instanceof Error ? err.message : "Failed to retrieve passport."
      );
    } finally {
      setLookingUpPassport(false);
    }
  }

  function handleReviewSubmission(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormValidationError(null);
    setIssueError(null);

    if (!activePassport) {
      setFormValidationError("Register or retrieve a device passport first.");
      return;
    }
    if (!hasValidInspectorToken) {
      setFormValidationError(
        "Enter an active 64-character Inspector Access Token in memory above before issuing evidence."
      );
      return;
    }
    const trimmedNotes = notes.trim();
    if (trimmedNotes.length < 3 || trimmedNotes.length > 400) {
      setFormValidationError(
        "Inspection notes must be between 3 and 400 characters."
      );
      return;
    }
    if (RAW_IMEI_PATTERN.test(trimmedNotes)) {
      setFormValidationError(
        "Do not enter 15-digit raw IMEI numbers in inspection notes."
      );
      return;
    }

    setIsReviewing(true);
  }

  async function handleIssueCredential() {
    if (
      issueLockRef.current ||
      issuingCredential ||
      !activePassport ||
      !hasValidInspectorToken
    ) {
      return;
    }

    issueLockRef.current = true;
    setIssuingCredential(true);
    setIssueError(null);
    setVerifyResult(null);
    setVerifyError(null);
    setHistoryConfirmed(null);

    try {
      const client = getHttpEvidenceApiClient();
      const credential = await client.issueInspectionCredential({
        passportId: activePassport.passportId,
        inspectorToken: inspectorToken.trim(),
        inspection: {
          authenticity,
          condition,
          identity: identityFinding,
          notes: notes.trim(),
        },
      });
      setIssuedCredential(credential);
      setIsReviewing(false);

      // Confirm public history directly from GET /v1/devices/:passportId
      try {
        const refreshed = await client.getPublicPassport(
          activePassport.passportId
        );
        if (refreshed) {
          setActivePassport(refreshed);
          const foundInHistory = refreshed.inspections.some(
            (item) => item.evidenceId === credential.payload.credentialId
          );
          setHistoryConfirmed(foundInHistory);
        } else {
          setHistoryConfirmed(false);
        }
      } catch {
        setHistoryConfirmed(false);
      }
    } catch (err) {
      setIssueError(
        err instanceof Error
          ? err.message
          : "Failed to issue inspection credential. Entered form values were preserved."
      );
    } finally {
      issueLockRef.current = false;
      setIssuingCredential(false);
    }
  }

  async function handleVerifyReturnedCredential() {
    if (!issuedCredential || verifyLockRef.current || verifying) return;

    verifyLockRef.current = true;
    setVerifying(true);
    setVerifyError(null);

    try {
      const client = getHttpEvidenceApiClient();
      const result = await client.verifyCredential(issuedCredential);
      setVerifyResult(result);
    } catch (err) {
      setVerifyResult(null);
      setVerifyError(
        err instanceof Error ? err.message : "Evidence verification unavailable."
      );
    } finally {
      verifyLockRef.current = false;
      setVerifying(false);
    }
  }

  async function handleSubmitSignedInspection(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (signedLockRef.current || submittingSigned) return;

    if (!hasValidInspectorToken) {
      setSignedError(
        "Enter an active Inspector Access Token in memory before submitting."
      );
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(signedJsonInput.trim());
    } catch {
      setSignedError("Signed inspection payload must be valid JSON.");
      return;
    }

    if (!isSignedInspectionEnvelopeDto(parsed)) {
      setSignedError(
        "JSON does not match the signed inspection envelope structure (payload, 64-hex evidenceHash, signatureBase64)."
      );
      return;
    }

    signedLockRef.current = true;
    setSubmittingSigned(true);
    setSignedError(null);
    setSignedSuccessId(null);

    try {
      const client = getHttpEvidenceApiClient();
      const res = await client.submitSignedInspection({
        inspection: parsed,
        inspectorToken: inspectorToken.trim(),
      });
      setSignedSuccessId(res.evidenceId);
      setLookupPassportId(parsed.payload.passportId);
      const refreshed = await client.getPublicPassport(
        parsed.payload.passportId
      );
      if (refreshed) {
        setActivePassport(refreshed);
      }
    } catch (err) {
      setSignedError(
        err instanceof Error
          ? err.message
          : "Failed to submit signed inspection envelope."
      );
    } finally {
      signedLockRef.current = false;
      setSubmittingSigned(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Inspector: record findings
          </h1>
          <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
            Evidence: live simulated API
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Authenticate with role-specific demo bearer tokens in memory, register
          or retrieve a device passport, issue signed findings, and confirm
          persistent public history.
        </p>
      </div>

      {/* DEMO ROLE AUTHORIZATION (IN-MEMORY ONLY) */}
      <Card>
        <CardHeader
          title="1. Demo Role Authorization (In-Memory Only)"
          subtitle="Bearer tokens authorize actions for this page tab only and are never written to browser storage, cookies, or URLs. Blockchain settlement remains not connected."
          action={<SimulatedBadge />}
        />
        <CardBody className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Demo Authentication vs. Public Registry
              </p>
              <p className="mt-0.5">
                An <strong>enrolled inspector</strong> exists in the backend
                registry; an <strong>authenticated inspector</strong> supplies an
                active access token. Refreshing the page clears all in-memory
                tokens.
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="demo-reg-token"
                  className="text-xs font-semibold text-slate-700"
                >
                  Device Registration Token (Retailer or Inspector)
                </label>
                {registrationToken ? (
                  <button
                    type="button"
                    onClick={() => setRegistrationToken("")}
                    className="text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:underline"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
              <input
                id="demo-reg-token"
                type="password"
                autoComplete="off"
                value={registrationToken}
                onChange={(e) => setRegistrationToken(e.target.value)}
                placeholder="Paste 64-hex retailer or inspector bearer token"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              />
              <p className="mt-1 text-[11px] text-slate-600">
                Status:{" "}
                {hasValidRegistrationToken ? (
                  <span className="font-semibold text-teal-800">
                    Token set in memory
                  </span>
                ) : (
                  <span>Not set (required for device registration)</span>
                )}
              </p>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="demo-inspector-token"
                  className="text-xs font-semibold text-slate-700"
                >
                  Inspector Access Token
                </label>
                <div className="flex items-center gap-2">
                  {hasValidInspectorToken &&
                  inspectorToken.trim() !== registrationToken.trim() ? (
                    <button
                      type="button"
                      onClick={() =>
                        setRegistrationToken(inspectorToken.trim())
                      }
                      className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
                    >
                      Also use for device registration
                    </button>
                  ) : null}
                  {inspectorToken ? (
                    <button
                      type="button"
                      onClick={() => setInspectorToken("")}
                      className="text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:underline"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>
              <input
                id="demo-inspector-token"
                type="password"
                autoComplete="off"
                value={inspectorToken}
                onChange={(e) => setInspectorToken(e.target.value)}
                placeholder="Paste 64-hex inspector access token"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              />
              <p className="mt-1 text-[11px] text-slate-600">
                Status:{" "}
                {hasValidInspectorToken ? (
                  <span className="font-semibold text-teal-800">
                    Authenticated inspector token held in memory
                  </span>
                ) : (
                  <span>Not authenticated</span>
                )}
              </p>
            </div>
          </div>

          <details className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <summary className="flex cursor-pointer items-center justify-between font-semibold text-slate-900">
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span>
                  Admin Enrollment (Optional Demo Helper — Alternatively Use CLI)
                </span>
              </span>
              <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
            </summary>

            <form
              onSubmit={handleEnrollInspector}
              noValidate
              className="mt-3 space-y-3 border-t border-slate-200 pt-3"
            >
              <p className="text-[11px] text-slate-600">
                Admin tokens stay strictly in memory and are never
                automatically attached to buyer or public requests. Do not share
                admin credentials in screenshots or logs.
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="demo-admin-token"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Admin Bearer Token (64 hex)
                  </label>
                  <input
                    id="demo-admin-token"
                    type="password"
                    autoComplete="off"
                    value={adminToken}
                    onChange={(e) => setAdminToken(e.target.value)}
                    placeholder="Paste 64-hex admin token"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="http-inspector-name"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Inspector Lab Name
                  </label>
                  <input
                    id="http-inspector-name"
                    type="text"
                    value={inspectorNameInput}
                    onChange={(e) => setInspectorNameInput(e.target.value)}
                    placeholder="e.g. Fictional Colombo Inspection Lab"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="http-inspector-pem"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Optional Ed25519 SPKI Public PEM (leave blank for process-local
                  demo signer)
                </label>
                <textarea
                  id="http-inspector-pem"
                  rows={2}
                  value={externalPublicKeyPem}
                  onChange={(e) => setExternalPublicKeyPem(e.target.value)}
                  placeholder="-----BEGIN PUBLIC KEY----- ..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-[11px] text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={enrollingInspector}
                >
                  {enrollingInspector ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {enrollingInspector ? "Enrolling..." : "Enroll Inspector"}
                  </span>
                </Button>
                {adminToken ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setAdminToken("")}
                  >
                    Clear Admin Token
                  </Button>
                ) : null}
              </div>

              {enrollError ? (
                <ErrorState
                  title="Inspector Enrollment Failed"
                  message={enrollError}
                />
              ) : null}

              {enrolledInspector ? (
                <div
                  role="status"
                  className="space-y-1 rounded-lg border border-teal-200 bg-teal-50 p-3 text-teal-950"
                >
                  <p className="font-semibold">
                    Enrolled Inspector: {enrolledInspector.name} (
                    {enrolledInspector.status})
                  </p>
                  <p className="font-mono text-[11px] break-all">
                    Issuer ID: {enrolledInspector.id} • Key ID:{" "}
                    {shortenHex(enrolledInspector.keyId, 12, 10)}
                  </p>
                  <p className="text-[11px] text-teal-900">
                    The one-time access token has been loaded into memory for
                    this page session only and will not be shown again or saved
                    to browser storage.
                  </p>
                </div>
              ) : null}
            </form>
          </details>

          <form
            onSubmit={handleCheckPublicIssuer}
            noValidate
            className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label
                htmlFor="public-issuer-lookup"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Check Public Inspector Registry Status
              </label>
              <input
                id="public-issuer-lookup"
                type="text"
                value={issuerLookupId}
                onChange={(e) => {
                  setIssuerLookupId(e.target.value);
                  if (issuerLookupError) setIssuerLookupError(null);
                }}
                placeholder="Paste inspector UUID to check ACTIVE / REVOKED state"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={checkingIssuer}
            >
              {checkingIssuer ? "Checking..." : "Check Registry"}
            </Button>
          </form>
          {issuerLookupError ? (
            <p role="alert" className="text-xs font-medium text-red-700">
              {issuerLookupError}
            </p>
          ) : null}
          {publicIssuer ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
              <p className="font-semibold">
                {publicIssuer.name} —{" "}
                <span
                  className={
                    publicIssuer.status === "ACTIVE"
                      ? "text-teal-800"
                      : "text-red-700"
                  }
                >
                  {publicIssuer.status}
                </span>
              </p>
              <p className="mt-0.5 font-mono text-[11px] break-all text-slate-600">
                ID: {publicIssuer.id} • Key ID:{" "}
                {developerDetails
                  ? publicIssuer.keyId
                  : shortenHex(publicIssuer.keyId, 12, 10)}
              </p>
            </div>
          ) : null}
        </CardBody>
      </Card>

      {/* DEVICE REGISTRATION & PASSPORT LOOKUP */}
      <Card>
        <CardHeader
          title="2. Register Device or Retrieve Public Passport"
          subtitle="Use synthetic demo serial identifiers only. Identifiers are hashed server-side with HMAC-SHA256, cleared immediately, and omitted from public responses."
          action={<SimulatedBadge />}
        />
        <CardBody className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <form
              onSubmit={handleRegisterDevice}
              noValidate
              className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
            >
              <h2 className="text-sm font-semibold text-slate-900">
                Register Synthetic Device
              </h2>
              <div>
                <label
                  htmlFor="http-device-model"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Device Model (Public Label)
                </label>
                <input
                  id="http-device-model"
                  type="text"
                  value={deviceModel}
                  onChange={(e) => {
                    setDeviceModel(e.target.value);
                    if (deviceRegisterError) setDeviceRegisterError(null);
                  }}
                  placeholder="e.g. Fictional NovaPhone X5"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="http-identifier-type"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Identifier Type
                  </label>
                  <select
                    id="http-identifier-type"
                    value={identifierType}
                    onChange={(e) =>
                      setIdentifierType(e.target.value as "SERIAL" | "IMEI")
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  >
                    <option value="SERIAL">SERIAL</option>
                    <option value="IMEI">IMEI</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="http-device-identifier"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Synthetic Identifier (Never Published)
                  </label>
                  <input
                    id="http-device-identifier"
                    type="text"
                    autoComplete="off"
                    value={identifierValue}
                    onChange={(e) => {
                      setIdentifierValue(e.target.value);
                      if (deviceRegisterError) setDeviceRegisterError(null);
                    }}
                    placeholder={
                      identifierType === "SERIAL"
                        ? "e.g. TC-V2-DEMO-001"
                        : "15 synthetic digits"
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Requires Retailer or Inspector token above. Raw identifiers are
                never logged, persisted in browser storage, or returned publicly.
                New passports start with compliance NOT_VERIFIED.
              </p>

              {deviceRegisterError ? (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {deviceRegisterError}
                </p>
              ) : null}

              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={registeringDevice}
              >
                {registeringDevice ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {registeringDevice ? "Registering..." : "Register Device"}
                </span>
              </Button>
            </form>

            <form
              onSubmit={handleLookupPassport}
              noValidate
              className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
            >
              <h2 className="text-sm font-semibold text-slate-900">
                Retrieve Public Passport (No Token Needed)
              </h2>
              <div>
                <label
                  htmlFor="http-lookup-passport-id"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Device Passport UUID
                </label>
                <input
                  id="http-lookup-passport-id"
                  type="text"
                  value={lookupPassportId}
                  onChange={(e) => {
                    setLookupPassportId(e.target.value);
                    if (passportLookupError) setPassportLookupError(null);
                  }}
                  placeholder="Paste public passport UUID"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                />
              </div>
              {passportLookupError ? (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {passportLookupError}
                </p>
              ) : null}
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={lookingUpPassport}
              >
                {lookingUpPassport ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {lookingUpPassport ? "Retrieving..." : "Retrieve Passport"}
                </span>
              </Button>
            </form>
          </div>

          {activePassport ? (
            <div className="flex flex-col gap-3 rounded-lg border border-teal-200 bg-teal-50/70 p-4 text-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="font-semibold text-teal-950">
                  Active Passport: {activePassport.model}
                </p>
                <p className="font-mono break-all text-teal-900">
                  UUID: {activePassport.passportId}
                </p>
                <p className="text-teal-900">
                  Identity: {activePassport.identityStatus} • Compliance:{" "}
                  {activePassport.compliance.status} • Public Inspections:{" "}
                  {activePassport.inspections.length}
                </p>
              </div>
              <Link
                href={`/passport/${encodeURIComponent(activePassport.passportId)}`}
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
              >
                <span>Open Buyer Passport</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : null}
        </CardBody>
      </Card>

      {/* ISSUE INSPECTION CREDENTIAL */}
      <Card>
        <CardHeader
          title="3. Issue Signed Inspection Report (Demo Signer)"
          subtitle="Requires an active Inspector token. The backend derives the issuer identity from the token and appends structured findings to persistent SQLite passport history."
          action={<SimulatedBadge />}
        />
        <CardBody className="space-y-4">
          <form
            onSubmit={handleReviewSubmission}
            noValidate
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="http-cred-authenticity"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Bench Authenticity Finding
                </label>
                <select
                  id="http-cred-authenticity"
                  value={authenticity}
                  onChange={(e) => {
                    setAuthenticity(
                      e.target.value as LegacyInspectionAuthenticity
                    );
                    setIsReviewing(false);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                >
                  <option value="PASS">PASS</option>
                  <option value="FAIL">FAIL</option>
                  <option value="INCONCLUSIVE">INCONCLUSIVE</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="http-cred-condition"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Physical Condition
                </label>
                <select
                  id="http-cred-condition"
                  value={condition}
                  onChange={(e) => {
                    setCondition(e.target.value as LegacyInspectionCondition);
                    setIsReviewing(false);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                >
                  <option value="GOOD">GOOD</option>
                  <option value="FAIR">FAIR</option>
                  <option value="POOR">POOR</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="http-cred-identity"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Observed Identity Consistency
                </label>
                <select
                  id="http-cred-identity"
                  value={identityFinding}
                  onChange={(e) => {
                    setIdentityFinding(
                      e.target.value as LegacyInspectionIdentity
                    );
                    setIsReviewing(false);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                >
                  <option value="CONSISTENT">CONSISTENT</option>
                  <option value="INCONCLUSIVE">INCONCLUSIVE</option>
                  <option value="CONFLICT">CONFLICT</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="http-cred-notes"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Inspection Notes (Synthetic Only)
              </label>
              <textarea
                id="http-cred-notes"
                rows={3}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setIsReviewing(false);
                }}
                placeholder="Enter synthetic, non-sensitive inspection notes."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Free-text notes are omitted from public passport history (which
                shows structured identity, condition, checks, and limitations).
                Identical submissions return a duplicate error.
              </p>
            </div>

            {formValidationError ? (
              <p role="alert" className="text-xs font-medium text-red-700">
                {formValidationError}
              </p>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
              <Button
                type="submit"
                variant="secondary"
                disabled={issuingCredential}
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                <span>Review Submission</span>
              </Button>
            </div>
          </form>

          {isReviewing ? (
            <div
              role="region"
              aria-label="Review inspection credential before submission"
              className="space-y-3 rounded-xl border-2 border-[#1D4ED8] bg-blue-50/40 p-4 text-xs"
            >
              <p className="font-bold text-[#0B192C]">
                Confirm Simulated Inspection Submission
              </p>
              <p className="text-slate-700">
                Passport:{" "}
                <code className="font-mono">{activePassport?.passportId}</code>{" "}
                ({activePassport?.model})
              </p>
              <p className="text-slate-700">
                Authenticity: <strong>{authenticity}</strong> • Condition:{" "}
                <strong>{condition}</strong> • Identity:{" "}
                <strong>{identityFinding}</strong>
              </p>
              <p className="text-slate-700">Notes: {notes.trim()}</p>
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={issuingCredential}
                  onClick={() => setIsReviewing(false)}
                >
                  Back to Edit
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={issuingCredential}
                  onClick={() => void handleIssueCredential()}
                >
                  {issuingCredential ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>
                    {issuingCredential ? "Submitting..." : "Submit Inspection"}
                  </span>
                </Button>
              </div>
            </div>
          ) : null}

          {issueError ? (
            <ErrorState
              title="Inspection Submission Failed"
              message={issueError}
            />
          ) : null}

          {issuedCredential ? (
            <div
              role="status"
              className="space-y-4 rounded-xl border border-teal-200 bg-teal-50 p-4 text-xs text-teal-950"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-teal-700"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-bold text-teal-900">
                    Simulated Inspection Credential Issued
                  </p>
                  <p>
                    Credential ID:{" "}
                    <code className="font-mono font-semibold break-all">
                      {issuedCredential.payload.credentialId}
                    </code>
                  </p>
                  <p>
                    Issuer ID:{" "}
                    <code className="font-mono break-all">
                      {issuedCredential.payload.issuerId}
                    </code>
                    {issuedCredential.payload.keyId
                      ? ` • Key: ${shortenHex(issuedCredential.payload.keyId, 10, 8)}`
                      : ""}
                  </p>
                  <p>
                    Issued:{" "}
                    {formatUtcDateTime(
                      Date.parse(issuedCredential.payload.issuedAt)
                    )}{" "}
                    •{" "}
                    {historyConfirmed
                      ? "Confirmed in backend SQLite passport history."
                      : "Stored on backend; refresh Buyer Passport to confirm history."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={verifying}
                  onClick={() => void handleVerifyReturnedCredential()}
                >
                  {verifying ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {verifying ? "Verifying..." : "Verify Signed Credential"}
                  </span>
                </Button>

                <LinkButton
                  href={`/passport/${encodeURIComponent(issuedCredential.payload.passportId)}`}
                  variant="primary"
                  size="sm"
                >
                  Open Buyer Passport
                </LinkButton>
              </div>

              {verifyError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950"
                >
                  {verifyError}
                </div>
              ) : null}

              {verifyResult ? (
                <div
                  role="status"
                  className={`rounded-lg border p-3 ${
                    verifyResult.verified
                      ? "border-teal-300 bg-white text-teal-950"
                      : "border-red-300 bg-red-50 text-red-950"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {verifyResult.verified ? (
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                        aria-hidden="true"
                      />
                    )}
                    <div className="space-y-1">
                      <p className="font-semibold">
                        {verifyResult.verificationStatus}: {verifyResult.reason}
                      </p>
                      <p className="text-[11px] opacity-85">
                        Verified signatures do not prove physical device
                        authenticity, legal import status, or active Cardano
                        warranty coverage.
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <details className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <summary className="flex cursor-pointer items-center justify-between font-semibold text-slate-900">
              <span>
                Advanced: Submit Externally Signed Inspection Envelope
              </span>
              <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
            </summary>
            <form
              onSubmit={handleSubmitSignedInspection}
              noValidate
              className="mt-3 space-y-3 border-t border-slate-200 pt-3"
            >
              <p className="text-[11px] text-slate-600">
                Paste a pre-signed inspection JSON envelope generated externally
                with an enrolled inspector Ed25519 key. Inspector private keys
                are never requested or stored in the browser.
              </p>
              <textarea
                rows={4}
                value={signedJsonInput}
                onChange={(e) => setSignedJsonInput(e.target.value)}
                placeholder='{"payload":{"schemaVersion":1,...},"evidenceHash":"...","signatureBase64":"..."}'
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-[11px] text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              />
              {signedError ? (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {signedError}
                </p>
              ) : null}
              {signedSuccessId ? (
                <p
                  role="status"
                  className="text-xs font-semibold text-teal-800"
                >
                  Published externally signed inspection: {signedSuccessId}
                </p>
              ) : null}
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={submittingSigned}
              >
                {submittingSigned
                  ? "Submitting Envelope..."
                  : "Submit Signed Envelope"}
              </Button>
            </form>
          </details>
        </CardBody>
      </Card>
    </div>
  );
}
