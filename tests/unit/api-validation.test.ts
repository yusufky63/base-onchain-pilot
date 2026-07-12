import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

import { GET as analytics } from "@/app/api/b20/analytics/route";
import { GET as search } from "@/app/api/b20/search/route";
import { GET as walletTokens } from "@/app/api/b20/wallet-tokens/route";
import { GET as identity } from "@/app/api/base/identity/route";
import { GET as portfolio } from "@/app/api/base/portfolio/route";

async function readError(response: Response) {
  return (await response.json()) as { error: string };
}

describe("public API validation", () => {
  it("rejects invalid analytics inputs", async () => {
    const invalidAddress = await analytics(
      new NextRequest("http://localhost/api/b20/analytics?address=nope"),
    );
    expect(invalidAddress.status).toBe(400);
    expect((await readError(invalidAddress)).error).toContain("valid Base");

    const invalidRange = await analytics(
      new NextRequest(
        `http://localhost/api/b20/analytics?address=${account}&range=year`,
      ),
    );
    expect(invalidRange.status).toBe(400);
  });

  it("bounds search input before calling an upstream indexer", async () => {
    const response = await search(
      new NextRequest("http://localhost/api/b20/search?query=a"),
    );
    expect(response.status).toBe(400);
    expect((await readError(response)).error).toContain("between 2 and 80");
  });

  it("rejects invalid wallet and portfolio addresses", async () => {
    const walletResponse = await walletTokens(
      new NextRequest("http://localhost/api/b20/wallet-tokens?address=x"),
    );
    const portfolioResponse = await portfolio(
      new NextRequest("http://localhost/api/base/portfolio?address=x"),
    );
    expect(walletResponse.status).toBe(400);
    expect(portfolioResponse.status).toBe(400);
  });

  it("rejects malformed Basenames without an RPC request", async () => {
    const response = await identity(
      new NextRequest("http://localhost/api/base/identity?name=not-a-basename"),
    );
    expect(response.status).toBe(404);
  });
});

const account = "0x0000000000000000000000000000000000000001";
