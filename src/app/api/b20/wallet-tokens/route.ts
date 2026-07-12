import { NextRequest, NextResponse } from "next/server";
import {
  getAddress,
  isAddress,
  parseAbiItem,
  type Address,
} from "viem";

import { b20TokenAbi } from "@/lib/b20/abi";
import { getBasePublicClient } from "@/lib/b20/client";
import { B20_FACTORY_ADDRESS } from "@/lib/b20/constants";
import type { WalletB20Scan, WalletB20Token } from "@/lib/b20/discovery";
import { logServerError } from "@/lib/server/logging";

export const dynamic = "force-dynamic";

const BASE_BLOCKSCOUT_API = "https://base.blockscout.com/api/v2";
const B20_ADDRESS_PREFIX = "0xb2000000000000000000";

type BlockscoutBalance = {
  value?: string;
  token?: {
    address_hash?: string;
    decimals?: string | number | null;
    exchange_rate?: string | number | null;
    holders_count?: string | number | null;
    name?: string | null;
    symbol?: string | null;
    type?: string | null;
  };
};

function finiteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseBalance(entry: BlockscoutBalance): WalletB20Token | null {
  const tokenAddress = entry.token?.address_hash || "";
  if (
    entry.token?.type !== "ERC-20" ||
    !tokenAddress.toLowerCase().startsWith(B20_ADDRESS_PREFIX) ||
    !isAddress(tokenAddress)
  ) {
    return null;
  }

  const decimals = finiteNumber(entry.token.decimals);
  const balanceRaw = entry.value?.match(/^\d+$/) ? entry.value : "0";

  return {
    address: getAddress(tokenAddress),
    name: entry.token.name?.trim() || "B20 token",
    symbol: entry.token.symbol?.trim() || "B20",
    decimals:
      decimals !== null && decimals >= 0 && decimals <= 255
        ? Math.trunc(decimals)
        : 18,
    balanceRaw,
    holdersCount: finiteNumber(entry.token.holders_count),
    exchangeRateUsd: finiteNumber(entry.token.exchange_rate),
  };
}

async function fetchIndexedBalances(wallet: Address) {
  const response = await fetch(
    `${BASE_BLOCKSCOUT_API}/addresses/${wallet}/token-balances`,
    {
      headers: { Accept: "application/json" },
      next: { revalidate: 30 },
      signal: AbortSignal.timeout(4_000),
    },
  );
  if (!response.ok) {
    throw new Error(`Base indexer returned ${response.status}.`);
  }

  const balances = (await response.json()) as BlockscoutBalance[];
  return {
    scannedCount: balances.length,
    tokens: balances
      .map(parseBalance)
      .filter((token): token is WalletB20Token => token !== null)
      .filter((token) => BigInt(token.balanceRaw) > 0n),
  };
}

async function fetchRecentOnchainBalances(wallet: Address) {
  const client = getBasePublicClient();
  const currentBlock = await client.getBlockNumber();
  const fromBlock = currentBlock > 2_000n ? currentBlock - 1_999n : 0n;
  const logs = await client.getLogs({
    address: B20_FACTORY_ADDRESS,
    event: parseAbiItem(
      "event B20Created(address indexed token, uint8 indexed variant, string name, string symbol, uint8 decimals, bytes variantEventParams)",
    ),
    fromBlock,
    toBlock: "latest",
  });

  const candidates = logs.flatMap((log) => {
    if (
      !log.args.token ||
      log.args.name === undefined ||
      log.args.symbol === undefined ||
      log.args.decimals === undefined
    ) {
      return [];
    }
    return [
      {
        address: getAddress(log.args.token),
        name: log.args.name,
        symbol: log.args.symbol,
        decimals: Number(log.args.decimals),
      },
    ];
  });

  const balances = await client.multicall({
    allowFailure: true,
    contracts: candidates.map((token) => ({
      address: token.address,
      abi: b20TokenAbi,
      functionName: "balanceOf" as const,
      args: [wallet],
    })),
  });

  const tokens = candidates.flatMap((token, index) => {
    const balance = balances[index];
    if (balance?.status !== "success" || balance.result <= 0n) return [];
    return [
      {
        ...token,
        balanceRaw: balance.result.toString(),
        holdersCount: null,
        exchangeRateUsd: null,
      } satisfies WalletB20Token,
    ];
  });

  return { scannedCount: candidates.length, tokens };
}

export async function GET(request: NextRequest) {
  const addressValue = request.nextUrl.searchParams.get("address") || "";
  if (!isAddress(addressValue)) {
    return NextResponse.json(
      { error: "A valid wallet address is required." },
      { status: 400 },
    );
  }

  const wallet = getAddress(addressValue);

  try {
    const [indexedResult, recentResult] = await Promise.allSettled([
      fetchIndexedBalances(wallet),
      fetchRecentOnchainBalances(wallet),
    ]);
    if (
      indexedResult.status === "rejected" &&
      recentResult.status === "rejected"
    ) {
      throw new Error("All wallet scan sources failed.");
    }

    const indexed =
      indexedResult.status === "fulfilled"
        ? indexedResult.value
        : { scannedCount: 0, tokens: [] };
    const recent =
      recentResult.status === "fulfilled"
        ? recentResult.value
        : { scannedCount: 0, tokens: [] };
    const merged = new Map<string, WalletB20Token>();
    for (const token of indexed.tokens) {
      merged.set(token.address.toLowerCase(), token);
    }
    for (const token of recent.tokens) {
      const current = merged.get(token.address.toLowerCase());
      merged.set(token.address.toLowerCase(), {
        ...current,
        ...token,
        holdersCount: current?.holdersCount ?? token.holdersCount,
        exchangeRateUsd: current?.exchangeRateUsd ?? token.exchangeRateUsd,
      });
    }

    const tokens = [...merged.values()].sort((left, right) => {
      const leftBalance = BigInt(left.balanceRaw);
      const rightBalance = BigInt(right.balanceRaw);
      return leftBalance === rightBalance ? 0 : leftBalance > rightBalance ? -1 : 1;
    });

    const result: WalletB20Scan = {
      wallet,
      tokens,
      scannedTokenCount: indexed.scannedCount + recent.scannedCount,
      indexedTokenCount: indexed.scannedCount,
      recentB20Count: recent.scannedCount,
      fetchedAt: new Date().toISOString(),
    };

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
      },
    });
  } catch (error) {
    logServerError("api.b20.wallet-tokens", error);
    return NextResponse.json(
      { error: "Wallet token scanning is temporarily unavailable." },
      { status: 502 },
    );
  }
}
