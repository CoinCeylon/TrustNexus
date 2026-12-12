import { Wallet } from "lucide-react";

export function WalletPlaceholderButton() {
  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      title="Mock mode — wallet connection disabled"
      className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg border border-slate-600 bg-[#13294B] px-3 py-1.5 text-xs font-medium text-slate-200 opacity-80"
    >
      <Wallet className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
      <span>Wallet (mock)</span>
    </button>
  );
}
