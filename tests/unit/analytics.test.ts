import { describe, expect, it } from "vitest";

import { isGeckoPoolIdentifier } from "@/lib/b20/analytics";

describe("market identifiers", () => {
  it("accepts contract pools and Uniswap v4 bytes32 pool IDs", () => {
    expect(
      isGeckoPoolIdentifier(
        "0x0000000000000000000000000000000000000001",
      ),
    ).toBe(true);
    expect(
      isGeckoPoolIdentifier(
        "0x58da1897e16b98cf7021cf738370f1747bc1d874257c11716d479f731499eb86",
      ),
    ).toBe(true);
    expect(isGeckoPoolIdentifier("0x1234")).toBe(false);
  });
});
