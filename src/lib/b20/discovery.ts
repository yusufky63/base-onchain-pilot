import type { Address } from "viem";

export type WalletB20Token = {
  address: Address;
  name: string;
  symbol: string;
  decimals: number;
  balanceRaw: string;
  holdersCount: number | null;
  exchangeRateUsd: number | null;
};

export type WalletB20Scan = {
  wallet: Address;
  tokens: WalletB20Token[];
  scannedTokenCount: number;
  indexedTokenCount: number;
  recentB20Count: number;
  fetchedAt: string;
};
