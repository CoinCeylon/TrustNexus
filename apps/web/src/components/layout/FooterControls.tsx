"use client";

import { Code2, Presentation } from "lucide-react";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";

export function FooterControls({
  isMockMode,
  network,
}: {
  isMockMode: boolean;
  network: string;
}) {
  const {
    developerDetails,
    setDeveloperDetails,
    presenterMode,
    setPresenterMode,
  } = useUiPreferences();

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-5 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <p>
        <span className="font-semibold text-slate-800">TrueCircuit</span> —
        Independent electronics trust &amp; collateral-backed warranties.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100">
          <input
            type="checkbox"
            checked={developerDetails}
            disabled={presenterMode}
            onChange={(e) => setDeveloperDetails(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300"
          />
          <Code2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          <span>Developer details</span>
        </label>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100">
          <input
            type="checkbox"
            checked={presenterMode}
            onChange={(e) => setPresenterMode(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300"
          />
          <Presentation
            className="h-3.5 w-3.5 text-slate-500"
            aria-hidden="true"
          />
          <span>Presenter mode</span>
        </label>

        {!isMockMode && network ? (
          <span className="font-mono text-[11px] uppercase text-slate-500">
            Network: {network}
          </span>
        ) : null}
      </div>
    </div>
  );
}
