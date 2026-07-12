import type { Address, EIP1193Provider } from "viem";

export type WalletConnector = "base-account" | "browser-wallet";

export type WalletState = {
  address: Address | null;
  basename: string | null;
  chainId: number | null;
  connector: WalletConnector | null;
  connectorLabel: string | null;
  provider: EIP1193Provider | null;
  status:
    | "restoring"
    | "disconnected"
    | "connecting"
    | "connected"
    | "error";
  error: string | null;
};

export type EthereumProvider = EIP1193Provider & {
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (
    event: string,
    listener: (...args: unknown[]) => void,
  ) => void;
};

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}
