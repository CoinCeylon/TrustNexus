"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  connectCip30Wallet,
  detectCip30Wallets,
  type DetectedWalletProvider,
  INITIAL_WALLET_SESSION,
  revalidateCip30Session,
  type WalletSession,
} from "@/features/wallet/cip30";
import type { AdapterMode, CardanoNetwork } from "@/lib/config";

interface WalletContextValue {
  adapterMode: AdapterMode;
  targetNetwork: CardanoNetwork;
  providers: DetectedWalletProvider[];
  session: WalletSession;
  refreshProviders: () => void;
  connect: (providerKey: string) => Promise<void>;
  disconnect: () => void;
  revalidate: () => Promise<WalletSession>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({
  adapterMode,
  targetNetwork,
  children,
}: {
  adapterMode: AdapterMode;
  targetNetwork: CardanoNetwork;
  children: ReactNode;
}) {
  const [providers, setProviders] = useState<DetectedWalletProvider[]>([]);
  const [session, setSession] = useState<WalletSession>(INITIAL_WALLET_SESSION);

  const refreshProviders = useCallback(() => {
    if (adapterMode === "mock") {
      setProviders([]);
      return;
    }
    setProviders(detectCip30Wallets());
  }, [adapterMode]);

  useEffect(() => {
    if (adapterMode === "real") {
      // Passive detection only; never calls wallet enable() automatically.
      const timer = setTimeout(() => {
        setProviders(detectCip30Wallets());
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [adapterMode]);

  const connect = useCallback(
    async (providerKey: string) => {
      if (adapterMode === "mock") {
        return;
      }
      setSession((prev) => ({
        ...prev,
        status: "connecting",
        error: null,
      }));
      const next = await connectCip30Wallet(providerKey, targetNetwork);
      if (
        next.status === "connected" &&
        !next.isMainnetBlocked &&
        next.encodedAddressHex
      ) {
        try {
          const res = await fetch("/api/cardano/wallet/inspect", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ encodedAddressHex: next.encodedAddressHex }),
          });
          if (res.ok) {
            const info = (await res.json()) as {
              addressBech32: string;
              paymentKeyHash: string;
            };
            next.walletAddressBech32 = info.addressBech32;
            next.walletPkh = info.paymentKeyHash;
          }
        } catch {
          // Non-fatal when Cardano inspect route is unavailable
        }
      }
      setSession(next);
    },
    [adapterMode, targetNetwork]
  );

  const disconnect = useCallback(() => {
    // Clears frontend session state only; does not revoke extension permissions.
    setSession(INITIAL_WALLET_SESSION);
  }, []);

  const revalidate = useCallback(async () => {
    const next = await revalidateCip30Session(session);
    setSession(next);
    return next;
  }, [session]);

  useEffect(() => {
    const api = session.api;
    if (
      session.status !== "connected" ||
      !api?.experimental ||
      typeof api.experimental.on !== "function"
    ) {
      return;
    }

    const handleWalletChange = () => {
      revalidateCip30Session(session).then(setSession);
    };

    try {
      api.experimental.on("accountChange", handleWalletChange);
      api.experimental.on("networkChange", handleWalletChange);
    } catch {
      // Ignore wallets that do not support experimental listeners.
    }

    return () => {
      try {
        api.experimental?.off?.("accountChange", handleWalletChange);
        api.experimental?.off?.("networkChange", handleWalletChange);
      } catch {
        // Ignore cleanup errors.
      }
    };
  }, [session]);

  return (
    <WalletContext.Provider
      value={{
        adapterMode,
        targetNetwork,
        providers,
        session,
        refreshProviders,
        connect,
        disconnect,
        revalidate,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used inside WalletProvider.");
  }
  return ctx;
}
