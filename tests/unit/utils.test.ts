import { describe, expect, it } from "vitest";

import {
  errorMessage,
  formatDateTime,
  formatTokenAmount,
  normalizeAddress,
  parseAddressList,
  shortenAddress,
} from "@/lib/utils";

const address = "0x0000000000000000000000000000000000000001";

describe("address utilities", () => {
  it("shortens long values without changing short labels", () => {
    expect(shortenAddress(address)).toBe("0x0000...0001");
    expect(shortenAddress("Base", 4)).toBe("Base");
  });

  it("normalizes and deduplicates address lists", () => {
    expect(normalizeAddress(address.toUpperCase().replace("0X", "0x"))).toBe(
      address,
    );
    expect(parseAddressList(`${address}, ${address};\n${address}`)).toEqual([
      address,
    ]);
  });

  it("rejects malformed addresses", () => {
    expect(() => normalizeAddress("not-an-address")).toThrow(
      "Enter a valid EVM address.",
    );
  });
});

describe("display utilities", () => {
  it("formats token values without Number precision loss", () => {
    expect(formatTokenAmount(1_234_567_890_123_456_789n, 6)).toBe(
      "1,234,567,890,123.4567",
    );
    expect(
      formatTokenAmount(340_282_366_920_938_463_463_374_607_431n, 0),
    ).toBe("340,282,366,920,938,463,463,374,607,431");
    expect(formatTokenAmount(10_000n, 4)).toBe("1");
  });

  it("formats dates and user-facing errors", () => {
    expect(formatDateTime("2026-01-02T03:04:00.000Z")).toMatch(
      /Jan 02.*\d{2}:\d{2}/,
    );
    expect(errorMessage(new Error("User rejected the request\nDetails"))).toBe(
      "The wallet request was rejected.",
    );
    expect(errorMessage(new Error("RPC failed\nDetails"))).toBe("RPC failed");
    expect(errorMessage("unknown")).toBe(
      "The operation could not be completed.",
    );
  });
});
