import "server-only";

import { getAddress, parseAbiItem } from "viem";

import { activationRegistryAbi } from "@/lib/b20/abi";
import { getBasePublicClient } from "@/lib/b20/client";
import {
  B20_ACTIVATION_REGISTRY_ADDRESS,
  B20_FACTORY_ADDRESS,
  B20_FEATURES,
} from "@/lib/b20/constants";
import type { B20OverviewSnapshot, RecentB20 } from "@/lib/b20/types";

const RECENT_BLOCK_WINDOW = 2_000n;
const RECENT_TOKEN_LIMIT = 10;
const OVERVIEW_CACHE_TTL_MS = 15_000;

const b20CreatedEvent = parseAbiItem(
  "event B20Created(address indexed token, uint8 indexed variant, string name, string symbol, uint8 decimals, bytes variantEventParams)",
);

let cachedOverview:
  | { value: B20OverviewSnapshot; expiresAt: number }
  | null = null;
let overviewRequest: Promise<B20OverviewSnapshot> | null = null;

async function readOverviewSnapshot(): Promise<B20OverviewSnapshot> {
  const client = getBasePublicClient();
  const blockNumber = await client.getBlockNumber();
  const fromBlock =
    blockNumber >= RECENT_BLOCK_WINDOW
      ? blockNumber - RECENT_BLOCK_WINDOW + 1n
      : 0n;

  const [asset, stablecoin, logs] = await Promise.all([
    client.readContract({
      address: B20_ACTIVATION_REGISTRY_ADDRESS,
      abi: activationRegistryAbi,
      functionName: "isActivated",
      args: [B20_FEATURES.asset],
    }),
    client.readContract({
      address: B20_ACTIVATION_REGISTRY_ADDRESS,
      abi: activationRegistryAbi,
      functionName: "isActivated",
      args: [B20_FEATURES.stablecoin],
    }),
    client.getLogs({
      address: B20_FACTORY_ADDRESS,
      event: b20CreatedEvent,
      fromBlock,
      toBlock: blockNumber,
    }),
  ]);

  const recentTokens: RecentB20[] = [];
  const seen = new Set<string>();

  for (const log of [...logs].reverse()) {
    const token = log.args.token;
    const variant = log.args.variant;
    const name = log.args.name;
    const symbol = log.args.symbol;
    const decimals = log.args.decimals;
    if (
      !token ||
      variant === undefined ||
      name === undefined ||
      symbol === undefined ||
      decimals === undefined
    ) {
      continue;
    }

    const address = getAddress(token);
    const key = address.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    recentTokens.push({
      address,
      variant: Number(variant) === 1 ? "stablecoin" : "asset",
      name,
      symbol,
      decimals: Number(decimals),
      blockNumber: log.blockNumber,
      transactionHash: log.transactionHash,
    });
    if (recentTokens.length === RECENT_TOKEN_LIMIT) break;
  }

  return {
    protocolStatus: { asset, stablecoin, blockNumber },
    recentTokens,
    fromBlock,
    fetchedAt: new Date().toISOString(),
  };
}

export async function getB20OverviewSnapshot() {
  const now = Date.now();
  if (cachedOverview && cachedOverview.expiresAt > now) {
    return cachedOverview.value;
  }
  if (overviewRequest) return overviewRequest;

  overviewRequest = readOverviewSnapshot()
    .then((value) => {
      cachedOverview = {
        value,
        expiresAt: Date.now() + OVERVIEW_CACHE_TTL_MS,
      };
      return value;
    })
    .catch((error) => {
      if (cachedOverview) return cachedOverview.value;
      throw error;
    })
    .finally(() => {
      overviewRequest = null;
    });

  return overviewRequest;
}
