import "server-only";

import type { Address } from "viem";

import type {
  B20AnalyticsRange,
  B20PriceCandle,
  B20TokenAnalytics,
} from "@/lib/b20/analytics";
import { isGeckoPoolIdentifier } from "@/lib/b20/analytics";

const GECKO_TERMINAL_API = "https://api.geckoterminal.com/api/v2";
const GECKO_TERMINAL_SITE = "https://www.geckoterminal.com";
const BASE_BLOCKSCOUT_API = "https://base.blockscout.com/api/v2";
const BASE_BLOCKSCOUT_SITE = "https://base.blockscout.com";

const CHART_CONFIG: Record<
  B20AnalyticsRange,
  { timeframe: "minute" | "hour" | "day"; aggregate: number; limit: number }
> = {
  "1h": { timeframe: "minute", aggregate: 5, limit: 12 },
  "24h": { timeframe: "hour", aggregate: 1, limit: 24 },
  "7d": { timeframe: "hour", aggregate: 4, limit: 42 },
  "30d": { timeframe: "day", aggregate: 1, limit: 30 },
};

type GeckoPool = {
  attributes?: {
    address?: string;
    name?: string;
    token_price_usd?: string | null;
    fdv_usd?: string | null;
    market_cap_usd?: string | null;
    pool_created_at?: string | null;
    price_change_percentage?: { h24?: string | null };
    reserve_in_usd?: string | null;
    transactions?: { h24?: { buys?: number; sells?: number } };
    volume_usd?: { h24?: string | null };
  };
  relationships?: {
    base_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
};

type GeckoPoolsResponse = {
  data?: GeckoPool[];
};

type GeckoOhlcvResponse = {
  data?: {
    attributes?: {
      ohlcv_list?: unknown[][];
    };
  };
};

type BlockscoutCountersResponse = {
  token_holders_count?: string;
  transfers_count?: string;
};

type BlockscoutTokenResponse = {
  holders_count?: string;
};

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 30 },
    signal: AbortSignal.timeout(8_000),
  });

  if (!response.ok) {
    throw new Error(`Analytics upstream returned ${response.status}.`);
  }

  return (await response.json()) as T;
}

function finiteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function countNumber(value: unknown): number | null {
  const parsed = finiteNumber(value);
  return parsed !== null && parsed >= 0 ? Math.trunc(parsed) : null;
}

function parseCandle(entry: unknown[]): B20PriceCandle | null {
  if (entry.length < 6) return null;
  const values = entry.slice(0, 6).map(finiteNumber);
  if (values.some((value) => value === null)) return null;

  const [timestamp, open, high, low, close, volumeUsd] = values as number[];
  return {
    timestamp: timestamp * 1_000,
    open,
    high,
    low,
    close,
    volumeUsd,
  };
}

async function fetchBlockscoutCounters(address: Address) {
  try {
    const counters = await fetchJson<BlockscoutCountersResponse>(
      `${BASE_BLOCKSCOUT_API}/tokens/${address}/counters`,
    );
    return {
      holdersCount: countNumber(counters.token_holders_count),
      transfersCount: countNumber(counters.transfers_count),
    };
  } catch {
    try {
      const token = await fetchJson<BlockscoutTokenResponse>(
        `${BASE_BLOCKSCOUT_API}/tokens/${address}`,
      );
      return {
        holdersCount: countNumber(token.holders_count),
        transfersCount: null,
      };
    } catch {
      return null;
    }
  }
}

async function fetchPoolCandles(
  poolAddress: string,
  tokenSide: "base" | "quote",
  range: B20AnalyticsRange,
) {
  const config = CHART_CONFIG[range];
  const query = new URLSearchParams({
    aggregate: String(config.aggregate),
    limit: String(config.limit),
    currency: "usd",
    token: tokenSide,
  });
  const response = await fetchJson<GeckoOhlcvResponse>(
    `${GECKO_TERMINAL_API}/networks/base/pools/${poolAddress}/ohlcv/${config.timeframe}?${query}`,
  );

  return (response.data?.attributes?.ohlcv_list ?? [])
    .map(parseCandle)
    .filter((candle): candle is B20PriceCandle => candle !== null)
    .sort((left, right) => left.timestamp - right.timestamp);
}

export async function getB20TokenAnalytics(
  address: Address,
  range: B20AnalyticsRange,
): Promise<B20TokenAnalytics> {
  const [poolsResult, counters] = await Promise.all([
    fetchJson<GeckoPoolsResponse>(
      `${GECKO_TERMINAL_API}/networks/base/tokens/${address}/pools?page=1`,
    ).catch(() => null),
    fetchBlockscoutCounters(address),
  ]);

  const pool = poolsResult?.data?.[0] ?? null;
  const poolAddressValue = pool?.attributes?.address;
  const poolAddress = isGeckoPoolIdentifier(poolAddressValue)
    ? poolAddressValue
    : null;
  const tokenRelationshipId = `base_${address.toLowerCase()}`;
  const tokenSide =
    pool?.relationships?.base_token?.data?.id?.toLowerCase() === tokenRelationshipId
      ? "base"
      : "quote";

  let candles: B20PriceCandle[] = [];
  if (poolAddress) {
    candles = await fetchPoolCandles(poolAddress, tokenSide, range).catch(
      () => [],
    );
  }

  const transactions = pool?.attributes?.transactions?.h24;
  const marketSource = poolAddress
    ? {
        label: "GeckoTerminal",
        url: `${GECKO_TERMINAL_SITE}/base/pools/${poolAddress}`,
      }
    : null;
  const holdersSource = counters
    ? {
        label: "Base Blockscout",
        url: `${BASE_BLOCKSCOUT_SITE}/token/${address}`,
      }
    : null;

  return {
    address,
    range,
    priceUsd: finiteNumber(pool?.attributes?.token_price_usd),
    priceChange24h: finiteNumber(
      pool?.attributes?.price_change_percentage?.h24,
    ),
    volume24hUsd: finiteNumber(pool?.attributes?.volume_usd?.h24),
    liquidityUsd: finiteNumber(pool?.attributes?.reserve_in_usd),
    marketCapUsd: finiteNumber(pool?.attributes?.market_cap_usd),
    fullyDilutedValueUsd: finiteNumber(pool?.attributes?.fdv_usd),
    holdersCount: counters?.holdersCount ?? null,
    transfersCount: counters?.transfersCount ?? null,
    transactions24h: transactions
      ? {
          buys: countNumber(transactions.buys) ?? 0,
          sells: countNumber(transactions.sells) ?? 0,
        }
      : null,
    primaryPool:
      poolAddress && pool
        ? {
            address: poolAddress,
            name: pool.attributes?.name || "Primary liquidity pool",
            dexId: pool.relationships?.dex?.data?.id || "DEX",
            createdAt: pool.attributes?.pool_created_at || null,
            url: `${GECKO_TERMINAL_SITE}/base/pools/${poolAddress}`,
          }
        : null,
    candles,
    sources: {
      market: marketSource,
      holders: holdersSource,
    },
    fetchedAt: new Date().toISOString(),
  };
}
