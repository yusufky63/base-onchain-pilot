import "server-only";

import { erc20Abi, formatUnits, type Address } from "viem";

import {
  BASE_USDC_ADDRESS,
  BASE_WETH_ADDRESS,
} from "@/lib/base/assets";
import { getBasePublicClient } from "@/lib/b20/client";

const GECKO_TERMINAL_API = "https://api.geckoterminal.com/api/v2";
const GECKO_TERMINAL_SITE = "https://www.geckoterminal.com";

type GeckoPool = {
  attributes?: {
    address?: string;
    token_price_usd?: string | null;
    price_change_percentage?: { h24?: string | null };
    reserve_in_usd?: string | null;
    volume_usd?: { h24?: string | null };
  };
};

type GeckoPoolsResponse = {
  data?: GeckoPool[];
};

export type BasePortfolioSnapshot = {
  address: Address;
  blockNumber: string;
  assets: {
    ETH: {
      balance: string;
      decimals: 18;
      priceUsd: number | null;
      priceChange24h: number | null;
      valueUsd: number | null;
    };
    USDC: {
      balance: string;
      decimals: 6;
      priceUsd: 1;
      priceChange24h: null;
      valueUsd: number;
      address: Address;
    };
  };
  totalValueUsd: number | null;
  market: {
    liquidityUsd: number | null;
    volume24hUsd: number | null;
    sourceUrl: string | null;
  };
  fetchedAt: string;
};

function finiteNumber(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function getEthMarket() {
  try {
    const response = await fetch(
      `${GECKO_TERMINAL_API}/networks/base/tokens/${BASE_WETH_ADDRESS}/pools?page=1`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate: 30 },
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (!response.ok) return null;

    const payload = (await response.json()) as GeckoPoolsResponse;
    // GeckoTerminal ranks token pools for discovery; retain that ordering so
    // an anomalous self-reported reserve cannot displace the primary market.
    const pool = payload.data?.[0];
    if (!pool) return null;

    const poolAddress = pool.attributes?.address;
    return {
      priceUsd: finiteNumber(pool.attributes?.token_price_usd),
      priceChange24h: finiteNumber(
        pool.attributes?.price_change_percentage?.h24,
      ),
      liquidityUsd: finiteNumber(pool.attributes?.reserve_in_usd),
      volume24hUsd: finiteNumber(pool.attributes?.volume_usd?.h24),
      sourceUrl: poolAddress
        ? `${GECKO_TERMINAL_SITE}/base/pools/${poolAddress}`
        : null,
    };
  } catch {
    return null;
  }
}

export async function getBasePortfolioSnapshot(
  address: Address,
): Promise<BasePortfolioSnapshot> {
  const client = getBasePublicClient();
  const [ethBalance, usdcBalance, blockNumber, ethMarket] = await Promise.all([
    client.getBalance({ address }),
    client.readContract({
      address: BASE_USDC_ADDRESS,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [address],
    }),
    client.getBlockNumber(),
    getEthMarket(),
  ]);

  const ethPriceUsd = ethMarket?.priceUsd ?? null;
  const ethValueUsd =
    ethPriceUsd === null
      ? null
      : Number(formatUnits(ethBalance, 18)) * ethPriceUsd;
  const usdcValueUsd = Number(formatUnits(usdcBalance, 6));

  return {
    address,
    blockNumber: blockNumber.toString(),
    assets: {
      ETH: {
        balance: ethBalance.toString(),
        decimals: 18,
        priceUsd: ethPriceUsd,
        priceChange24h: ethMarket?.priceChange24h ?? null,
        valueUsd: ethValueUsd,
      },
      USDC: {
        balance: usdcBalance.toString(),
        decimals: 6,
        priceUsd: 1,
        priceChange24h: null,
        valueUsd: usdcValueUsd,
        address: BASE_USDC_ADDRESS,
      },
    },
    totalValueUsd:
      ethValueUsd === null ? null : ethValueUsd + usdcValueUsd,
    market: {
      liquidityUsd: ethMarket?.liquidityUsd ?? null,
      volume24hUsd: ethMarket?.volume24hUsd ?? null,
      sourceUrl: ethMarket?.sourceUrl ?? null,
    },
    fetchedAt: new Date().toISOString(),
  };
}
