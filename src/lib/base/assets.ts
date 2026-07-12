import {
  createWalletClient,
  custom,
  encodeFunctionData,
  erc20Abi,
  formatEther,
  parseAbi,
  type Address,
  type EIP1193Provider,
} from "viem";
import { base } from "viem/chains";

import { getBasePublicClient } from "@/lib/b20/client";

export const BASE_USDC_ADDRESS =
  "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as Address;
export const BASE_WETH_ADDRESS =
  "0x4200000000000000000000000000000000000006" as Address;
export const BASE_GAS_PRICE_ORACLE_ADDRESS =
  "0x420000000000000000000000000000000000000F" as Address;

const gasPriceOracleAbi = parseAbi([
  "function getL1FeeUpperBound(uint256 txSize) view returns (uint256)",
]);

export const BASE_CORE_ASSETS = {
  ETH: {
    id: "ETH",
    name: "Ether",
    symbol: "ETH",
    decimals: 18,
    address: null,
  },
  USDC: {
    id: "USDC",
    name: "USD Coin",
    symbol: "USDC",
    decimals: 6,
    address: BASE_USDC_ADDRESS,
  },
} as const;

export type BaseCoreAssetId = keyof typeof BASE_CORE_ASSETS;

export type BaseTransfer = {
  asset: BaseCoreAssetId;
  sender: Address;
  recipient: Address;
  amount: bigint;
};

function encodeTransfer(transfer: BaseTransfer) {
  if (transfer.asset === "ETH") {
    return {
      to: transfer.recipient,
      value: transfer.amount,
      data: undefined,
    };
  }

  return {
    to: BASE_USDC_ADDRESS,
    value: 0n,
    data: encodeFunctionData({
      abi: erc20Abi,
      functionName: "transfer",
      args: [transfer.recipient, transfer.amount],
    }),
  };
}

export async function previewBaseTransfer(transfer: BaseTransfer) {
  const client = getBasePublicClient();
  const transaction = encodeTransfer(transfer);
  const dataBytes = transaction.data ? (transaction.data.length - 2) / 2 : 0;
  const approximateSignedTxSize = BigInt(160 + dataBytes);

  await client.call({
    account: transfer.sender,
    to: transaction.to,
    value: transaction.value,
    data: transaction.data,
  });

  const [gas, gasPrice, l1FeeWei] = await Promise.all([
    client.estimateGas({
      account: transfer.sender,
      to: transaction.to,
      value: transaction.value,
      data: transaction.data,
    }),
    client.getGasPrice(),
    client
      .readContract({
        address: BASE_GAS_PRICE_ORACLE_ADDRESS,
        abi: gasPriceOracleAbi,
        functionName: "getL1FeeUpperBound",
        args: [approximateSignedTxSize],
      })
      .catch(() => null),
  ]);
  const l2FeeWei = gas * gasPrice;

  return {
    gas,
    l2FeeWei,
    l2FeeEth: formatEther(l2FeeWei),
    l1FeeWei,
    l1FeeEth: l1FeeWei === null ? null : formatEther(l1FeeWei),
  };
}

export async function executeBaseTransfer(
  transfer: BaseTransfer,
  provider: EIP1193Provider,
) {
  const client = getBasePublicClient();
  const transaction = encodeTransfer(transfer);

  await client.call({
    account: transfer.sender,
    to: transaction.to,
    value: transaction.value,
    data: transaction.data,
  });

  const walletClient = createWalletClient({
    account: transfer.sender,
    chain: base,
    transport: custom(provider),
  });
  const hash = await walletClient.sendTransaction({
    account: transfer.sender,
    chain: base,
    to: transaction.to,
    value: transaction.value,
    data: transaction.data,
  });
  const receipt = await client.waitForTransactionReceipt({ hash });

  if (receipt.status !== "success") {
    throw new Error("The transfer failed on Base.");
  }

  return { hash, receipt };
}
