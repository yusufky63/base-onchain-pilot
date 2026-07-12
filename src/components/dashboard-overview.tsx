import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileSearch,
  Plus,
  Radar,
  RefreshCw,
  ShieldCheck,
  WalletCards,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { BASE_EXPLORER_URL } from "@/lib/b20/constants";
import type { ProtocolStatus, RecentB20 } from "@/lib/b20/types";
import { shortenAddress } from "@/lib/utils";

export function DashboardOverview({
  protocolStatus,
  recentTokens,
  loadingRecent,
  onCreate,
  onImport,
  onInspectRecent,
  onRefreshOverview,
  onWallet,
  overviewError,
  overviewFetchedAt,
  overviewFromBlock,
  refreshingOverview,
}: {
  protocolStatus: ProtocolStatus | null;
  recentTokens: RecentB20[];
  loadingRecent: boolean;
  onCreate: () => void;
  onImport: () => void;
  onInspectRecent: (token: RecentB20) => void;
  onRefreshOverview: () => void;
  onWallet: () => void;
  overviewError: string | null;
  overviewFetchedAt: string | null;
  overviewFromBlock: bigint | null;
  refreshingOverview: boolean;
}) {
  return (
    <section className="canvas-section overview-section">
      <header className="section-heading page-heading overview-heading">
        <div>
          <p className="eyebrow">Workspace</p>
          <h1>Base execution workspace</h1>
          <p className="section-description">Manage assets | issue | govern | distribute</p>
        </div>
        <div className="heading-actions">
          <Button onClick={onImport} variant="secondary">
            <FileSearch size={17} /> Add existing
          </Button>
          <Button onClick={onCreate}>
            <Plus size={17} /> Create token
          </Button>
        </div>
      </header>

      <div className="overview-status-band">
        <div className="status-band-lead">
          <span className="signal-mark"><Radar size={20} /></span>
          <div>
            <span>B20 protocol status</span>
            <strong>Base Mainnet</strong>
          </div>
        </div>
        <div className="status-band-item">
          <span className={`signal-dot${protocolStatus ? protocolStatus.asset ? " live" : " inactive" : ""}`} />
          <div><span>Asset tokens</span><strong>{protocolStatus ? protocolStatus.asset ? "Active" : "Inactive" : "Checking"}</strong></div>
        </div>
        <div className="status-band-item">
          <span className={`signal-dot${protocolStatus ? protocolStatus.stablecoin ? " live" : " inactive" : ""}`} />
          <div><span>Stablecoin tokens</span><strong>{protocolStatus ? protocolStatus.stablecoin ? "Active" : "Inactive" : "Checking"}</strong></div>
        </div>
        <div className="status-band-item block-item">
          <div><span>Observed block</span><strong>{protocolStatus ? `#${protocolStatus.blockNumber.toLocaleString("en-US")}` : "--"}</strong></div>
        </div>
      </div>

      <div className="overview-action-grid">
        <button className="primary-action-row wallet-primary-action" onClick={onWallet} type="button">
          <span className="action-number">01</span>
          <span className="action-icon wallet-action-icon"><WalletCards size={22} /></span>
          <span className="action-copy">
            <strong>Open wallet center</strong>
            <small>Read ETH and USDC balances, send funds, or create a Base payment request</small>
          </span>
          <ArrowRight size={19} />
        </button>
        <button className="primary-action-row" onClick={onCreate} type="button">
          <span className="action-number">02</span>
          <span className="action-icon"><Plus size={22} /></span>
          <span className="action-copy">
            <strong>Create B20 token</strong>
            <small>Issue an Asset or Stablecoin with atomic bootstrap controls</small>
          </span>
          <ArrowRight size={19} />
        </button>
        <button className="primary-action-row" onClick={onImport} type="button">
          <span className="action-number">03</span>
          <span className="action-icon secondary-icon"><FileSearch size={22} /></span>
          <span className="action-copy">
            <strong>Inspect existing B20</strong>
            <small>Resolve factory origin, state, policies, and wallet roles</small>
          </span>
          <ArrowRight size={19} />
        </button>
      </div>

      <div className="overview-lower-grid">
        <section className="recent-issuance">
          <div className="section-heading compact-heading issuance-heading">
            <div>
              <p className="eyebrow">Network feed</p>
              <h2>Recent B20 issuance</h2>
              <span className="issuance-window">
                {overviewFromBlock !== null && protocolStatus
                  ? `Factory events | #${overviewFromBlock.toLocaleString("en-US")} - #${protocolStatus.blockNumber.toLocaleString("en-US")}`
                  : "Canonical factory events"}
              </span>
            </div>
            <div className="issuance-heading-actions">
              <span>{recentTokens.length} verified</span>
              <Button
                aria-label="Refresh B20 network feed"
                disabled={refreshingOverview}
                onClick={onRefreshOverview}
                size="icon"
                title="Refresh network feed"
                variant="secondary"
              >
                <RefreshCw className={refreshingOverview ? "spin" : undefined} size={15} />
              </Button>
            </div>
          </div>
          <div className="issuance-table" role="table" aria-label="Recent B20 issuance">
            <div className="issuance-head" role="row">
              <span role="columnheader">Token</span>
              <span role="columnheader">Type</span>
              <span role="columnheader">Created</span>
              <span role="columnheader"><span className="sr-only">Actions</span></span>
            </div>
            {loadingRecent ? (
              Array.from({ length: 4 }).map((_, index) => (
                <div className="issuance-row skeleton-row" key={index} role="row">
                  <span role="cell" /><span role="cell" /><span role="cell" /><span role="cell" />
                </div>
              ))
            ) : recentTokens.length ? (
              recentTokens.map((token) => (
                <div className="issuance-row" key={token.address} role="row">
                  <div className="issuance-token-cell" role="cell">
                    <button
                      aria-label={`Open ${token.name || token.symbol || "B20 token"}`}
                      className="issuance-identity"
                      onClick={() => onInspectRecent(token)}
                      type="button"
                    >
                      <span className={`mini-token-glyph mini-token-${token.variant}`}>
                        {(token.symbol || (token.variant === "asset" ? "A" : "S")).slice(0, 2)}
                      </span>
                      <span>
                        <strong>{token.name || "Unnamed B20"}</strong>
                        <small><b>{token.symbol || "B20"}</b><code>{shortenAddress(token.address)}</code></small>
                      </span>
                    </button>
                  </div>
                  <span className={`variant-label variant-${token.variant}`} role="cell">{token.variant}</span>
                  <code role="cell">#{token.blockNumber.toLocaleString("en-US")}</code>
                  <div className="issuance-actions" role="cell">
                    <button aria-label={`Inspect ${shortenAddress(token.address)}`} onClick={() => onInspectRecent(token)} type="button">
                      <FileSearch size={15} />
                    </button>
                    <a aria-label={`Open ${shortenAddress(token.address)} transaction on BaseScan`} href={`${BASE_EXPLORER_URL}/tx/${token.transactionHash}`} rel="noreferrer" target="_blank">
                      <ExternalLink size={14} />
                    </a>
                  </div>
                </div>
              ))
            ) : (
              <div className={`table-empty${overviewError ? " issuance-feed-error" : ""}`}>
                <span>{overviewError || "No factory events in the current block window."}</span>
                {overviewError ? <button onClick={onRefreshOverview} type="button">Retry</button> : null}
              </div>
            )}
          </div>
          {overviewFetchedAt ? (
            <time className="issuance-updated" dateTime={overviewFetchedAt}>
              Snapshot {new Date(overviewFetchedAt).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </time>
          ) : null}
        </section>

        <section className="safety-state">
          <div className="section-heading compact-heading">
            <div>
              <p className="eyebrow">Execution policy</p>
              <h2>Write safeguards</h2>
            </div>
            <ShieldCheck size={18} />
          </div>
          <div className="safety-list">
            <div><CheckCircle2 size={16} /><span><strong>Factory verification</strong><small>Canonical precompile only</small></span></div>
            <div><CheckCircle2 size={16} /><span><strong>Role resolution</strong><small>Read from token state</small></span></div>
            <div><CheckCircle2 size={16} /><span><strong>Preflight simulation</strong><small>Before every wallet request</small></span></div>
            <div><CheckCircle2 size={16} /><span><strong>Receipt confirmation</strong><small>Base Mainnet result required</small></span></div>
          </div>
        </section>
      </div>
    </section>
  );
}
