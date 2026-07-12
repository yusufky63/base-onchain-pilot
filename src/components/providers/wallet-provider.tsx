"use client";

import { createBaseAccountSDK } from "@base-org/account";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getAddress, type Address } from "viem";

import {
  BASE_CHAIN_HEX,
  BASE_CHAIN_ID,
  getBaseRpcUrls,
} from "@/lib/b20/constants";
import type {
  EthereumProvider,
  WalletConnector,
  WalletState,
} from "@/lib/wallet/types";
import { errorMessage } from "@/lib/utils";

type WalletContextValue = WalletState & {
  connectBaseAccount: () => Promise<void>;
  connectBrowserWallet: () => Promise<void>;
  disconnect: () => Promise<void>;
  ensureBaseMainnet: () => Promise<void>;
};

const initialState: WalletState = {
  address: null,
  basename: null,
  chainId: null,
  connector: null,
  connectorLabel: null,
  provider: null,
  status: "disconnected",
  error: null,
};

const WALLET_SESSION_KEY = "onchain-pilot:wallet-session";
const AUTO_CONNECT_DISABLED = "disabled";
let baseAccountProvider: EthereumProvider | null = null;

function getBaseAccountProvider() {
  if (baseAccountProvider) return baseAccountProvider;
  const sdk = createBaseAccountSDK({
    appName: "Onchain Pilot",
    appLogoUrl: `${window.location.origin}/op-mark.svg`,
    appChainIds: [BASE_CHAIN_ID],
    preference: {
      attribution: { auto: true },
    },
  });
  baseAccountProvider = sdk.getProvider() as unknown as EthereumProvider;
  return baseAccountProvider;
}

const WalletContext = createContext<WalletContextValue | null>(null);

async function readAddress(provider: EthereumProvider) {
  let accounts = (await provider.request({
    method: "eth_accounts",
  })) as string[];

  if (!accounts.length) {
    accounts = (await provider.request({
      method: "eth_requestAccounts",
    })) as string[];
  }

  if (!accounts[0]) throw new Error("No wallet account was returned.");
  return getAddress(accounts[0]);
}

async function readChainId(provider: EthereumProvider) {
  const chainHex = (await provider.request({
    method: "eth_chainId",
  })) as string;
  return Number.parseInt(chainHex, 16);
}

async function readAuthorizedSession(provider: EthereumProvider) {
  const accounts = (await provider.request({
    method: "eth_accounts",
  })) as string[];
  if (!accounts[0]) return null;
  return {
    address: getAddress(accounts[0]),
    chainId: await readChainId(provider),
  };
}

function withTimeout<T>(operation: Promise<T>, timeoutMs: number) {
  return new Promise<T>((resolve, reject) => {
    const timeout = window.setTimeout(
      () => reject(new Error("Wallet session check timed out.")),
      timeoutMs,
    );
    operation.then(
      (value) => {
        window.clearTimeout(timeout);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timeout);
        reject(error);
      },
    );
  });
}

