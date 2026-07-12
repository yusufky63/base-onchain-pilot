import { afterEach, describe, expect, it } from "vitest";

import {
  ALWAYS_ALLOW_POLICY_ID,
  ALWAYS_BLOCK_POLICY_ID,
  BASE_PUBLIC_RPC_URLS,
  B20_ACTIVATION_REGISTRY_ADDRESS,
  B20_FACTORY_ADDRESS,
  B20_POLICY_REGISTRY_ADDRESS,
  getBaseRpcUrls,
} from "@/lib/b20/constants";

const originalPrimary = process.env.NEXT_PUBLIC_BASE_RPC_URL;
const originalFallbacks = process.env.NEXT_PUBLIC_BASE_RPC_URLS;

afterEach(() => {
  if (originalPrimary === undefined) {
    delete process.env.NEXT_PUBLIC_BASE_RPC_URL;
  } else {
    process.env.NEXT_PUBLIC_BASE_RPC_URL = originalPrimary;
  }
  if (originalFallbacks === undefined) {
    delete process.env.NEXT_PUBLIC_BASE_RPC_URLS;
  } else {
    process.env.NEXT_PUBLIC_BASE_RPC_URLS = originalFallbacks;
  }
});

describe("Base protocol constants", () => {
  it("matches the canonical B20 precompile addresses", () => {
    expect(B20_FACTORY_ADDRESS).toBe(
      "0xB20f000000000000000000000000000000000000",
    );
    expect(B20_ACTIVATION_REGISTRY_ADDRESS).toBe(
      "0x8453000000000000000000000000000000000001",
    );
    expect(B20_POLICY_REGISTRY_ADDRESS).toBe(
      "0x8453000000000000000000000000000000000002",
    );
    expect(ALWAYS_ALLOW_POLICY_ID).toBe(0n);
    expect(ALWAYS_BLOCK_POLICY_ID).toBe((1n << 56n) | 1n);
  });

  it("prioritizes configured RPCs and removes duplicates", () => {
    process.env.NEXT_PUBLIC_BASE_RPC_URL = " https://rpc.example ";
    process.env.NEXT_PUBLIC_BASE_RPC_URLS =
      "https://fallback.example, https://rpc.example, ,";

    expect(getBaseRpcUrls()).toEqual([
      "https://rpc.example",
      "https://fallback.example",
      ...BASE_PUBLIC_RPC_URLS,
    ]);
  });

  it("uses the built-in public pool when no override is present", () => {
    delete process.env.NEXT_PUBLIC_BASE_RPC_URL;
    delete process.env.NEXT_PUBLIC_BASE_RPC_URLS;
    expect(getBaseRpcUrls()).toEqual([...BASE_PUBLIC_RPC_URLS]);
  });
});
