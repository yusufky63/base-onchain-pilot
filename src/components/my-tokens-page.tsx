"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Database,
  ExternalLink,
  RefreshCw,
  Search,
  WalletCards,
} from "lucide-react";
import type { Address } from "viem";

import { useWallet } from "@/components/providers/wallet-provider";
import { Button } from "@/components/ui/button";
import { BASE_EXPLORER_URL } from "@/lib/b20/constants";
import type { WalletB20Scan, WalletB20Token } from "@/lib/b20/discovery";
import type {
  B20Token,
  StoredToken,
  TransactionReceiptSummary,
} from "@/lib/b20/types";
import { formatDateTime, formatTokenAmount, shortenAddress } from "@/lib/utils";

type MyTokenRow = {
  address: Address;
  name: string;
  symbol: string;
  decimals: number;
  balanceRaw: string | null;
  sources: Set<string>;
};

const STORED_SOURCE_LABELS: Record<StoredToken["source"], string> = {
  created: "Created",
  imported: "Saved",
  discovered: "Discovered",
};

function formatBalance(token: MyTokenRow) {
  if (token.balanceRaw === null) return "--";
  try {
    return formatTokenAmount(BigInt(token.balanceRaw), token.decimals, 4);
  } catch {
    return "--";
  }
}

export function MyTokensPage({
  activeToken,
  storedTokens,
  receipts,
  onOpenToken,
}: {
  activeToken: B20Token | null;
  storedTokens: StoredToken[];
  receipts: TransactionReceiptSummary[];
  onOpenToken: (address: Address) => void;
}) {
  const wallet = useWallet();
  const [scan, setScan] = useState<WalletB20Scan | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">(
    wallet.address ? "loading" : "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!wallet.address) return;
    const controller = new AbortController();
    let active = true;
    const query = new URLSearchParams({ address: wallet.address });

    void fetch(`/api/b20/wallet-tokens?${query}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = (await response.json()) as WalletB20Scan | { error?: string };
        if (!response.ok) {
          throw new Error(
            "error" in body && body.error
              ? body.error
              : "Wallet token scan failed.",
          );
        }
        return body as WalletB20Scan;
      })
      .then((result) => {
        if (!active) return;
        setScan(result);
        setStatus("ready");
      })
      .catch((scanError: unknown) => {
        if (!active || controller.signal.aborted) return;
        setStatus("error");
        setError(
          scanError instanceof Error
            ? scanError.message
            : "Wallet token scanning is unavailable.",
        );
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [refreshKey, wallet.address]);

  const tokens = useMemo(() => {
    const rows = new Map<string, MyTokenRow>();
    const upsert = (
      address: Address,
      source: string,
      metadata?: WalletB20Token | B20Token,
    ) => {
      const key = address.toLowerCase();
      const current = rows.get(key);
      const isWalletToken = metadata && "balanceRaw" in metadata;
      rows.set(key, {
        address,
        name: metadata?.name || current?.name || "Saved B20 token",
        symbol: metadata?.symbol || current?.symbol || "B20",
        decimals: metadata?.decimals ?? current?.decimals ?? 18,
        balanceRaw: isWalletToken
          ? metadata.balanceRaw
          : current?.balanceRaw ?? null,
        sources: new Set([...(current?.sources ?? []), source]),
      });
    };

    for (const token of scan?.tokens ?? []) {
      upsert(token.address, "Wallet balance", token);
    }
    for (const token of storedTokens) {
      upsert(token.address, STORED_SOURCE_LABELS[token.source]);
    }
    for (const receipt of receipts) {
      if (receipt.type === "create" && receipt.tokenAddress) {
        upsert(receipt.tokenAddress, "Created");
      }
    }
    if (activeToken) {
      upsert(activeToken.address, "Workspace", activeToken);
    }

    return [...rows.values()].sort((left, right) => {
      const leftWallet = left.sources.has("Wallet balance") ? 1 : 0;
      const rightWallet = right.sources.has("Wallet balance") ? 1 : 0;
      if (leftWallet !== rightWallet) return rightWallet - leftWallet;
      return left.symbol.localeCompare(right.symbol);
    });
  }, [activeToken, receipts, scan?.tokens, storedTokens]);

  const walletHeldCount = tokens.filter((token) =>
    token.sources.has("Wallet balance"),
  ).length;
  const refresh = () => {
    if (!wallet.address) return;
    setStatus("loading");
    setError(null);
    setRefreshKey((value) => value + 1);
  };

  return (
    <section className="canvas-section my-tokens-page">
      <header className="section-heading page-heading">
        <div>
          <p className="eyebrow">Wallet portfolio</p>
          <h1>My tokens</h1>
          <p className="section-description">
            Saved assets and B20 balances discovered for the connected wallet
          </p>
        </div>
        <Button
          disabled={!wallet.address || status === "loading"}
          onClick={refresh}
          size="sm"
          variant="secondary"
        >
          <RefreshCw className={status === "loading" ? "spin" : undefined} size={16} />
          Scan again
        </Button>
      </header>

      <div className="my-token-status-band">
        <div><span>Known B20</span><strong>{tokens.length}</strong><small>Wallet and workspace</small></div>
        <div><span>Wallet-held</span><strong>{wallet.address ? walletHeldCount : "--"}</strong><small>{wallet.address ? wallet.basename || shortenAddress(wallet.address, 5) : "Connect wallet to scan"}</small></div>
        <div><span>Saved locally</span><strong>{storedTokens.length}</strong><small>This browser workspace</small></div>
        <div title={scan ? `Updated ${formatDateTime(scan.fetchedAt)}` : undefined}><span>Assets checked</span><strong>{scan ? scan.scannedTokenCount.toLocaleString("en-US") : "--"}</strong><small>{scan ? `${scan.indexedTokenCount} indexed + ${scan.recentB20Count} recent` : status === "loading" ? "Scanning Base" : "Indexer and RPC"}</small></div>
      </div>

      {!wallet.address ? (
        <div className="my-token-notice">
          <WalletCards size={19} />
          <div><strong>Wallet scan is ready</strong><span>Connect a wallet to discover B20 token balances automatically. Saved workspace tokens remain available below.</span></div>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="my-token-notice my-token-notice-error">
          <Search size={19} />
          <div><strong>Automatic scan unavailable</strong><span>{error} Saved workspace tokens are still shown.</span></div>
          <Button onClick={refresh} size="sm" variant="secondary">Retry</Button>
        </div>
      ) : null}

      {tokens.length ? (
        <div className="my-token-table" role="table" aria-label="My B20 tokens">
          <div className="my-token-table-head" role="row">
            <span role="columnheader">Token</span>
            <span role="columnheader">Balance</span>
            <span role="columnheader">Found through</span>
            <span role="columnheader">Address</span>
            <span role="columnheader"><span className="sr-only">Actions</span></span>
          </div>
          {tokens.map((token) => (
            <div className="my-token-row" key={token.address} role="row">
              <div className="my-token-identity" role="cell">
                <span className="mini-token-glyph">{token.symbol.slice(0, 2)}</span>
                <span><strong>{token.name}</strong><small>{token.symbol}</small></span>
              </div>
              <div className="my-token-balance" role="cell"><strong>{formatBalance(token)}</strong><small>{token.balanceRaw === null ? "Open to read onchain" : token.symbol}</small></div>
              <div className="my-token-sources" role="cell">{[...token.sources].map((source) => <span key={source}>{source}</span>)}</div>
              <code role="cell">{shortenAddress(token.address, 7)}</code>
              <div className="my-token-actions" role="cell">
                <a aria-label={`Open ${token.symbol} on BaseScan`} href={`${BASE_EXPLORER_URL}/token/${token.address}`} rel="noreferrer" target="_blank"><ExternalLink size={15} /></a>
                <Button aria-label={`Open ${token.symbol} token`} onClick={() => onOpenToken(token.address)} size="icon" title="Open token" variant="secondary"><ArrowUpRight size={16} /></Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="my-token-empty">
          <Database size={24} />
          <div><strong>No B20 tokens found</strong><span>{status === "loading" ? "Scanning wallet balances and local workspace..." : "Create, add, or receive a B20 token to see it here."}</span></div>
        </div>
      )}
    </section>
  );
}
