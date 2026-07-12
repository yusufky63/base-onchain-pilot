import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchB20Overview } from "@/lib/b20/overview";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("B20 overview API boundary", () => {
  it("converts serialized block values back to bigint", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            protocolStatus: {
              asset: true,
              stablecoin: false,
              blockNumber: "1234",
            },
            recentTokens: [
              {
                address: "0xB200000000000000000000000000000000000001",
                variant: "asset",
                name: "Pilot",
                symbol: "PLT",
                decimals: 18,
                blockNumber: "1200",
                transactionHash:
                  "0x0000000000000000000000000000000000000000000000000000000000000001",
              },
            ],
            fromBlock: "1000",
            fetchedAt: "2026-01-01T00:00:00.000Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const result = await fetchB20Overview();
    expect(result.protocolStatus.blockNumber).toBe(1234n);
    expect(result.recentTokens[0].blockNumber).toBe(1200n);
    expect(result.fromBlock).toBe(1000n);
  });

  it("surfaces API error messages", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "RPC unavailable" }), {
          status: 502,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(fetchB20Overview()).rejects.toThrow("RPC unavailable");
  });

  it("uses a stable fallback for malformed successful responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(fetchB20Overview()).rejects.toThrow(
      "B20 overview is temporarily unavailable.",
    );
  });
});
