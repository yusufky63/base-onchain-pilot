import { getAddress, isAddress, type Address } from "viem";

import { OnchainPilotApp } from "@/components/onchain-pilot-app";
import { WalletProvider } from "@/components/providers/wallet-provider";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{
    token?: string | string[];
  }>;
}) {
  const resolvedSearchParams = await searchParams;
  const tokenValue = resolvedSearchParams.token;
  const initialTokenAddress: Address | null =
    typeof tokenValue === "string" && isAddress(tokenValue)
      ? getAddress(tokenValue)
      : null;

  return (
    <WalletProvider>
      <OnchainPilotApp initialTokenAddress={initialTokenAddress} />
    </WalletProvider>
  );
}
