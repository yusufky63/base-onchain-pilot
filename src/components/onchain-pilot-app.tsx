"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  BookOpenText,
  Boxes,
  FileSearch,
  LayoutDashboard,
  ListFilter,
  Plus,
  Radio,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { getAddress, isAddress, type Address } from "viem";

import { ActivityRail } from "@/components/activity-rail";
import { DashboardOverview } from "@/components/dashboard-overview";
import { useWallet } from "@/components/providers/wallet-provider";
import { WalletControl } from "@/components/wallet-control";
import { BASE_CHAIN_ID } from "@/lib/b20/constants";
import { fetchB20Overview } from "@/lib/b20/overview";
import type {
  B20Token,
  ProtocolStatus,
  RecentB20,
  StoredToken,
  TransactionReceiptSummary,
} from "@/lib/b20/types";
import { errorMessage, shortenAddress } from "@/lib/utils";

function DeferredViewLoading() {
  return (
    <div className="canvas-loading">
      <RefreshCw className="spin" size={22} />
      <span>Loading workspace</span>
    </div>
  );
}

const ActivityPage = dynamic(
  () => import("@/components/activity-page").then((module) => module.ActivityPage),
  { loading: DeferredViewLoading },
);
const HowItWorksPage = dynamic(
  () =>
    import("@/components/how-it-works-page").then(
      (module) => module.HowItWorksPage,
    ),
  { loading: DeferredViewLoading },
);
const ImportPanel = dynamic(
  () => import("@/components/import-panel").then((module) => module.ImportPanel),
  { loading: DeferredViewLoading },
);
const LaunchPanel = dynamic(
  () => import("@/components/launch-panel").then((module) => module.LaunchPanel),
  { loading: DeferredViewLoading },
);
const PolicyPage = dynamic(
  () => import("@/components/policy-page").then((module) => module.PolicyPage),
  { loading: DeferredViewLoading },
);
const TokenWorkspace = dynamic(
  () =>
    import("@/components/token-workspace").then(
      (module) => module.TokenWorkspace,
    ),
  { loading: DeferredViewLoading },
);
const WalletWorkspace = dynamic(
  () =>
    import("@/components/wallet-workspace").then(
      (module) => module.WalletWorkspace,
    ),
  { loading: DeferredViewLoading },
);

type AppView =
  | "dashboard"
  | "wallet"
  | "asset"
  | "create"
  | "import"
  | "activity"
  | "policies"
  | "how-it-works";

const TOKEN_STORAGE_KEY = "onchain-pilot:b20-tokens";
const RECEIPT_STORAGE_KEY = "onchain-pilot:receipts";
const CREATED_TOKEN_INSPECTION_ATTEMPTS = 6;
const CREATED_TOKEN_RETRY_BASE_DELAY_MS = 700;

function readStoredTokens(): StoredToken[] {
  try {
    const value = localStorage.getItem(TOKEN_STORAGE_KEY);
    return value ? (JSON.parse(value) as StoredToken[]) : [];
  } catch {
    return [];
  }
}

function readReceipts(): TransactionReceiptSummary[] {
  try {
    const value = localStorage.getItem(RECEIPT_STORAGE_KEY);
    return value ? (JSON.parse(value) as TransactionReceiptSummary[]) : [];
  } catch {
    return [];
  }
}

