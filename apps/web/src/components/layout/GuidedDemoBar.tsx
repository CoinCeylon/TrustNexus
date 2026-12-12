"use client";

import { EyeOff, PlayCircle } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUiPreferences } from "@/features/preferences/UiPreferencesContext";
import type { EvidenceMode } from "@/lib/config";

const DEMO_DEVICE_VERIFY_UUID = "11111111-1111-4111-8111-111111111101";
const DEMO_DEVICE_FUND_UUID = "55555555-5555-4555-8555-555555555505";

interface GuidedDemoBarProps {
  isMockMode: boolean;
  evidenceMode?: EvidenceMode;
  chainIntegrated?: boolean;
  variant?: "full" | "compact";
}

export function GuidedDemoBar({
  isMockMode,
  evidenceMode = isMockMode ? "mock" : "http",
  chainIntegrated = isMockMode,
  variant = "compact",
}: GuidedDemoBarProps) {
  const pathname = usePathname();
  const { demoBarHidden, setDemoBarHidden } = useUiPreferences();

  if (variant === "compact" && pathname === "/") {
    return null;
  }

  if (demoBarHidden) {
    return (
      <div className="mb-3 flex justify-end">
        <button
          type="button"
          onClick={() => setDemoBarHidden(false)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        >
          <PlayCircle className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
          <span>Show demo bar</span>
        </button>
      </div>
    );
  }

  const useMockFixtureLinks = isMockMode && evidenceMode === "mock";

  const scenes = [
    {
      step: 1,
      title: "Verify the device",
      subtitle: "Review passport status & technician findings",
      href: useMockFixtureLinks
        ? `/passport?device=${DEMO_DEVICE_VERIFY_UUID}`
        : "/passport",
      active: pathname.startsWith("/passport"),
      disabled: false,
    },
    {
      step: 2,
      title: "Fund the warranty",
      subtitle: chainIntegrated
        ? "Lock 25 test ADA warranty collateral"
        : "Blockchain not connected yet",
      href: useMockFixtureLinks
        ? `/retailer?device=${DEMO_DEVICE_FUND_UUID}`
        : "/retailer",
      active:
        pathname.startsWith("/retailer") || pathname.startsWith("/warranty"),
      disabled: !chainIntegrated,
    },
    {
      step: 3,
      title: "Claim and payout",
      subtitle: chainIntegrated
        ? "Open a claim & review inspector decision"
        : "Blockchain not connected yet",
      href: "/claims",
      active: pathname.startsWith("/claims"),
      disabled: !chainIntegrated,
    },
  ];

  if (variant === "compact") {
    return (
      <nav
        aria-label="Guided demo steps"
        className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs shadow-xs"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
            <PlayCircle
              className="h-3.5 w-3.5 shrink-0 text-[#0D9488]"
              aria-hidden="true"
            />
            <span>Demo:</span>
          </span>
          {scenes.map((scene, index) => (
            <span key={scene.step} className="inline-flex items-center gap-1.5">
              {index > 0 ? (
                <span aria-hidden="true" className="text-slate-300">
                  /
                </span>
              ) : null}
              {scene.disabled ? (
                <span
                  aria-disabled="true"
                  title="Blockchain not connected yet"
                  className="inline-flex cursor-not-allowed items-center gap-1 rounded px-2 py-0.5 font-medium text-slate-400"
                >
                  <span>{scene.step}.</span>
                  <span>{scene.title}</span>
                  <span className="text-[10px] text-amber-700">
                    (not connected)
                  </span>
                </span>
              ) : (
                <Link
                  href={scene.href}
                  aria-current={scene.active ? "step" : undefined}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors ${
                    scene.active
                      ? "bg-[#1D4ED8] text-white"
                      : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <span>{scene.step}.</span>
                  <span>{scene.title}</span>
                </Link>
              )}
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setDemoBarHidden(true)}
          className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <EyeOff className="h-3 w-3" aria-hidden="true" />
          <span>Hide demo bar</span>
        </button>
      </nav>
    );
  }

  return (
    <section
      aria-label="Guided demo walkthrough"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PlayCircle
            className="h-4 w-4 text-[#0D9488]"
            aria-hidden="true"
          />
          <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Guided Demo Flow
          </span>
        </div>
        <button
          type="button"
          onClick={() => setDemoBarHidden(true)}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Hide demo bar</span>
        </button>
      </div>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
        {scenes.map((scene) =>
          scene.disabled ? (
            <div
              key={scene.step}
              aria-disabled="true"
              className="flex cursor-not-allowed items-start gap-3 rounded-lg border border-slate-200 bg-slate-100/70 p-3 text-slate-400"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-500">
                {scene.step}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold text-slate-500">
                  Scene {scene.step}: {scene.title}
                </span>
                <span className="mt-0.5 block text-[11px] font-medium text-amber-800">
                  {scene.subtitle}
                </span>
              </span>
            </div>
          ) : (
            <Link
              key={scene.step}
              href={scene.href}
              aria-current={scene.active ? "step" : undefined}
              className={`flex items-start gap-3 rounded-lg border p-3 transition-colors ${
                scene.active
                  ? "border-[#1D4ED8] bg-blue-50/70 text-[#0B192C]"
                  : "border-slate-200 bg-slate-50/70 text-slate-800 hover:border-blue-300 hover:bg-blue-50/30"
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  scene.active
                    ? "bg-[#1D4ED8] text-white"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {scene.step}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-bold">
                  Scene {scene.step}: {scene.title}
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-600">
                  {scene.subtitle}
                </span>
              </span>
            </Link>
          )
        )}
      </div>
    </section>
  );
}
