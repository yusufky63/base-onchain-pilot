import { NextRequest, NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";

import { b20FactoryAbi } from "@/lib/b20/abi";
import { getBasePublicClient } from "@/lib/b20/client";
import { B20_FACTORY_ADDRESS } from "@/lib/b20/constants";
import type {
  B20SearchResponse,
  B20SearchResult,
} from "@/lib/b20/search";
import { logServerError } from "@/lib/server/logging";

export const dynamic = "force-dynamic";

const GECKO_TERMINAL_API = "https://api.geckoterminal.com/api/v2";
const GECKO_TERMINAL_SITE = "https://www.geckoterminal.com";
const B20_ADDRESS_PREFIX = "0xb200000000000000000000";

type GeckoToken = {
  id?: string;
  attributes?: {
    address?: string;
    name?: string;
    symbol?: string;
    decimals?: number;
  };
};

type GeckoPool = {
  id?: string;
  attributes?: {
    address?: string;
    name?: string;
    base_token_price_usd?: string | null;
    quote_token_price_usd?: string | null;
    price_change_percentage?: { h24?: string | null };
    reserve_in_usd?: string | null;
  };
  relationships?: {
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
};

type GeckoSearchResponse = {
  data?: GeckoPool[];
  included?: GeckoToken[];
};

function finiteNumber(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function relationshipAddress(id?: string) {
  const value = id?.startsWith("base_") ? id.slice(5) : "";
  return isAddress(value) ? getAddress(value) : null;
}

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("query") || "").trim();
  if (query.length < 2 || query.length > 80) {
    return NextResponse.json(
      { error: "Search queries must contain between 2 and 80 characters." },
      { status: 400 },
    );
  }

  try {
    const search = new URLSearchParams({
      query,
      network: "base",
      include: "base_token,quote_token",
      page: "1",
    });
    const response = await fetch(
      `${GECKO_TERMINAL_API}/search/pools?${search}`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate: 30 },
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (!response.ok) {
      throw new Error(`GeckoTerminal returned ${response.status}.`);
    }

    const body = (await response.json()) as GeckoSearchResponse;
    const candidates = (body.included ?? []).flatMap((token) => {
      const address = token.attributes?.address || "";
      if (
        !address.toLowerCase().startsWith(B20_ADDRESS_PREFIX) ||
        !isAddress(address)
      ) {
        return [];
      }
      return [{
        address: getAddress(address),
        name: token.attributes?.name?.trim() || "B20 token",
        symbol: token.attributes?.symbol?.trim() || "B20",
        decimals: token.attributes?.decimals ?? 18,
      }];
    });

    const uniqueCandidates = [
      ...new Map(
        candidates.map((token) => [token.address.toLowerCase(), token]),
      ).values(),
    ];
    const checks = await getBasePublicClient().multicall({
      allowFailure: true,
      contracts: uniqueCandidates.map((token) => ({
        address: B20_FACTORY_ADDRESS,
        abi: b20FactoryAbi,
        functionName: "isB20" as const,
        args: [token.address],
      })),
    });
    const validTokens = new Map<string, (typeof uniqueCandidates)[number]>();
    uniqueCandidates.forEach((token, index) => {
      const check = checks[index];
      if (check?.status === "success" && check.result) {
        validTokens.set(token.address.toLowerCase(), token);
      }
    });

    const resultsByAddress = new Map<string, B20SearchResult>();
    for (const pool of body.data ?? []) {
      const poolAddress = pool.attributes?.address || pool.id?.slice(5) || "";
      const sides = [
        {
          address: relationshipAddress(
            pool.relationships?.base_token?.data?.id,
          ),
          priceUsd: finiteNumber(pool.attributes?.base_token_price_usd),
        },
        {
          address: relationshipAddress(
            pool.relationships?.quote_token?.data?.id,
          ),
          priceUsd: finiteNumber(pool.attributes?.quote_token_price_usd),
        },
      ];

      for (const side of sides) {
        if (!side.address) continue;
        const token = validTokens.get(side.address.toLowerCase());
        if (!token) continue;
        const liquidityUsd = finiteNumber(pool.attributes?.reserve_in_usd);
        const current = resultsByAddress.get(token.address.toLowerCase());
        if (
          current &&
          (current.liquidityUsd ?? -1) >= (liquidityUsd ?? -1)
        ) {
          continue;
        }
        resultsByAddress.set(token.address.toLowerCase(), {
          ...token,
          priceUsd: side.priceUsd,
          priceChange24h: finiteNumber(
            pool.attributes?.price_change_percentage?.h24,
          ),
          liquidityUsd,
          poolName: pool.attributes?.name || "Base liquidity pool",
          dexId: pool.relationships?.dex?.data?.id || "DEX",
          sourceUrl: `${GECKO_TERMINAL_SITE}/base/pools/${poolAddress}`,
        });
      }
    }

    const results = [...resultsByAddress.values()]
      .sort(
        (left, right) =>
          (right.liquidityUsd ?? -1) - (left.liquidityUsd ?? -1),
      )
      .slice(0, 8);
    const result: B20SearchResponse = {
      query,
      results,
      fetchedAt: new Date().toISOString(),
    };
    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
      },
    });
  } catch (error) {
    logServerError("api.b20.search", error);
    return NextResponse.json(
      { error: "Market-indexed token search is temporarily unavailable." },
      { status: 502 },
    );
  }
}
