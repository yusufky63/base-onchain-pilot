import type { Address, Hex } from "viem";

export const B20_ANALYTICS_RANGES = ["1h", "24h", "7d", "30d"] as const;

export type B20AnalyticsRange = (typeof B20_ANALYTICS_RANGES)[number];

export type B20PriceCandle = {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeUsd: number;
};

export type B20AnalyticsSource = {
  label: string;
  url: string;
};

export function isGeckoPoolIdentifier(value: unknown): value is Hex {
  return (
    typeof value === "string" &&
    /^0x(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$/.test(value)
  );
}

export type B20TokenAnalytics = {
  address: Address;
  range: B20AnalyticsRange;
  priceUsd: number | null;
  priceChange24h: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  marketCapUsd: number | null;
  fullyDilutedValueUsd: number | null;
  holdersCount: number | null;
  transfersCount: number | null;
  transactions24h: {
    buys: number;
    sells: number;
  } | null;
  primaryPool: {
    address: Hex;
    name: string;
    dexId: string;
    createdAt: string | null;
    url: string;
  } | null;
  candles: B20PriceCandle[];
  sources: {
    market: B20AnalyticsSource | null;
    holders: B20AnalyticsSource | null;
  };
  fetchedAt: string;
};
