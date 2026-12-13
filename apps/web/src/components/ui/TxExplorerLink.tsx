import { ExternalLink } from "lucide-react";
import type { CardanoNetwork } from "@/lib/config";
import { buildRealTxExplorerUrl } from "@/lib/explorer";

interface TxExplorerLinkProps {
  txHash: string;
  isMockRecord?: boolean;
  isEmulator?: boolean;
  isMockMode: boolean;
  network: CardanoNetwork;
  explorerBaseUrl?: string;
}

export function TxExplorerLink({
  txHash,
  isMockRecord = false,
  isEmulator = false,
  isMockMode,
  network,
  explorerBaseUrl,
}: TxExplorerLinkProps) {
  const result = buildRealTxExplorerUrl({
    txHash,
    isMockRecord,
    isEmulator,
    isMockMode,
    network,
    explorerBaseUrl,
  });

  if (!result.available || !result.url) {
    return (
      <span className="text-[11px] text-slate-500">
        {result.reason ?? "Explorer link unavailable."}
      </span>
    );
  }

  return (
    <a
      href={result.url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
    >
      <span>View on Cardano {network} Explorer</span>
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  );
}
