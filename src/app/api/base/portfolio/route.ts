import { NextRequest, NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";

import { getBasePortfolioSnapshot } from "@/lib/base/portfolio";
import { logServerError } from "@/lib/server/logging";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const addressValue = request.nextUrl.searchParams.get("address") || "";
  if (!isAddress(addressValue)) {
    return NextResponse.json(
      { error: "A valid Base address is required." },
      { status: 400 },
    );
  }

  try {
    const portfolio = await getBasePortfolioSnapshot(getAddress(addressValue));
    return NextResponse.json(portfolio, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    logServerError("api.base.portfolio", error);
    return NextResponse.json(
      {
        error: "Portfolio data is temporarily unavailable.",
        ...(process.env.NODE_ENV === "development" && error instanceof Error
          ? { details: error.message }
          : {}),
      },
      { status: 502 },
    );
  }
}
