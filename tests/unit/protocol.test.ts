import { describe, expect, it } from "vitest";
import { decodeFunctionData, type Address } from "viem";

import { b20AssetAbi, b20TokenAbi } from "@/lib/b20/abi";
import {
  detectB20Variant,
  detectPolicyType,
  encodeTokenAction,
  memoToBytes32,
} from "@/lib/b20/client";

const account = "0x0000000000000000000000000000000000000001";

describe("B20 protocol encoding", () => {
  it("reads the variant byte encoded in a B20 address", () => {
    expect(
      detectB20Variant(
        "0xB200000000000000000000000000000000000001" as Address,
      ),
    ).toBe("asset");
    expect(
      detectB20Variant(
        "0xB200000000000000000001000000000000000001" as Address,
      ),
    ).toBe("stablecoin");
  });

  it("encodes granular pause and Asset announcement calls", () => {
    const pause = decodeFunctionData({
      abi: b20TokenAbi,
      data: encodeTokenAction({ kind: "pause", features: [0, 2] }),
    });
    expect(pause.functionName).toBe("pause");
    expect(pause.args).toEqual([[0, 2]]);

    const announcement = decodeFunctionData({
      abi: b20AssetAbi,
      data: encodeTokenAction({
        kind: "announce",
        internalCalls: [],
        id: "supply-1",
        description: "Scheduled issuance",
        uri: "https://example.com/notice",
      }),
    });
    expect(announcement.functionName).toBe("announce");
    expect(announcement.args?.[1]).toBe("supply-1");
  });

  it("encodes memo transfers and enforces the bytes32 limit", () => {
    const memo = memoToBytes32("invoice-42");
    const transfer = decodeFunctionData({
      abi: b20TokenAbi,
      data: encodeTokenAction({
        kind: "transfer-with-memo",
        recipient: account,
        amount: 42n,
        memo,
      }),
    });
    expect(transfer.functionName).toBe("transferWithMemo");
    expect(transfer.args?.[1]).toBe(42n);
    expect(() => memoToBytes32("a".repeat(33))).toThrow(
      "Memo must be 32 bytes or shorter.",
    );
  });

  it("decodes policy type from the uint64 high byte", () => {
    expect(detectPolicyType(2n)).toBe("blocklist");
    expect(detectPolicyType((1n << 56n) | 2n)).toBe("allowlist");
  });
});
