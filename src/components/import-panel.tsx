"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  LoaderCircle,
  ScanSearch,
  ShieldCheck,
} from "lucide-react";
import { isAddress, type Address } from "viem";

import { useWallet } from "@/components/providers/wallet-provider";
import { Button } from "@/components/ui/button";
import { inspectB20Token } from "@/lib/b20/client";
import { BASE_EXPLORER_URL, MAX_UINT128 } from "@/lib/b20/constants";
import type {
  B20SearchResponse,
  B20SearchResult,
} from "@/lib/b20/search";
import type { B20Token } from "@/lib/b20/types";
import {
  errorMessage,
  formatTokenAmount,
  normalizeAddress,
  shortenAddress,
} from "@/lib/utils";

function formatMarketUsd(value: number | null) {
  if (value === null) return "--";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: Math.abs(value) >= 1_000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(value) >= 1 ? 4 : 8,
  }).format(value);
}

function formatMarketChange(value: number | null) {
  if (value === null) return "--";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function ImportPanel({
  initialAddress,
  onImported,
}: {
  initialAddress?: Address | null;
  onImported: (token: B20Token) => void;
}) {
  const wallet = useWallet();
  const [address, setAddress] = useState(initialAddress || "");
  const [token, setToken] = useState<B20Token | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<B20SearchResult[]>([]);
  const [searchStatus, setSearchStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");

  useEffect(() => {
    const query = address.trim();
    if (query.length < 2 || isAddress(query)) return;

    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => {
      setSearchStatus("loading");
      const params = new URLSearchParams({ query });
      void fetch(`/api/b20/search?${params}`, { signal: controller.signal })
        .then(async (response) => {
          const body = (await response.json()) as
            | B20SearchResponse
            | { error?: string };
          if (!response.ok) {
            throw new Error(
              "error" in body && body.error
                ? body.error
                : "Token search failed.",
            );
          }
          return body as B20SearchResponse;
        })
        .then((body) => {
          if (!active) return;
          setSearchResults(body.results);
          setSearchStatus("ready");
        })
        .catch(() => {
          if (!active || controller.signal.aborted) return;
          setSearchResults([]);
          setSearchStatus("error");
        });
    }, 350);

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [address]);

  const inspect = async (target = address) => {
    try {
      setLoading(true);
      setError(null);
      setToken(null);
      const normalized = normalizeAddress(target);
      const result = await inspectB20Token(normalized, wallet.address);
      setToken(result);
    } catch (inspectionError) {
      setError(errorMessage(inspectionError));
    } finally {
      setLoading(false);
    }
  };

  const activeRoles = token
    ? Object.entries(token.roles)
        .filter(([, active]) => active)
        .map(([role]) => role)
    : [];

  return (
    <section className="canvas-section import-section">
      <header className="section-heading page-heading">
        <div>
          <p className="eyebrow">Inspect</p>
          <h1>Add existing B20</h1>
          <p className="section-description">
            Verify a canonical B20 address and resolve wallet permissions onchain
          </p>
        </div>
        <ScanSearch size={22} />
      </header>

      <div className="import-search-band">
        <label className="field import-address-field">
          <span>B20 address, name, or symbol</span>
          <input
            className="mono-input"
            onChange={(event) => {
              setAddress(event.target.value);
              setToken(null);
              setError(null);
              setSearchResults([]);
              setSearchStatus("idle");
            }}
            placeholder="0xB200..., token name, or symbol"
            value={address}
          />
        </label>
        <Button
          disabled={loading || !isAddress(address.trim())}
          onClick={() => void inspect()}
        >
          {loading ? <LoaderCircle className="spin" size={17} /> : <ScanSearch size={17} />}
          {loading ? "Inspecting" : "Inspect address"}
        </Button>
      </div>

      {searchStatus !== "idle" ? (
        <section
          aria-label="B20 market search results"
          className="market-token-search"
        >
          <header>
            <div><span>Market search</span><strong>GeckoTerminal / Base</strong></div>
            {searchStatus === "loading" ? <LoaderCircle className="spin" size={15} /> : <span>{searchResults.length} found</span>}
          </header>
          {searchStatus === "loading" ? (
            <div aria-label="Searching GeckoTerminal" className="market-search-loading" role="status"><span /><span /><span /></div>
          ) : searchStatus === "error" ? (
            <div className="market-search-empty"><strong>Market search unavailable</strong><span>Paste a B20 contract address to inspect it directly.</span></div>
          ) : searchResults.length ? (
            <div className="market-search-results">
              {searchResults.map((result) => (
                <button
                  key={result.address}
                  onClick={() => {
                    setAddress(result.address);
                    setSearchResults([]);
                    setSearchStatus("idle");
                    void inspect(result.address);
                  }}
                  type="button"
                >
                  <span className="mini-token-glyph">{result.symbol.slice(0, 2)}</span>
                  <span className="market-search-identity"><strong>{result.name}</strong><small>{result.symbol} / {shortenAddress(result.address, 6)}</small></span>
                  <span className="market-search-value"><strong>{formatMarketUsd(result.priceUsd)}</strong><small className={(result.priceChange24h ?? 0) < 0 ? "negative" : "positive"}>{formatMarketChange(result.priceChange24h)} 24h</small></span>
                  <span className="market-search-liquidity"><small>Liquidity</small><strong>{formatMarketUsd(result.liquidityUsd)}</strong></span>
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
          ) : (
            <div className="market-search-empty"><strong>No market-indexed B20 found</strong><span>Tokens without a DEX pool can still be opened by contract address.</span></div>
          )}
        </section>
      ) : null}

      {error ? <p className="inline-error import-error">{error}</p> : null}

      {token ? (
        <div className="inspection-result">
          <section className="inspection-primary">
            <div className="token-identity large-token-identity">
              <span className="token-glyph">{token.symbol.slice(0, 2)}</span>
              <div>
                <span className="verified-line"><ShieldCheck size={14} /> Canonical B20</span>
                <h2>{token.name}</h2>
                <p>{token.symbol} / {token.variant === "asset" ? "Asset" : "Stablecoin"}</p>
              </div>
            </div>
            <a
              className="address-link"
              href={`${BASE_EXPLORER_URL}/token/${token.address}`}
              rel="noreferrer"
              target="_blank"
            >
              <code>{token.address}</code>
              <ExternalLink size={15} />
            </a>
          </section>

          <section className="inspection-metrics">
            <div>
              <span>Total supply</span>
              <strong>{formatTokenAmount(token.totalSupply, token.decimals)} {token.symbol}</strong>
            </div>
            <div>
              <span>Supply cap</span>
              <strong>
                {token.supplyCap === MAX_UINT128
                  ? "Unbounded"
                  : `${formatTokenAmount(token.supplyCap, token.decimals)} ${token.symbol}`}
              </strong>
            </div>
            <div>
              <span>Paused surfaces</span>
              <strong>{token.pausedFeatures.length || "None"}</strong>
            </div>
            <div>
              <span>Your access</span>
              <strong>{activeRoles.length ? `${activeRoles.length} roles` : "Viewer"}</strong>
            </div>
          </section>

          <section className="inspection-permissions">
            <div className="inspection-title-row">
              <div>
                <p className="eyebrow">Permission resolver</p>
                <h3>{wallet.address ? wallet.basename || shortenAddress(wallet.address, 6) : "Wallet not connected"}</h3>
              </div>
              <CheckCircle2 size={18} />
            </div>
            <div className="role-grid">
              {Object.entries(token.roles).map(([role, active]) => (
                <span className={active ? "role-active" : "role-inactive"} key={role}>
                  {role}
                  {active ? <CheckCircle2 size={13} /> : null}
                </span>
              ))}
            </div>
          </section>

          <footer className="inspection-actions">
            <p>
              The token remains in its current wallet and contracts. This adds an operational view only.
            </p>
            <Button onClick={() => onImported(token)}>
              Add to workspace
              <ArrowRight size={17} />
            </Button>
          </footer>
        </div>
      ) : (
        <div className="inspection-empty">
          <span className="inspection-target"><ScanSearch size={30} /></span>
          <div>
            <strong>Waiting for a B20 address</strong>
            <span>Factory origin, variant, state, policies, and wallet roles will be resolved.</span>
          </div>
        </div>
      )}
    </section>
  );
}
