import { Loader2 } from "lucide-react";

interface LoadingStateProps {
  title?: string;
  description?: string;
}

export function LoadingState({
  title = "Loading TrueCircuit data...",
  description = "Loading records and verification status.",
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs"
    >
      <Loader2
        className="h-7 w-7 animate-spin text-[#1D4ED8]"
        aria-hidden="true"
      />
      <p className="mt-3 text-sm font-semibold text-slate-900">{title}</p>
      <p className="mt-1 max-w-md text-xs text-slate-600">{description}</p>
    </div>
  );
}
