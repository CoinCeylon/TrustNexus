import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type {
  ClaimStatus,
  ComplianceStatus,
  FindingStatus,
  IdentityStatus,
  TxState,
  WarrantyState,
} from "@/types/shared.temp";

interface BadgeStyle {
  label: string;
  classes: string;
  icon: "check" | "warn" | "alert" | "unknown" | "clock" | "x";
}

function renderIcon(icon: BadgeStyle["icon"]) {
  const cls = "h-3.5 w-3.5 shrink-0";
  switch (icon) {
    case "check":
      return <CheckCircle2 className={cls} aria-hidden="true" />;
    case "warn":
      return <AlertTriangle className={cls} aria-hidden="true" />;
    case "alert":
      return <ShieldAlert className={cls} aria-hidden="true" />;
    case "clock":
      return <Clock className={cls} aria-hidden="true" />;
    case "x":
      return <XCircle className={cls} aria-hidden="true" />;
    case "unknown":
    default:
      return <HelpCircle className={cls} aria-hidden="true" />;
  }
}

function Pill({ style }: { style: BadgeStyle }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.classes}`}
    >
      {renderIcon(style.icon)}
      <span>{style.label}</span>
    </span>
  );
}

export function IdentityStatusBadge({ status }: { status: IdentityStatus }) {
  const map: Record<IdentityStatus, BadgeStyle> = {
    consistent: {
      label: "Identity: Consistent",
      classes: "border-teal-200 bg-teal-50 text-teal-800",
      icon: "check",
    },
    conflict: {
      label: "Identity: Conflict",
      classes: "border-red-200 bg-red-50 text-red-800",
      icon: "alert",
    },
    unknown: {
      label: "Identity: Unknown",
      classes: "border-slate-300 bg-slate-100 text-slate-700",
      icon: "unknown",
    },
  };
  return <Pill style={map[status]} />;
}

export function ComplianceStatusBadge({
  status,
}: {
  status: ComplianceStatus;
}) {
  const map: Record<ComplianceStatus, BadgeStyle> = {
    documented: {
      label: "Compliance: Documented",
      classes: "border-blue-200 bg-blue-50 text-blue-800",
      icon: "check",
    },
    not_verified: {
      label: "Compliance: NOT VERIFIED",
      classes: "border-amber-300 bg-amber-50 text-amber-900",
      icon: "warn",
    },
    non_compliant_flagged: {
      label: "Compliance: Flagged",
      classes: "border-red-200 bg-red-50 text-red-800",
      icon: "alert",
    },
  };
  return <Pill style={map[status]} />;
}

export function FindingStatusBadge({ status }: { status: FindingStatus }) {
  const map: Record<FindingStatus, BadgeStyle> = {
    supported: {
      label: "SUPPORTED",
      classes: "border-teal-200 bg-teal-50 text-teal-800",
      icon: "check",
    },
    disputed: {
      label: "DISPUTED",
      classes: "border-red-200 bg-red-50 text-red-800",
      icon: "x",
    },
    unknown: {
      label: "UNKNOWN",
      classes: "border-slate-300 bg-slate-100 text-slate-700",
      icon: "unknown",
    },
  };
  return <Pill style={map[status]} />;
}

export function WarrantyStateBadge({ state }: { state: WarrantyState }) {
  const map: Record<WarrantyState, BadgeStyle> = {
    ACTIVE: {
      label: "Warranty: ACTIVE",
      classes: "border-teal-200 bg-teal-50 text-teal-800",
      icon: "check",
    },
    CLAIM_OPEN: {
      label: "Warranty: CLAIM_OPEN",
      classes: "border-amber-300 bg-amber-50 text-amber-900",
      icon: "clock",
    },
    PAID: {
      label: "Warranty: PAID",
      classes: "border-blue-200 bg-blue-50 text-blue-800",
      icon: "check",
    },
    REFUNDED: {
      label: "Warranty: REFUNDED",
      classes: "border-slate-300 bg-slate-100 text-slate-700",
      icon: "unknown",
    },
  };
  return <Pill style={map[state]} />;
}

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const map: Record<ClaimStatus, BadgeStyle> = {
    OPEN: {
      label: "Claim: OPEN",
      classes: "border-amber-300 bg-amber-50 text-amber-900",
      icon: "clock",
    },
    APPROVED: {
      label: "Claim: APPROVED",
      classes: "border-teal-200 bg-teal-50 text-teal-800",
      icon: "check",
    },
    REJECTED: {
      label: "Claim: REJECTED",
      classes: "border-red-200 bg-red-50 text-red-800",
      icon: "x",
    },
    OVERDUE: {
      label: "Claim: OVERDUE",
      classes: "border-red-300 bg-red-50 text-red-900",
      icon: "alert",
    },
  };
  return <Pill style={map[status]} />;
}

export function TxStateBadge({ state }: { state: TxState }) {
  const map: Record<TxState, BadgeStyle> = {
    submitted: {
      label: "Simulated Tx: SUBMITTED",
      classes: "border-blue-200 bg-blue-50 text-blue-800",
      icon: "clock",
    },
    confirmed: {
      label: "Simulated Tx: CONFIRMED",
      classes: "border-teal-200 bg-teal-50 text-teal-800",
      icon: "check",
    },
    failed: {
      label: "Simulated Tx: FAILED",
      classes: "border-red-200 bg-red-50 text-red-800",
      icon: "x",
    },
  };
  return <Pill style={map[state]} />;
}

export function SimulatedBadge({ label = "SIMULATED" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-900">
      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
