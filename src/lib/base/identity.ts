import "server-only";

import {
  encodePacked,
  getAddress,
  keccak256,
  namehash,
  parseAbi,
  toBytes,
  zeroAddress,
  type Address,
  type Hex,
} from "viem";

import { getBasePublicClient } from "@/lib/b20/client";
import { BASE_CHAIN_ID } from "@/lib/b20/constants";

const BASENAME_L2_RESOLVER =
  "0xC6d566A56A1aFf6508b41f6c90ff131615583BCD" as Address;

const basenameResolverAbi = parseAbi([
  "function name(bytes32 node) view returns (string)",
  "function addr(bytes32 node) view returns (address)",
]);

function reverseNode(address: Address): Hex {
  const coinType = ((0x80000000 | BASE_CHAIN_ID) >>> 0).toString(16);
  const addressNode = keccak256(toBytes(address.toLowerCase().slice(2)));
  return keccak256(
    encodePacked(
      ["bytes32", "bytes32"],
      [namehash(`${coinType}.reverse`), addressNode],
    ),
  );
}

export async function resolveBasename(address: Address) {
  const client = getBasePublicClient();
  try {
    const name = await client.readContract({
      address: BASENAME_L2_RESOLVER,
      abi: basenameResolverAbi,
      functionName: "name",
      args: [reverseNode(address)],
    });
    if (!name || !name.toLowerCase().endsWith(".base.eth")) return null;

    const resolvedAddress = await client.readContract({
      address: BASENAME_L2_RESOLVER,
      abi: basenameResolverAbi,
      functionName: "addr",
      args: [namehash(name)],
    });
    return getAddress(resolvedAddress) === getAddress(address) ? name : null;
  } catch {
    return null;
  }
}

export async function resolveBasenameAddress(name: string) {
  const normalizedName = name.trim().toLowerCase();
  if (
    !normalizedName.endsWith(".base.eth") ||
    normalizedName.length > 255 ||
    /[\u0000-\u001f\u007f]/.test(normalizedName)
  ) {
    return null;
  }

  try {
    const resolvedAddress = await getBasePublicClient().readContract({
      address: BASENAME_L2_RESOLVER,
      abi: basenameResolverAbi,
      functionName: "addr",
      args: [namehash(normalizedName)],
    });
    return resolvedAddress === zeroAddress ? null : getAddress(resolvedAddress);
  } catch {
    return null;
  }
}