export function OnchainPilotApp({
  initialTokenAddress = null,
}: {
  initialTokenAddress?: Address | null;
}) {
  const wallet = useWallet();
  const [view, setView] = useState<AppView>(
    initialTokenAddress ? "asset" : "dashboard",
  );
  const [protocolStatus, setProtocolStatus] = useState<ProtocolStatus | null>(null);
  const [recentTokens, setRecentTokens] = useState<RecentB20[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [refreshingOverview, setRefreshingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overviewFetchedAt, setOverviewFetchedAt] = useState<string | null>(null);
  const [overviewFromBlock, setOverviewFromBlock] = useState<bigint | null>(null);
  const [storedTokens, setStoredTokens] = useState<StoredToken[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<Address | null>(
    initialTokenAddress,
  );
  const [selectedToken, setSelectedToken] = useState<B20Token | null>(null);
  const [tokenLoading, setTokenLoading] = useState(Boolean(initialTokenAddress));
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [importAddress, setImportAddress] = useState<Address | null>(null);
  const [receipts, setReceipts] = useState<TransactionReceiptSummary[]>([]);
  const [waitingForInitialization, setWaitingForInitialization] =
    useState(false);
  const initializingTokenAddressRef = useRef<Address | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("panel")) {
      url.searchParams.delete("panel");
      window.history.replaceState({}, "", `${url.pathname}${url.search}`);
    }
    const timeout = window.setTimeout(() => {
      const tokens = readStoredTokens();
      setStoredTokens(tokens);
      setSelectedAddress((current) => current || tokens[0]?.address || null);
      setReceipts(readReceipts());
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    const handleHistoryChange = () => {
      const value = new URLSearchParams(window.location.search).get("token");
      if (value && isAddress(value)) {
        setSelectedAddress(getAddress(value));
        setSelectedToken(null);
        setTokenError(null);
        setTokenLoading(true);
        setView("asset");
      } else {
        setView("dashboard");
      }
    };
    window.addEventListener("popstate", handleHistoryChange);
    return () => window.removeEventListener("popstate", handleHistoryChange);
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      setRefreshingOverview(true);
      setOverviewError(null);
      const overview = await fetchB20Overview();
      setProtocolStatus(overview.protocolStatus);
      setRecentTokens(overview.recentTokens);
      setOverviewFromBlock(overview.fromBlock);
      setOverviewFetchedAt(overview.fetchedAt);
    } catch (error) {
      setOverviewError(errorMessage(error));
    } finally {
      setLoadingRecent(false);
      setRefreshingOverview(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void loadOverview(), 0);
    const interval = window.setInterval(() => void loadOverview(), 30_000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [loadOverview]);

  const refreshToken = useCallback(async () => {
    if (!selectedAddress) return;
    try {
      setTokenLoading(true);
      setTokenError(null);
      const { inspectB20Token } = await import("@/lib/b20/client");
      const waitForInitialization =
        initializingTokenAddressRef.current === selectedAddress;
      if (waitForInitialization) setWaitingForInitialization(true);
      const token = await inspectB20Token(
        selectedAddress,
        wallet.address,
        waitForInitialization
          ? {
              attempts: CREATED_TOKEN_INSPECTION_ATTEMPTS,
              baseDelayMs: CREATED_TOKEN_RETRY_BASE_DELAY_MS,
            }
          : undefined,
      );
      if (waitForInitialization) {
        initializingTokenAddressRef.current = null;
        setWaitingForInitialization(false);
      }
      setSelectedToken(token);
    } catch (error) {
      setWaitingForInitialization(false);
      setSelectedToken(null);
      setTokenError(errorMessage(error));
    } finally {
      setTokenLoading(false);
    }
  }, [selectedAddress, wallet.address]);

  useEffect(() => {
    if (view !== "asset") return;
    const timeout = window.setTimeout(() => void refreshToken(), 0);
    return () => window.clearTimeout(timeout);
  }, [refreshToken, view]);

  const persistTokens = (tokens: StoredToken[]) => {
    setStoredTokens(tokens);
    localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
  };

  const writeTokenUrl = (address: Address) => {
    const url = new URL(window.location.href);
    url.pathname = "/";
    url.search = "";
    url.hash = "";
    url.searchParams.set("token", address);
    const nextUrl = `${url.pathname}${url.search}`;
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.pushState({}, "", nextUrl);
    }
  };

  const clearTokenUrl = () => {
    if (window.location.pathname !== "/" || window.location.search) {
      window.history.pushState({}, "", "/");
    }
  };

  const navigateView = (nextView: AppView) => {
    setView(nextView);
    if (nextView !== "asset") clearTokenUrl();
  };

  const openToken = (
    address: Address,
    token?: B20Token,
    waitForInitialization = false,
  ) => {
    initializingTokenAddressRef.current = waitForInitialization ? address : null;
    setWaitingForInitialization(waitForInitialization);
    setSelectedAddress(address);
    setSelectedToken(token ?? null);
    setTokenError(null);
    setTokenLoading(true);
    setView("asset");
    writeTokenUrl(address);
  };

  const addStoredToken = (
    token: B20Token | { address: Address },
    source: StoredToken["source"],
    addedAt: number,
  ) => {
    const next: StoredToken[] = [
      { address: token.address, source, addedAt },
      ...storedTokens.filter((item) => item.address !== token.address),
    ];
    persistTokens(next);
    openToken(
      token.address,
      "name" in token ? token : undefined,
      source === "created",
    );
  };

  const addReceipt = (receipt: TransactionReceiptSummary) => {
    const next = [receipt, ...receipts].slice(0, 60);
    setReceipts(next);
    localStorage.setItem(RECEIPT_STORAGE_KEY, JSON.stringify(next));
  };

  const handleImport = (token: B20Token, importedAt: number) => {
    addStoredToken(token, "imported", importedAt);
    addReceipt({
      id: `import:${token.address}:${importedAt}`,
      type: "import",
      title: `Added ${token.symbol}`,
      description: shortenAddress(token.address, 6),
      status: "confirmed",
      tokenAddress: token.address,
      createdAt: importedAt,
    });
  };

  const navItems = [
    { id: "dashboard" as const, label: "Overview", icon: LayoutDashboard },
    { id: "wallet" as const, label: "Wallet", icon: Wallet },
    { id: "create" as const, label: "Create token", icon: Plus },
    { id: "import" as const, label: "Add token", icon: FileSearch },
    { id: "policies" as const, label: "Policies", icon: ListFilter },
    { id: "activity" as const, label: "Activity", icon: Activity },
    { id: "how-it-works" as const, label: "How it works", icon: BookOpenText },
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <span className="brand-mark"><span /><span /><span /></span>
          <div><strong>Onchain Pilot</strong><span>Base Execution Workspace</span></div>
        </div>
        <div className="topbar-status">
          <span className="mainnet-lock"><Radio size={14} /> Base Mainnet</span>
          <span className="chain-id">Chain {BASE_CHAIN_ID}</span>
          <WalletControl />
        </div>
      </header>

      <div className="workspace-shell">
        <aside aria-label="Workspace navigation" className="navigation-rail">
          <nav aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  aria-current={view === item.id ? "page" : undefined}
                  key={item.id}
                  onClick={() => navigateView(item.id)}
                  type="button"
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <section className="asset-list-section">
            <div className="rail-label"><span>Workspace assets</span><Boxes size={15} /></div>
            <div className="asset-list">
              {storedTokens.length ? storedTokens.map((item) => (
                <button
                  aria-current={selectedAddress === item.address ? "true" : undefined}
                  key={item.address}
                  onClick={() => openToken(item.address)}
                  type="button"
                >
                  <span className="mini-token-glyph">B2</span>
                  <span><strong>{selectedAddress === item.address && selectedToken ? selectedToken.symbol : "B20"}</strong><code>{shortenAddress(item.address)}</code></span>
                </button>
              )) : <div className="asset-list-empty">No saved assets</div>}
            </div>
          </section>

          <div className="rail-footer">
            <span className="rail-signal"><span /></span>
            <span><strong>Independent tooling</strong><small>Built on Base</small></span>
          </div>
        </aside>

        <main className="execution-canvas">
          {view === "asset" && selectedAddress ? (
            tokenLoading && !selectedToken ? (
              <div className="canvas-loading"><RefreshCw className="spin" size={22} /><span>{waitingForInitialization ? "Waiting for B20 initialization" : "Reading B20 state"}</span></div>
            ) : selectedToken ? (
              <TokenWorkspace key={selectedToken.address} token={selectedToken} refreshing={tokenLoading} onRefresh={refreshToken} onReceipt={addReceipt} />
            ) : (
              <div className="canvas-error"><strong>Token state unavailable</strong><span>{tokenError || "Unable to inspect this address."}</span><div className="canvas-error-actions"><button onClick={() => void refreshToken()} type="button">Retry with RPC fallback</button><button onClick={() => { setSelectedAddress(null); clearTokenUrl(); setView("import"); }} type="button">Inspect another token</button></div></div>
            )
          ) : null}

          {view === "dashboard" ? (
            <DashboardOverview
              loadingRecent={loadingRecent}
              onCreate={() => navigateView("create")}
              onImport={() => { setImportAddress(null); navigateView("import"); }}
              onInspectRecent={(token) => openToken(token.address)}
              onRefreshOverview={() => void loadOverview()}
              onWallet={() => navigateView("wallet")}
              overviewError={overviewError}
              overviewFetchedAt={overviewFetchedAt}
              overviewFromBlock={overviewFromBlock}
              protocolStatus={protocolStatus}
              recentTokens={recentTokens}
              refreshingOverview={refreshingOverview}
            />
          ) : null}

          {view === "wallet" ? (
            <WalletWorkspace
              activeToken={selectedToken}
              key={wallet.address || "disconnected"}
              onOpenToken={(address) =>
                addStoredToken({ address }, "discovered", Date.now())
              }
              onReceipt={addReceipt}
              receipts={receipts}
              storedTokens={storedTokens}
            />
          ) : null}

          {view === "create" ? (
            <LaunchPanel
              assetActive={protocolStatus?.asset ?? false}
              stablecoinActive={protocolStatus?.stablecoin ?? false}
              onCreated={(result) => {
                const createdAt = Date.now();
                addStoredToken(
                  { address: result.tokenAddress },
                  "created",
                  createdAt,
                );
                addReceipt({
                  id: result.hash,
                  type: "create",
                  title: `Created ${result.symbol}`,
                  description: result.name,
                  status: "confirmed",
                  hash: result.hash,
                  tokenAddress: result.tokenAddress,
                  blockNumber: result.blockNumber.toString(),
                  createdAt,
                });
              }}
            />
          ) : null}

          {view === "import" ? <ImportPanel key={importAddress || "manual"} initialAddress={importAddress} onImported={(token) => handleImport(token, Date.now())} /> : null}
          {view === "policies" ? <PolicyPage onReceipt={addReceipt} /> : null}
          {view === "activity" ? <ActivityPage receipts={receipts} /> : null}
          {view === "how-it-works" ? (
            <HowItWorksPage
              onCreate={() => navigateView("create")}
              onImport={() => { setImportAddress(null); navigateView("import"); }}
            />
          ) : null}
        </main>

        <ActivityRail protocolStatus={protocolStatus} receipts={receipts} />
      </div>
    </div>
  );
}
