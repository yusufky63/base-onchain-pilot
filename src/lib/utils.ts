import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatUnits, getAddress, isAddress, type Address } from "viem";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function shortenAddress(value: string, size = 4) {
  if (value.length < size * 2 + 4) return value;
  return `${value.slice(0, size + 2)}...${value.slice(-size)}`;
}

export function normalizeAddress(value: string) {
  if (!isAddress(value)) throw new Error("Enter a valid EVM address.");
  return getAddress(value);
}

export function parseAddressList(value: string): Address[] {
  const entries = value
    .split(/[\s,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
  const addresses = entries.map((entry) => normalizeAddress(entry));
  return [...new Map(addresses.map((address) => [address.toLowerCase(), address])).values()];
}

export function formatTokenAmount(
  value: bigint,
  decimals: number,
  maximumFractionDigits = 4,
) {
  const formatted = formatUnits(value, decimals);
  const [whole, fraction = ""] = formatted.split(".");
  const compactFraction = fraction
    .slice(0, maximumFractionDigits)
    .replace(/0+$/, "");
  const withSeparators = BigInt(whole).toLocaleString("en-US");

  return compactFraction
    ? `${withSeparators}.${compactFraction}`
    : withSeparators;
}

export function formatDateTime(value: number | string | Date) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function errorMessage(error: unknown) {
  if (error instanceof Error) {
    const short = error.message.split("\n")[0];
    if (short.includes("User rejected") || short.includes("user rejected")) {
      return "The wallet request was rejected.";
    }
    return short;
  }

  return "The operation could not be completed.";
}
