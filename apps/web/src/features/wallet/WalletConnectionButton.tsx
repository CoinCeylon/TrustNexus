"use client";

import {
  AlertTriangle,
  ChevronDown,
  LogOut,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { formatEncodedHexPreview } from "@/features/wallet/cip30";
import { useWallet } from "@/features/wallet/WalletContext";

export function WalletConnectionButton() {
  const {
    adapterMode,
    targetNetwork,
    providers,
    session,
    refreshProviders,
    connect,
    disconnect,
    revalidate,
  } = useWallet();
  const [menuOpen, setMenuOpen] = useState(false);

  if (adapterMode === "mock") {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        title="Wallet connection is disabled while running in simulated demo mode."
        className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-slate-600 bg-[#13294B] px-3 py-1.5 text-xs font-medium text-slate-200 opacity-85"
      >
        <Wallet className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
        <span>Wallet (mock)</span>
      </button>
    );
  }

  const shortHex = formatEncodedHexPreview(session.encodedAddressHex);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          refreshProviders();
          setMenuOpen((prev) => !prev);
        }}
        aria-expanded={menuOpen}
        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
          session.isMainnetBlocked
            ? "border-red-400 bg-red-900/80 text-white hover:bg-red-800"
            : session.status === "connected"
              ? "border-teal-400/60 bg-[#13294B] text-teal-100 hover:bg-[#1b3661]"
              : "border-blue-400/50 bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
        }`}
      >
        {session.isMainnetBlocked ? (
          <AlertTriangle
            className="h-3.5 w-3.5 text-red-200"
            aria-hidden="true"
          />
        ) : (
          <Wallet className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
        )}
        <span>
          {session.status === "connecting"
            ? "Connecting..."
            : session.status === "connected"
              ? session.isMainnetBlocked
                ? `${session.providerName} (Mainnet blocked)`
                : `${session.providerName}${shortHex ? ` • ${shortHex}` : ""}`
              : "Connect Wallet"}
        </span>
        <ChevronDown className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
      </button>

      {menuOpen ? (
        <div
          role="dialog"
          aria-label="Cardano wallet connection"
          className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-900 shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="font-bold text-slate-900">Cardano Wallet</span>
            <button
              type="button"
              onClick={refreshProviders}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#1D4ED8] hover:bg-blue-50"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Scan</span>
            </button>
          </div>

          <p className="mt-2 text-[11px] text-slate-600">
            Target network:{" "}
            <span className="font-mono font-semibold uppercase">
              {targetNetwork}
            </span>
          </p>

          {session.error ? (
            <div
              role="alert"
              className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] font-medium text-red-900"
            >
              {session.error}
            </div>
          ) : null}

          {session.status === "connected" ? (
            <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="font-semibold text-slate-900">
                Connected: {session.providerName}
              </p>
              <p className="text-[11px] text-slate-700">
                Wallet network:{" "}
                <strong
                  className={
                    session.isMainnetBlocked ? "text-red-700" : "text-teal-800"
                  }
                >
                  {session.walletNetwork === "mainnet"
                    ? "MAINNET (BLOCKED)"
                    : session.walletNetwork === "testnet"
                      ? `Testnet (id=${session.networkId})`
                      : "Unknown"}
                </strong>
              </p>
              <p className="text-[10px] text-slate-500">
                Wallet network ID distinguishes testnet from mainnet, not
                Preprod vs Preview.
              </p>
              {shortHex ? (
                <div>
                  <p className="text-[11px] font-medium text-slate-700">
                    Encoded Address:
                  </p>
                  <p className="font-mono text-[11px] break-all text-slate-600">
                    {shortHex}
                  </p>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => revalidate()}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Revalidate</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    disconnect();
                    setMenuOpen(false);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-800 hover:bg-red-100"
                >
                  <LogOut className="h-3 w-3" aria-hidden="true" />
                  <span>Disconnect</span>
                </button>
              </div>
              <p className="text-[10px] text-slate-500">
                Disconnect clears the app session; extension permissions remain
                managed by your wallet.
              </p>
            </div>
          ) : providers.length === 0 ? (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-950">
              <p className="font-semibold">
                No compatible Cardano wallet detected.
              </p>
              <p className="mt-1">
                Install and enable a Cardano testnet wallet extension (such as
                Lace or Eternl configured for {targetNetwork}), then click Scan.
              </p>
            </div>
          ) : (
            <div className="mt-3 space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-700">
                Detected Wallets ({providers.length})
              </p>
              {providers.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => connect(p.key)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-900 hover:border-blue-300 hover:bg-blue-50"
                >
                  <span>{p.name}</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {p.apiVersion ? `v${p.apiVersion}` : p.key}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
