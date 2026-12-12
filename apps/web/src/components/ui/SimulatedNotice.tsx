import { Info } from "lucide-react";

interface SimulatedNoticeProps {
  category:
    | "Simulated inspection evidence"
    | "Simulated verification results"
    | "Simulated warranty funding"
    | "Simulated transaction confirmation";
  detail: string;
}

export function SimulatedNotice({ category, detail }: SimulatedNoticeProps) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
      <Info
        className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
        aria-hidden="true"
      />
      <div>
        <span className="font-semibold">{category}:</span>{" "}
        <span>{detail}</span>
      </div>
    </div>
  );
}
