import type { Address } from "viem";

export type B20SearchResult = {
  address: Address;
  name: string;
  symbol: string;
  decimals: number;
  priceUsd: number | null;
  priceChange24h: number | null;
  liquidityUsd: number | null;
  poolName: string;
  dexId: string;
  sourceUrl: string;
};

export type B20SearchResponse = {
  query: string;
  results: B20SearchResult[];
  fetchedAt: string;
};
