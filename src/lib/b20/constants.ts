import { keccak256, toBytes, zeroHash, type Address, type Hex } from "viem";

export const BASE_CHAIN_ID = 8453;
export const BASE_CHAIN_HEX = "0x2105";
export const BASE_EXPLORER_URL = "https://basescan.org";
export const DEFAULT_BASE_RPC_URL = "https://mainnet.base.org";
export const BASE_PUBLIC_RPC_URLS = [
  "https://base.drpc.org",
  DEFAULT_BASE_RPC_URL,
  "https://base-rpc.publicnode.com",
] as const;

export function getBaseRpcUrls() {
  const primary = process.env.NEXT_PUBLIC_BASE_RPC_URL?.trim();
  const additional = process.env.NEXT_PUBLIC_BASE_RPC_URLS?.split(",")
    .map((url) => url.trim())
    .filter(Boolean);

  return [
    ...new Set([
      ...(primary ? [primary] : []),
      ...(additional ?? []),
      ...BASE_PUBLIC_RPC_URLS,
    ]),
  ];
}

export const B20_FACTORY_ADDRESS =
  "0xB20f000000000000000000000000000000000000" as Address;
export const B20_ACTIVATION_REGISTRY_ADDRESS =
  "0x8453000000000000000000000000000000000001" as Address;
export const B20_POLICY_REGISTRY_ADDRESS =
  "0x8453000000000000000000000000000000000002" as Address;

export const B20_FEATURES = {
  asset: keccak256(toBytes("base.b20_asset")),
  stablecoin: keccak256(toBytes("base.b20_stablecoin")),
} as const;

export const B20_ROLES = {
  admin: zeroHash,
  mint: keccak256(toBytes("MINT_ROLE")),
  burn: keccak256(toBytes("BURN_ROLE")),
  burnBlocked: keccak256(toBytes("BURN_BLOCKED_ROLE")),
  pause: keccak256(toBytes("PAUSE_ROLE")),
  unpause: keccak256(toBytes("UNPAUSE_ROLE")),
  metadata: keccak256(toBytes("METADATA_ROLE")),
  operator: keccak256(toBytes("OPERATOR_ROLE")),
} as const satisfies Record<string, Hex>;

export const B20_POLICY_SCOPES = {
  transferSender: keccak256(toBytes("TRANSFER_SENDER_POLICY")),
  transferReceiver: keccak256(toBytes("TRANSFER_RECEIVER_POLICY")),
  transferExecutor: keccak256(toBytes("TRANSFER_EXECUTOR_POLICY")),
  mintReceiver: keccak256(toBytes("MINT_RECEIVER_POLICY")),
} as const satisfies Record<string, Hex>;

export const MAX_UINT128 = BigInt("340282366920938463463374607431768211455");
export const WAD_PRECISION = 10n ** 18n;

export const B20_POLICY_TYPES = {
  blocklist: 0,
  allowlist: 1,
} as const;

export const ALWAYS_ALLOW_POLICY_ID = 0n;
export const ALWAYS_BLOCK_POLICY_ID = (1n << 56n) | 1n;

export const PAUSABLE_FEATURES = {
  transfer: 0,
  mint: 1,
  burn: 2,
} as const;
