import { NextRequest, NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";

import {
  resolveBasename,
  resolveBasenameAddress,
} from "@/lib/base/identity";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const addressValue = request.nextUrl.searchParams.get("address") || "";
  const nameValue = request.nextUrl.searchParams.get("name") || "";

  if (nameValue) {
    const address = await resolveBasenameAddress(nameValue);
    if (!address) {
      return NextResponse.json(
        { error: "This Basename does not resolve to a Base address." },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { address, basename: nameValue.trim().toLowerCase() },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900",
        },
      },
    );
  }

  if (!isAddress(addressValue)) {
    return NextResponse.json(
      { error: "A valid Base address is required." },
      { status: 400 },
    );
  }

  const address = getAddress(addressValue);
  const basename = await resolveBasename(address);
  return NextResponse.json(
    { address, basename },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900",
      },
    },
  );
}
