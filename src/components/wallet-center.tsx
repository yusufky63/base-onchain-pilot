"use client";

import QRCode from "qrcode";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  CircleDollarSign,
  Copy,
  ExternalLink,
  Layers3,
  LoaderCircle,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  WalletCards,
  Zap,
} from "lucide-react";
import {
  formatUnits,
  getAddress,
  isAddress,
  parseUnits,
  type Address,
} from "viem";

import { useWallet } from "@/components/providers/wallet-provider";
import { TransactionReview } from "@/components/transaction-review";
import { Button } from "@/components/ui/button";
import { FormFieldLabel, InfoHint } from "@/components/ui/field-help";
import {
  BASE_CORE_ASSETS,
  BASE_USDC_ADDRESS,
  executeBaseTransfer,
  previewBaseTransfer,
  type BaseCoreAssetId,
  type BaseTransfer,
} from "@/lib/base/assets";
import type { BasePortfolioSnapshot } from "@/lib/base/portfolio";
import {
  BASE_CHAIN_HEX,
  BASE_CHAIN_ID,
  BASE_EXPLORER_URL,
} from "@/lib/b20/constants";
import type { TransactionReceiptSummary } from "@/lib/b20/types";
import {
  errorMessage,
  formatTokenAmount,
  shortenAddress,
} from "@/lib/utils";

type WalletCapabilityState = {
  status: "checking" | "detected" | "unavailable";
  atomic: "supported" | "ready" | "unsupported" | null;
  paymaster: boolean | null;
};

type PendingTransfer = {
  transfer: BaseTransfer;
  amountLabel: string;
  recipientLabel: string;
  balanceAfter: bigint;
};

const initialCapabilities: WalletCapabilityState = {
  status: "checking",
  atomic: null,
  paymaster: null,
};

function formatUsd(value: number | null, compact = false) {
  if (value === null || !Number.isFinite(value)) return "--";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: compact && Math.abs(value) >= 10_000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(value) < 1 ? 4 : 2,
  }).format(value);
}

function capabilityLabel(capability: WalletCapabilityState) {
  if (capability.status === "checking") return "Checking";
  if (capability.status === "unavailable") return "Not reported";
  if (capability.atomic === "supported") return "Atomic supported";
  if (capability.atomic === "ready") return "Atomic ready";
  return "Standard calls";
}

async function resolveRecipient(value: string) {
  const candidate = value.trim();
  if (isAddress(candidate)) {
    return { address: getAddress(candidate), label: null };
  }

  if (!candidate.toLowerCase().endsWith(".base.eth")) {
    throw new Error("Enter a valid Base address or Basename.");
  }

  const query = new URLSearchParams({ name: candidate.toLowerCase() });
  const response = await fetch(`/api/base/identity?${query}`);
  const payload = (await response.json()) as {
    address?: Address;
    basename?: string;
    error?: string;
  };
  if (!response.ok || !payload.address) {
    throw new Error(payload.error || "The Basename could not be resolved.");
  }

  return {
    address: getAddress(payload.address),
    label: payload.basename || candidate.toLowerCase(),
  };
}

