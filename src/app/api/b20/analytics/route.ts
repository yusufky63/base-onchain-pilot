import { NextRequest, NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";

import {
  B20_ANALYTICS_RANGES,
  type B20AnalyticsRange,
} from "@/lib/b20/analytics";
import { getB20TokenAnalytics } from "@/lib/b20/analytics-server";
import { logServerError } from "@/lib/server/logging";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const addressValue = request.nextUrl.searchParams.get("address") || "";
  const rangeValue = request.nextUrl.searchParams.get("range") || "24h";

  if (!isAddress(addressValue)) {
    return NextResponse.json(
      { error: "A valid Base token address is required." },
      { status: 400 },
    );
  }

  if (!B20_ANALYTICS_RANGES.includes(rangeValue as B20AnalyticsRange)) {
    return NextResponse.json(
      { error: "Unsupported analytics range." },
      { status: 400 },
    );
  }

  try {
    const analytics = await getB20TokenAnalytics(
      getAddress(addressValue),
      rangeValue as B20AnalyticsRange,
    );
    return NextResponse.json(analytics, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
      },
    });
  } catch (error) {
    logServerError("api.b20.analytics", error);
    return NextResponse.json(
      { error: "Token analytics are temporarily unavailable." },
      { status: 502 },
    );
  }
}
