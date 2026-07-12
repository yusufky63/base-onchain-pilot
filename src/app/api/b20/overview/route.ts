import { NextResponse } from "next/server";

import { getB20OverviewSnapshot } from "@/lib/b20/overview-server";
import { logServerError } from "@/lib/server/logging";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const overview = await getB20OverviewSnapshot();
    return NextResponse.json(
      {
        protocolStatus: {
          ...overview.protocolStatus,
          blockNumber: overview.protocolStatus.blockNumber.toString(),
        },
        recentTokens: overview.recentTokens.map((token) => ({
          ...token,
          blockNumber: token.blockNumber.toString(),
        })),
        fromBlock: overview.fromBlock.toString(),
        fetchedAt: overview.fetchedAt,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60",
        },
      },
    );
  } catch (error) {
    logServerError("api.b20.overview", error);
    return NextResponse.json(
      {
        error: "B20 overview is temporarily unavailable.",
        ...(process.env.NODE_ENV === "development" && error instanceof Error
          ? { details: error.message }
          : {}),
      },
      { status: 502 },
    );
  }
}