export function WalletCenter({
  onReceipt,
}: {
  onReceipt: (receipt: TransactionReceiptSummary) => void;
}) {
  const wallet = useWallet();
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const [portfolio, setPortfolio] = useState<BasePortfolioSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [portfolioError, setPortfolioError] = useState<string | null>(null);
  const [mode, setMode] = useState<"send" | "receive">("send");
  const [asset, setAsset] = useState<BaseCoreAssetId>("USDC");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [receiveAsset, setReceiveAsset] = useState<BaseCoreAssetId>("USDC");
  const [requestAmount, setRequestAmount] = useState("");
  const [copied, setCopied] = useState<"address" | "request" | null>(null);
  const [capabilities, setCapabilities] =
    useState<WalletCapabilityState>(initialCapabilities);
  const [pending, setPending] = useState<PendingTransfer | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewState, setReviewState] = useState<
    "ready" | "executing" | "success" | "error"
  >("ready");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [l2FeeEth, setL2FeeEth] = useState<string | null>(null);
  const [l1FeeEth, setL1FeeEth] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const refreshPortfolio = useCallback(async () => {
    if (!wallet.address) {
      setPortfolio(null);
      return;
    }

    try {
      setLoading(true);
      setPortfolioError(null);
      const query = new URLSearchParams({ address: wallet.address });
      const response = await fetch(`/api/base/portfolio?${query}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as
        | BasePortfolioSnapshot
        | { error?: string };
      if (!response.ok || !("assets" in payload)) {
        throw new Error(
          "error" in payload && payload.error
            ? payload.error
            : "Portfolio data could not be loaded.",
        );
      }
      setPortfolio(payload);
    } catch (error) {
      setPortfolioError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [wallet.address]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void refreshPortfolio(), 0);
    const interval = window.setInterval(() => void refreshPortfolio(), 30_000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [refreshPortfolio]);

  useEffect(() => {
    if (!wallet.address || !wallet.provider) return;

    const address = wallet.address;
    const provider = wallet.provider;
    let active = true;
    const inspectCapabilities = window.setTimeout(() => {
      setCapabilities(initialCapabilities);
      void provider
        .request({
          method: "wallet_getCapabilities",
          params: [address],
        })
        .then((value) => {
          if (!active) return;
          const response = value as Record<
            string,
            {
              atomic?: { supported?: unknown };
              paymasterService?: { supported?: unknown };
            }
          >;
          const baseCapabilities =
            response[BASE_CHAIN_HEX] ?? response[String(BASE_CHAIN_ID)];
          const atomicValue = baseCapabilities?.atomic?.supported;
          const atomic =
            atomicValue === "supported" ||
            atomicValue === "ready" ||
            atomicValue === "unsupported"
              ? atomicValue
              : null;
          setCapabilities({
            status: baseCapabilities ? "detected" : "unavailable",
            atomic,
            paymaster:
              typeof baseCapabilities?.paymasterService?.supported === "boolean"
                ? baseCapabilities.paymasterService.supported
                : null,
          });
        })
        .catch(() => {
          if (active) {
            setCapabilities({
              status: "unavailable",
              atomic: null,
              paymaster: null,
            });
          }
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(inspectCapabilities);
    };
  }, [wallet.address, wallet.provider]);

  const balances = useMemo(
    () => ({
      ETH: portfolio ? BigInt(portfolio.assets.ETH.balance) : 0n,
      USDC: portfolio ? BigInt(portfolio.assets.USDC.balance) : 0n,
    }),
    [portfolio],
  );

  const receiveUri = useMemo(() => {
    if (!wallet.address) return "";
    const trimmedAmount = requestAmount.trim();
    if (!trimmedAmount) return `ethereum:${wallet.address}@${BASE_CHAIN_ID}`;

    try {
      const value = parseUnits(
        trimmedAmount,
        BASE_CORE_ASSETS[receiveAsset].decimals,
      );
      if (value <= 0n) return `ethereum:${wallet.address}@${BASE_CHAIN_ID}`;
      return receiveAsset === "ETH"
        ? `ethereum:${wallet.address}@${BASE_CHAIN_ID}?value=${value}`
        : `ethereum:${BASE_USDC_ADDRESS}@${BASE_CHAIN_ID}/transfer?address=${wallet.address}&uint256=${value}`;
    } catch {
      return `ethereum:${wallet.address}@${BASE_CHAIN_ID}`;
    }
  }, [receiveAsset, requestAmount, wallet.address]);

  useEffect(() => {
    if (mode !== "receive" || !receiveUri || !qrCanvasRef.current) return;
    void QRCode.toCanvas(qrCanvasRef.current, receiveUri, {
      width: 196,
      margin: 1,
      color: { dark: "#171a21", light: "#ffffff" },
      errorCorrectionLevel: "M",
    });
  }, [mode, receiveUri]);

  const copyValue = async (value: string, key: "address" | "request") => {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    window.setTimeout(() => setCopied(null), 1_500);
  };

  const prepareTransfer = async () => {
    if (!wallet.address) {
      setActionError("Connect the wallet that will send this transfer.");
      return;
    }
    if (wallet.chainId !== BASE_CHAIN_ID) {
      setActionError("Switch the connected wallet to Base Mainnet first.");
      return;
    }

    try {
      setPreparing(true);
      setActionError(null);
      setReviewError(null);
      const metadata = BASE_CORE_ASSETS[asset];
      const value = parseUnits(amount, metadata.decimals);
      if (value <= 0n) throw new Error("Transfer amount must be greater than zero.");
      if (value > balances[asset]) {
        throw new Error(`The amount exceeds your ${asset} balance.`);
      }

      const resolved = await resolveRecipient(recipient);
      const transfer: BaseTransfer = {
        asset,
        sender: wallet.address,
        recipient: resolved.address,
        amount: value,
      };
      const preview = await previewBaseTransfer(transfer);
      if (
        asset === "ETH" &&
        value + preview.l2FeeWei + (preview.l1FeeWei ?? 0n) > balances.ETH
      ) {
        throw new Error("Leave enough ETH for the estimated Base network fees.");
      }

      setPending({
        transfer,
        amountLabel: `${amount} ${asset}`,
        recipientLabel: resolved.label || shortenAddress(resolved.address, 6),
        balanceAfter: balances[asset] - value,
      });
      setL2FeeEth(preview.l2FeeEth);
      setL1FeeEth(preview.l1FeeEth);
      setReviewState("ready");
      setReviewOpen(true);
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setPreparing(false);
    }
  };

  const executeTransfer = async () => {
    if (!pending || !wallet.provider) return;
    try {
      setReviewState("executing");
      setReviewError(null);
      const result = await executeBaseTransfer(pending.transfer, wallet.provider);
      setReviewState("success");
      onReceipt({
        id: result.hash,
        type: pending.transfer.asset === "ETH" ? "send-eth" : "send-usdc",
        title: `Sent ${pending.amountLabel}`,
        description: `To ${pending.recipientLabel}`,
        status: "confirmed",
        hash: result.hash,
        tokenAddress:
          pending.transfer.asset === "USDC" ? BASE_USDC_ADDRESS : undefined,
        blockNumber: result.receipt.blockNumber.toString(),
        createdAt: Date.now(),
      });
      setAmount("");
      setRecipient("");
      await refreshPortfolio();
    } catch (error) {
      setReviewState("error");
      setReviewError(errorMessage(error));
    }
  };

  const closeReview = () => {
    if (reviewState === "executing") return;
    setReviewOpen(false);
    if (reviewState === "success") setPending(null);
  };

  if (!wallet.address) {
    return (
      <section className="canvas-section wallet-center-page">
        <header className="section-heading page-heading">
          <div>
            <p className="eyebrow">Base account</p>
            <h1>Wallet center</h1>
            <p className="section-description">
              Portfolio | send | receive | capabilities
            </p>
          </div>
          <WalletCards size={22} />
        </header>
        <div className="wallet-connect-state">
          <span className="wallet-connect-mark"><WalletCards size={26} /></span>
          <div>
            <strong>Connect a wallet to open the execution surface</strong>
            <span>Balances and transactions are locked to Base Mainnet.</span>
          </div>
          <div className="wallet-connect-actions">
            <Button
              disabled={wallet.status === "connecting" || wallet.status === "restoring"}
              onClick={() => void wallet.connectBaseAccount()}
            >
              Base Account
            </Button>
            <Button
              disabled={wallet.status === "connecting" || wallet.status === "restoring"}
              onClick={() => void wallet.connectBrowserWallet()}
              variant="secondary"
            >
              Browser wallet
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="canvas-section wallet-center-page">
      <header className="section-heading page-heading wallet-page-heading">
        <div>
          <p className="eyebrow">Base account</p>
          <h1>Wallet center</h1>
          <p className="section-description">
            Portfolio | send | receive | capabilities
          </p>
        </div>
        <div className="heading-actions">
          <Button
            aria-label="Refresh portfolio"
            disabled={loading}
            onClick={() => void refreshPortfolio()}
            size="icon"
            title="Refresh portfolio"
            variant="secondary"
          >
            <RefreshCw className={loading ? "spin" : undefined} size={16} />
          </Button>
          <a
            className="button button-secondary button-md"
            href={`${BASE_EXPLORER_URL}/address/${wallet.address}`}
            rel="noreferrer"
            target="_blank"
          >
            BaseScan <ExternalLink size={15} />
          </a>
        </div>
      </header>

      <div className="wallet-summary-band">
        <div className="wallet-summary-identity">
          <span className="wallet-summary-avatar">
            {wallet.address.slice(2, 4).toUpperCase()}
          </span>
          <div>
            <span>Connected account</span>
            <strong>{wallet.basename || shortenAddress(wallet.address, 7)}</strong>
            <code>{shortenAddress(wallet.address, 9)}</code>
          </div>
        </div>
        <div className="wallet-summary-metric wallet-total-value">
          <span>Core portfolio</span>
          <strong>{portfolio ? formatUsd(portfolio.totalValueUsd) : "--"}</strong>
          <small>ETH + USDC on Base</small>
        </div>
        <div className="wallet-summary-metric">
          <span>ETH balance</span>
          <strong>
            {portfolio
              ? formatTokenAmount(balances.ETH, 18, 6)
              : "--"} ETH
          </strong>
          <small>{portfolio ? formatUsd(portfolio.assets.ETH.valueUsd) : "--"}</small>
        </div>
        <div className="wallet-summary-metric">
          <span>USDC balance</span>
          <strong>
            {portfolio
              ? formatTokenAmount(balances.USDC, 6, 2)
              : "--"} USDC
          </strong>
          <small>{portfolio ? formatUsd(portfolio.assets.USDC.valueUsd) : "--"}</small>
        </div>
      </div>

      {portfolioError ? (
        <div className="wallet-data-error">
          <span>{portfolioError}</span>
          <button onClick={() => void refreshPortfolio()} type="button">Retry</button>
        </div>
      ) : null}

      <div className="wallet-workspace-grid">
        <section className="wallet-assets-section">
          <div className="section-heading compact-heading wallet-section-heading">
            <div>
              <p className="eyebrow">Portfolio</p>
              <h2>Core assets</h2>
            </div>
            <span className="wallet-block-read">
              Block {portfolio ? `#${Number(portfolio.blockNumber).toLocaleString("en-US")}` : "--"}
            </span>
          </div>

          <div className="wallet-asset-table" role="table">
            <div className="wallet-asset-head" role="row">
              <span role="columnheader">Asset</span><span role="columnheader">Balance</span><span role="columnheader">Price</span><span role="columnheader">Value</span>
            </div>
            <div className="wallet-asset-row" role="row">
              <div className="wallet-asset-identity" role="cell">
                <span className="asset-symbol asset-symbol-eth">E</span>
                <div><strong>Ether</strong><small>Native gas asset</small></div>
              </div>
              <div className="wallet-asset-balance" role="cell"><strong>{portfolio ? formatTokenAmount(balances.ETH, 18, 6) : "--"}</strong><small>ETH</small></div>
              <div className="wallet-market-price" role="cell">
                <strong>{portfolio ? formatUsd(portfolio.assets.ETH.priceUsd) : "--"}</strong>
                {portfolio?.assets.ETH.priceChange24h !== null && portfolio?.assets.ETH.priceChange24h !== undefined ? (
                  <small className={portfolio.assets.ETH.priceChange24h >= 0 ? "market-up" : "market-down"}>
                    {portfolio.assets.ETH.priceChange24h >= 0 ? "+" : ""}{portfolio.assets.ETH.priceChange24h.toFixed(2)}%
                  </small>
                ) : null}
              </div>
              <div className="wallet-asset-value" role="cell"><strong>{portfolio ? formatUsd(portfolio.assets.ETH.valueUsd) : "--"}</strong><small>Position value</small></div>
            </div>
            <div className="wallet-asset-row" role="row">
              <div className="wallet-asset-identity" role="cell">
                <span className="asset-symbol asset-symbol-usdc">$</span>
                <div><strong>USD Coin</strong><small>Official Base USDC</small></div>
              </div>
              <div className="wallet-asset-balance" role="cell"><strong>{portfolio ? formatTokenAmount(balances.USDC, 6, 2) : "--"}</strong><small>USDC</small></div>
              <div className="wallet-market-price" role="cell"><strong>$1.00</strong><small>Stablecoin</small></div>
              <div className="wallet-asset-value" role="cell"><strong>{portfolio ? formatUsd(portfolio.assets.USDC.valueUsd) : "--"}</strong><small>Position value</small></div>
            </div>
          </div>

          <div className="wallet-market-footnote">
            <span>
              ETH market data: {portfolio?.market.sourceUrl ? "GeckoTerminal" : "Unavailable"}
            </span>
            {portfolio?.market.sourceUrl ? (
              <a href={portfolio.market.sourceUrl} rel="noreferrer" target="_blank">
                Market <ExternalLink size={13} />
              </a>
            ) : null}
          </div>
        </section>

        <section className="wallet-action-section">
          <div className="wallet-action-tabs" role="tablist" aria-label="Wallet action">
            <button
              aria-selected={mode === "send"}
              onClick={() => setMode("send")}
              role="tab"
              type="button"
            >
              <ArrowUpRight size={16} /> Send
            </button>
            <button
              aria-selected={mode === "receive"}
              onClick={() => setMode("receive")}
              role="tab"
              type="button"
            >
              <ArrowDownToLine size={16} /> Receive
            </button>
          </div>

          {mode === "send" ? (
            <div className="wallet-action-body" role="tabpanel">
              <div className="section-heading compact-heading">
                <div><p className="eyebrow">Transfer</p><h2>Send on Base</h2></div>
                <Send size={18} />
              </div>
              <div className="asset-selector" aria-label="Asset" role="radiogroup">
                {(["USDC", "ETH"] as BaseCoreAssetId[]).map((assetId) => (
                  <button
                    aria-checked={asset === assetId}
                    key={assetId}
                    onClick={() => setAsset(assetId)}
                    role="radio"
                    type="button"
                  >
                    <span className={`asset-symbol asset-symbol-${assetId.toLowerCase()}`}>
                      {assetId === "USDC" ? "$" : "E"}
                    </span>
                    <span><strong>{assetId}</strong><small>{formatTokenAmount(balances[assetId], BASE_CORE_ASSETS[assetId].decimals, 6)} available</small></span>
                  </button>
                ))}
              </div>

              <label className="field">
                <FormFieldLabel
                  description="A Base address or a name ending in .base.eth. Basenames are resolved before review."
                  label="Recipient"
                  requirement="required"
                />
                <input
                  className="mono-input"
                  onChange={(event) => setRecipient(event.target.value)}
                  placeholder="0x... or alice.base.eth"
                  value={recipient}
                />
              </label>
              <label className="field">
                <FormFieldLabel
                  description="The exact human-readable amount. Network fees are paid separately in ETH."
                  label="Amount"
                  requirement="required"
                />
                <div className="input-suffix-wrap">
                  <input
                    inputMode="decimal"
                    min="0"
                    onChange={(event) => setAmount(event.target.value)}
                    placeholder="0.00"
                    step="any"
                    type="number"
                    value={amount}
                  />
                  <span>{asset}</span>
                </div>
              </label>
              <div className="wallet-transfer-context">
                <span>Available</span>
                <strong>{formatTokenAmount(balances[asset], BASE_CORE_ASSETS[asset].decimals, 6)} {asset}</strong>
              </div>
              {actionError ? <p className="inline-error">{actionError}</p> : null}
              <Button
                disabled={preparing || !recipient || !amount || loading}
                onClick={() => void prepareTransfer()}
              >
                {preparing ? <LoaderCircle className="spin" size={16} /> : <ShieldCheck size={16} />}
                Review transfer
              </Button>
            </div>
          ) : (
            <div className="wallet-action-body receive-action-body" role="tabpanel">
              <div className="section-heading compact-heading">
                <div><p className="eyebrow">Payment request</p><h2>Receive on Base</h2></div>
                <QrCode size={18} />
              </div>
              <div className="receive-layout">
                <div className="receive-qr-frame">
                  <canvas aria-label="Base payment request QR code" ref={qrCanvasRef} />
                  <span>{receiveAsset}{requestAmount ? ` | ${requestAmount}` : " | Any amount"}</span>
                </div>
                <div className="receive-controls">
                  <div className="asset-selector compact-asset-selector" aria-label="Requested asset" role="radiogroup">
                    {(["USDC", "ETH"] as BaseCoreAssetId[]).map((assetId) => (
                      <button
                        aria-checked={receiveAsset === assetId}
                        key={assetId}
                        onClick={() => setReceiveAsset(assetId)}
                        role="radio"
                        type="button"
                      >
                        {assetId}
                      </button>
                    ))}
                  </div>
                  <label className="field">
                    <FormFieldLabel
                      description="When set, the QR contains an EIP-681 payment amount. Leave blank for a reusable address QR."
                      label="Requested amount"
                      requirement="optional"
                    />
                    <div className="input-suffix-wrap">
                      <input
                        inputMode="decimal"
                        min="0"
                        onChange={(event) => setRequestAmount(event.target.value)}
                        placeholder="Any amount"
                        step="any"
                        type="number"
                        value={requestAmount}
                      />
                      <span>{receiveAsset}</span>
                    </div>
                  </label>
                  <div className="receive-address-row">
                    <span>Recipient</span>
                    <code>{wallet.address}</code>
                  </div>
                  <div className="receive-copy-actions">
                    <Button onClick={() => void copyValue(wallet.address!, "address")} variant="secondary">
                      {copied === "address" ? <Check size={16} /> : <Copy size={16} />} Address
                    </Button>
                    <Button onClick={() => void copyValue(receiveUri, "request")}>
                      {copied === "request" ? <Check size={16} /> : <Copy size={16} />} Request URI
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <section className="wallet-capabilities-section">
        <div className="section-heading compact-heading wallet-section-heading">
          <div><p className="eyebrow">Provider discovery</p><h2>Wallet capabilities</h2></div>
          <span className="capability-discovery-state">wallet_getCapabilities</span>
        </div>
        <div className="wallet-capability-grid">
          <article>
            <span className="wallet-capability-icon"><Layers3 size={17} /></span>
            <div><span>Batch execution <InfoHint label="Batch execution">The wallet-reported EIP-5792 atomic capability for Base Mainnet.</InfoHint></span><strong>{capabilityLabel(capabilities)}</strong></div>
          </article>
          <article>
            <span className="wallet-capability-icon"><Zap size={17} /></span>
            <div><span>Paymaster support <InfoHint label="Paymaster support">Wallet support does not sponsor fees by itself. A trusted ERC-7677 paymaster URL is still required.</InfoHint></span><strong>{capabilities.status === "checking" ? "Checking" : capabilities.paymaster === true ? "Wallet supports" : capabilities.paymaster === false ? "Unsupported" : "Not reported"}</strong></div>
          </article>
          <article>
            <span className="wallet-capability-icon"><WalletCards size={17} /></span>
            <div><span>Connection</span><strong>{wallet.connectorLabel || "Connected wallet"}</strong></div>
          </article>
          <article>
            <span className="wallet-capability-icon"><CircleDollarSign size={17} /></span>
            <div><span>Fee asset</span><strong>ETH</strong></div>
          </article>
        </div>
      </section>

      <TransactionReview
        confirmLabel="Approve in wallet"
        description="This transfer was simulated on Base Mainnet. It will only be broadcast after wallet approval."
        error={reviewError}
        l1FeeEth={l1FeeEth}
        l2FeeEth={l2FeeEth}
        onClose={closeReview}
        onConfirm={() => void executeTransfer()}
        open={reviewOpen}
        risk="low"
        rows={pending ? [
          { label: "Asset", value: pending.transfer.asset },
          { label: "Amount", value: pending.amountLabel },
          { label: "Recipient", value: pending.recipientLabel },
          { label: "Resolved address", value: pending.transfer.recipient, mono: true },
          { label: "Sender", value: pending.transfer.sender, mono: true },
          {
            label: "Balance after",
            value: `${formatUnits(pending.balanceAfter, BASE_CORE_ASSETS[pending.transfer.asset].decimals)} ${pending.transfer.asset}`,
          },
          { label: "Gas paid with", value: "ETH" },
        ] : []}
        state={reviewState}
        title={pending ? `Send ${pending.amountLabel}` : "Review transfer"}
      />
    </section>
  );
}