async function switchToBase(provider: EthereumProvider) {
  const current = await readChainId(provider);
  if (current === BASE_CHAIN_ID) return;

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: BASE_CHAIN_HEX }],
    });
  } catch {
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: BASE_CHAIN_HEX,
          chainName: "Base Mainnet",
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: getBaseRpcUrls(),
          blockExplorerUrls: ["https://basescan.org"],
        },
      ],
    });
  }
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WalletState>({
    ...initialState,
    status: "restoring",
  });

  const bindProvider = useCallback(
    async (
      provider: EthereumProvider,
      connector: WalletConnector,
      connectorLabel: string,
    ) => {
      await switchToBase(provider);
      const [address, chainId] = await Promise.all([
        readAddress(provider),
        readChainId(provider),
      ]);

      setState({
        address,
        basename: null,
        chainId,
        connector,
        connectorLabel,
        provider,
        status: "connected",
        error: null,
      });
      localStorage.setItem(WALLET_SESSION_KEY, connector);
    },
    [],
  );

  const connectBaseAccount = useCallback(async () => {
    setState((current) => ({ ...current, status: "connecting", error: null }));

    try {
      const provider = getBaseAccountProvider();
      await provider.request({
        method: "wallet_connect",
        params: [{ version: "1" }],
      });
      await bindProvider(provider, "base-account", "Base Account");
    } catch (error) {
      setState((current) => ({
        ...current,
        status: "error",
        error: errorMessage(error),
      }));
    }
  }, [bindProvider]);

  const connectBrowserWallet = useCallback(async () => {
    setState((current) => ({ ...current, status: "connecting", error: null }));

    try {
      if (!window.ethereum) {
        throw new Error("No browser wallet was detected.");
      }
      await bindProvider(
        window.ethereum,
        "browser-wallet",
        "Browser wallet",
      );
    } catch (error) {
      setState((current) => ({
        ...current,
        status: "error",
        error: errorMessage(error),
      }));
    }
  }, [bindProvider]);

  const ensureBaseMainnet = useCallback(async () => {
    if (!state.provider) throw new Error("Connect a wallet first.");
    await switchToBase(state.provider as EthereumProvider);
    setState((current) => ({ ...current, chainId: BASE_CHAIN_ID }));
  }, [state.provider]);

  const disconnect = useCallback(async () => {
    if (state.provider && state.connector === "base-account") {
      try {
        await state.provider.request({ method: "wallet_disconnect" });
      } catch {
        // Some providers clear their session without exposing wallet_disconnect.
      }
    }
    localStorage.setItem(WALLET_SESSION_KEY, AUTO_CONNECT_DISABLED);
    setState(initialState);
  }, [state.connector, state.provider]);

  useEffect(() => {
    let cancelled = false;

    const restore = async () => {
      const preference = localStorage.getItem(WALLET_SESSION_KEY);
      if (preference === AUTO_CONNECT_DISABLED) {
        if (!cancelled) setState(initialState);
        return;
      }

      const orderedConnectors: WalletConnector[] =
        preference === "browser-wallet"
          ? ["browser-wallet", "base-account"]
          : ["base-account", "browser-wallet"];

      for (const connector of orderedConnectors) {
        try {
          const provider =
            connector === "base-account"
              ? getBaseAccountProvider()
              : window.ethereum;
          if (!provider) continue;
          const session = await withTimeout(
            readAuthorizedSession(provider),
            2_500,
          );
          if (!session) continue;
          if (cancelled) return;
          localStorage.setItem(WALLET_SESSION_KEY, connector);
          setState({
            address: session.address,
            basename: null,
            chainId: session.chainId,
            connector,
            connectorLabel:
              connector === "base-account" ? "Base Account" : "Browser wallet",
            provider,
            status: "connected",
            error: null,
          });
          return;
        } catch {
          // Passive session checks must not interrupt startup.
        }
      }

      if (!cancelled) setState(initialState);
    };

    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const address = state.address;
    if (!address) return;
    const controller = new AbortController();
    let active = true;
    const query = new URLSearchParams({ address });

    void fetch(`/api/base/identity?${query}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as { basename: string | null };
      })
      .then((identity) => {
        if (!active || !identity) return;
        setState((current) =>
          current.address === address
            ? { ...current, basename: identity.basename }
            : current,
        );
      })
      .catch(() => undefined);

    return () => {
      active = false;
      controller.abort();
    };
  }, [state.address]);

  useEffect(() => {
    const provider = state.provider as EthereumProvider | null;
    if (!provider?.on) return;

    const handleAccounts = (...args: unknown[]) => {
      const accounts = args[0] as string[] | undefined;
      if (!accounts?.[0]) {
        localStorage.setItem(WALLET_SESSION_KEY, AUTO_CONNECT_DISABLED);
        setState(initialState);
        return;
      }
      setState((current) => ({
        ...current,
        address: getAddress(accounts[0]) as Address,
        basename: null,
      }));
    };
    const handleChain = (...args: unknown[]) => {
      const chainHex = args[0] as string | undefined;
      if (!chainHex) return;
      setState((current) => ({
        ...current,
        chainId: Number.parseInt(chainHex, 16),
      }));
    };

    provider.on("accountsChanged", handleAccounts);
    provider.on("chainChanged", handleChain);

    return () => {
      provider.removeListener?.("accountsChanged", handleAccounts);
      provider.removeListener?.("chainChanged", handleChain);
    };
  }, [state.provider]);

  const value = useMemo<WalletContextValue>(
    () => ({
      ...state,
      connectBaseAccount,
      connectBrowserWallet,
      disconnect,
      ensureBaseMainnet,
    }),
    [
      connectBaseAccount,
      connectBrowserWallet,
      disconnect,
      ensureBaseMainnet,
      state,
    ],
  );

  return (
    <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
  );
}

export function useWallet() {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error("useWallet must be used within WalletProvider.");
  }
  return context;
}
