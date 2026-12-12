import { AlertOctagon } from "lucide-react";
import type { ReactNode } from "react";

interface ErrorStateProps {
  title: string;
  message: string;
  code?: string;
  action?: ReactNode;
}

export function ErrorState({
  title,
  message,
  code,
  action,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-950 shadow-xs"
    >
      <div className="flex items-start gap-3">
        <AlertOctagon
          className="mt-0.5 h-5 w-5 shrink-0 text-red-700"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-red-900">{title}</h2>
            {code ? (
              <span className="rounded bg-red-100 px-2 py-0.5 font-mono text-xs font-medium text-red-800">
                {code}
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 text-sm text-red-900">{message}</p>
          {action ? <div className="mt-4">{action}</div> : null}
        </div>
      </div>
    </div>
  );
}
