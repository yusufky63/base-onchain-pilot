import type { B20OverviewSnapshot } from "@/lib/b20/types";

type B20OverviewApiResponse = {
  protocolStatus: {
    asset: boolean;
    stablecoin: boolean;
    blockNumber: string;
  };
  recentTokens: Array<
    Omit<B20OverviewSnapshot["recentTokens"][number], "blockNumber"> & {
      blockNumber: string;
    }
  >;
  fromBlock: string;
  fetchedAt: string;
};

export async function fetchB20Overview(): Promise<B20OverviewSnapshot> {
  const response = await fetch("/api/b20/overview", {
    headers: { Accept: "application/json" },
  });
  const payload = (await response.json()) as
    | B20OverviewApiResponse
    | { error?: string };

  if (!response.ok || !("protocolStatus" in payload)) {
    throw new Error(
      "error" in payload && payload.error
        ? payload.error
        : "B20 overview is temporarily unavailable.",
    );
  }

  return {
    protocolStatus: {
      ...payload.protocolStatus,
      blockNumber: BigInt(payload.protocolStatus.blockNumber),
    },
    recentTokens: payload.recentTokens.map((token) => ({
      ...token,
      blockNumber: BigInt(token.blockNumber),
    })),
    fromBlock: BigInt(payload.fromBlock),
    fetchedAt: payload.fetchedAt,
  };
}
