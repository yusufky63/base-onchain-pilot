"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  BarChart3,
  Check,
  Copy,
  Database,
  ExternalLink,
  FileText,
  Flame,
  KeyRound,
  LoaderCircle,
  Link2,
  LockKeyhole,
  Pause,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
} from "lucide-react";
import { parseUnits } from "viem";

import { useWallet } from "@/components/providers/wallet-provider";
import { TokenAccessOperations } from "@/components/token-access-operations";
import { TokenAnalytics } from "@/components/token-analytics";
import { TokenAssetOperations } from "@/components/token-asset-operations";
import { TokenMarketSnapshot } from "@/components/token-market-snapshot";
import type { TokenOperationReview } from "@/components/token-operation-review";
import { TokenPaymentOperations } from "@/components/token-payment-operations";
import { TokenPolicyBindings } from "@/components/token-policy-bindings";
import { TransactionReview } from "@/components/transaction-review";
import { Button } from "@/components/ui/button";
import {
  executePermitRequest,
  executeTokenAction,
  memoToBytes32,
  previewPermitRequest,
  previewTokenAction,
} from "@/lib/b20/client";
import {
  BASE_EXPLORER_URL,
  MAX_UINT128,
  PAUSABLE_FEATURES,
} from "@/lib/b20/constants";
import type {
  B20Token,
  B20TokenAction,
  TransactionReceiptSummary,
} from "@/lib/b20/types";
import {
  errorMessage,
  formatTokenAmount,
  normalizeAddress,
  shortenAddress,
} from "@/lib/utils";

type TokenWorkspaceTab = "analytics" | "manage";

type ManageSection =
  | "supply"
  | "controls"
  | "metadata"
  | "access"
  | "payments"
  | "asset";

const FEATURE_LABELS = [
  { key: PAUSABLE_FEATURES.transfer, label: "Transfers" },
  { key: PAUSABLE_FEATURES.mint, label: "Minting" },
  { key: PAUSABLE_FEATURES.burn, label: "Burning" },
];

export function TokenWorkspace({
  token,
  refreshing,
  onRefresh,
  onReceipt,
}: {
  token: B20Token;
  refreshing: boolean;
  onRefresh: () => Promise<void>;
  onReceipt: (receipt: TransactionReceiptSummary) => void;
}) {
  const wallet = useWallet();
  const [tab, setTab] = useState<TokenWorkspaceTab>("analytics");
  const [manageSection, setManageSection] =
    useState<ManageSection>("supply");
  const [mintRecipient, setMintRecipient] = useState("");
  const [mintAmount, setMintAmount] = useState("");
  const [mintMemo, setMintMemo] = useState("");
  const [useMintMemo, setUseMintMemo] = useState(false);
  const [burnAmount, setBurnAmount] = useState("");
  const [burnMemo, setBurnMemo] = useState("");
  const [useBurnMemo, setUseBurnMemo] = useState(false);
  const [blockedAccount, setBlockedAccount] = useState("");
  const [blockedAmount, setBlockedAmount] = useState("");
  const [newCap, setNewCap] = useState("");
  const [metadataName, setMetadataName] = useState(token.name);
  const [metadataSymbol, setMetadataSymbol] = useState(token.symbol);
  const [metadataUri, setMetadataUri] = useState(token.contractUri);
  const [pending, setPending] = useState<TokenOperationReview | null>(null);
  const [l2FeeEth, setL2FeeEth] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewState, setReviewState] = useState<
    "ready" | "executing" | "success" | "error"
  >("ready");
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  const resolvedMintRecipient = mintRecipient || wallet.address || "";
  const activeRoles = useMemo(
    () => Object.entries(token.roles).filter(([, active]) => active),
    [token.roles],
  );
  const transferPaused = token.pausedFeatures.includes(
    PAUSABLE_FEATURES.transfer,
  );
  const transferPolicyCount = [
    token.policies.transferSender,
    token.policies.transferReceiver,
    token.policies.transferExecutor,
  ].filter((policyId) => policyId !== 0n).length;
  const utilization = useMemo(() => {
    if (token.supplyCap === MAX_UINT128 || token.supplyCap === 0n) return 0;
    const basisPoints = (token.totalSupply * 10_000n) / token.supplyCap;
    return Math.min(Number(basisPoints) / 100, 100);
  }, [token.supplyCap, token.totalSupply]);

  const prepare = async (review: TokenOperationReview) => {
    if (!wallet.address) {
      setError("Connect the wallet that will execute this operation.");
      return;
    }
    try {
      setPreparing(true);
      setError(null);
      setReviewState("ready");
      if (review.permit) {
        await previewPermitRequest(token.address, wallet.address, review.permit);
        setL2FeeEth(null);
      } else {
        const preview = await previewTokenAction(
          token.address,
          wallet.address,
          review.action,
        );
        setL2FeeEth(preview.l2FeeEth);
      }
      setPending(review);
      setReviewOpen(true);
    } catch (previewError) {
      setError(errorMessage(previewError));
    } finally {
      setPreparing(false);
    }
  };

  const execute = async () => {
    if (!pending || !wallet.address || !wallet.provider) return;
    try {
      setReviewState("executing");
      setError(null);
      const result = pending.permit
        ? await executePermitRequest(
            token.address,
            wallet.address,
            wallet.provider,
            pending.permit,
          )
        : await executeTokenAction(
            token.address,
            wallet.address,
            wallet.provider,
            pending.action,
          );
      setReviewState("success");
      onReceipt({
        id: result.hash,
        type: pending.permit ? "permit" : pending.action.kind,
        title: pending.title,
        description: token.symbol,
        status: "confirmed",
        hash: result.hash,
        tokenAddress: token.address,
        blockNumber: result.receipt.blockNumber.toString(),
        createdAt: Date.now(),
      });
      await onRefresh();
    } catch (executionError) {
      setReviewState("error");
      setError(errorMessage(executionError));
    }
  };

  const prepareMint = () => {
    try {
      const recipient = normalizeAddress(resolvedMintRecipient);
      const amount = parseUnits(mintAmount, token.decimals);
      if (amount <= 0n) throw new Error("Mint amount must be greater than zero.");
      const action: B20TokenAction = useMintMemo
        ? { kind: "mint-with-memo", recipient, amount, memo: memoToBytes32(mintMemo) }
        : { kind: "mint", recipient, amount };
      void prepare({
        action,
        title: `Mint ${mintAmount} ${token.symbol}`,
        description: "New supply will be issued to the selected recipient.",
        risk: "medium",
        rows: [
          { label: "Mode", value: useMintMemo ? "Mint with memo" : "Mint" },
          { label: "Amount", value: `${mintAmount} ${token.symbol}` },
          { label: "Recipient", value: recipient, mono: true },
          { label: "Memo", value: useMintMemo ? mintMemo || "Zero bytes32" : "None" },
          { label: "Supply after", value: `${formatTokenAmount(token.totalSupply + amount, token.decimals)} ${token.symbol}` },
        ],
      });
    } catch (mintError) {
      setError(errorMessage(mintError));
    }
  };

  const prepareBurn = () => {
    try {
      const amount = parseUnits(burnAmount, token.decimals);
      if (amount <= 0n) throw new Error("Burn amount must be greater than zero.");
      if (amount > token.balance) throw new Error("Burn amount cannot exceed your connected wallet balance.");
      const action: B20TokenAction = useBurnMemo
        ? { kind: "burn-with-memo", amount, memo: memoToBytes32(burnMemo) }
        : { kind: "burn", amount };
      void prepare({
        action,
        title: `Burn ${burnAmount} ${token.symbol}`,
        description: "This permanently removes tokens from the connected wallet and total supply.",
        risk: "high",
        rows: [
          { label: "Mode", value: useBurnMemo ? "Burn with memo" : "Burn" },
          { label: "Amount", value: `${burnAmount} ${token.symbol}` },
          { label: "Memo", value: useBurnMemo ? burnMemo || "Zero bytes32" : "None" },
          { label: "Balance after", value: `${formatTokenAmount(token.balance - amount, token.decimals)} ${token.symbol}` },
          { label: "Supply after", value: `${formatTokenAmount(token.totalSupply - amount, token.decimals)} ${token.symbol}` },
        ],
      });
    } catch (burnError) {
      setError(errorMessage(burnError));
    }
  };

  const prepareBlockedBurn = () => {
    try {
      const account = normalizeAddress(blockedAccount);
      const amount = parseUnits(blockedAmount, token.decimals);
      if (amount <= 0n) throw new Error("Burn amount must be greater than zero.");
      void prepare({
        action: { kind: "burn-blocked", account, amount },
        title: `Burn blocked balance`,
        description: "The target must currently be denied by the transfer-sender policy.",
        risk: "high",
        rows: [
          { label: "Target account", value: account, mono: true },
          { label: "Amount", value: `${blockedAmount} ${token.symbol}` },
          { label: "Required role", value: "Burn blocked" },
          { label: "Eligibility", value: "Validated by transaction simulation" },
        ],
      });
    } catch (blockedError) {
      setError(errorMessage(blockedError));
    }
  };

  const prepareCapUpdate = () => {
    try {
      const amount = parseUnits(newCap, token.decimals);
      if (amount < token.totalSupply) throw new Error("Supply cap cannot be lower than current supply.");
      void prepare({
        action: { kind: "update-supply-cap", amount },
        title: "Update supply cap",
        description: "The maximum issuable supply changes immediately after confirmation.",
        risk: "high",
        rows: [
          { label: "Current cap", value: token.supplyCap === MAX_UINT128 ? "Unbounded" : `${formatTokenAmount(token.supplyCap, token.decimals)} ${token.symbol}` },
          { label: "New cap", value: `${newCap} ${token.symbol}` },
          { label: "Required role", value: "Default admin" },
        ],
      });
    } catch (capError) {
      setError(errorMessage(capError));
    }
  };

  const preparePauseChange = (feature: number, isPaused: boolean) => {
    const label = FEATURE_LABELS.find((item) => item.key === feature)?.label || "Feature";
    void prepare({
      action: { kind: isPaused ? "unpause" : "pause", features: [feature] },
      title: `${isPaused ? "Resume" : "Pause"} ${label.toLowerCase()}`,
      description: `${label} will ${isPaused ? "resume" : "stop"} immediately after confirmation.`,
      risk: isPaused ? "medium" : "high",
      rows: [
        { label: "Surface", value: label },
        { label: "Current state", value: isPaused ? "Paused" : "Active" },
        { label: "New state", value: isPaused ? "Active" : "Paused" },
        { label: "Required role", value: isPaused ? "Unpause" : "Pause" },
      ],
    });
  };

  const prepareNameUpdate = () => {
    try {
      const name = metadataName.trim();
      if (!name) throw new Error("Token name cannot be empty.");
      if (name === token.name) throw new Error("Enter a different token name.");
      void prepare({ action: { kind: "update-name", name }, title: "Update token name", description: "Changing the name also rotates the token's EIP-712 domain separator.", risk: "high", rows: [{ label: "Current name", value: token.name }, { label: "New name", value: name }, { label: "Permit domain", value: "Will rotate" }, { label: "Required role", value: "Metadata" }] });
    } catch (metadataError) { setError(errorMessage(metadataError)); }
  };

  const prepareSymbolUpdate = () => {
    try {
      const symbol = metadataSymbol.trim();
      if (!symbol) throw new Error("Token symbol cannot be empty.");
      if (symbol === token.symbol) throw new Error("Enter a different token symbol.");
      void prepare({ action: { kind: "update-symbol", symbol }, title: "Update token symbol", description: "Wallets and indexers may take time to display the new symbol.", risk: "medium", rows: [{ label: "Current symbol", value: token.symbol }, { label: "New symbol", value: symbol }, { label: "Required role", value: "Metadata" }] });
    } catch (metadataError) { setError(errorMessage(metadataError)); }
  };

  const prepareUriUpdate = () => {
    try {
      const uri = metadataUri.trim();
      if (uri === token.contractUri) throw new Error("Enter a different contract URI.");
      if (uri && !/^(https:\/\/|ipfs:\/\/|ar:\/\/)/i.test(uri)) throw new Error("Use an https://, ipfs://, or ar:// metadata URI.");
      void prepare({ action: { kind: "update-contract-uri", uri }, title: uri ? "Update contract URI" : "Clear contract URI", description: "The ERC-7572 metadata pointer changes immediately after confirmation.", risk: "medium", rows: [{ label: "Current URI", value: token.contractUri || "Not set", mono: true }, { label: "New URI", value: uri || "Empty", mono: true }, { label: "Required role", value: "Metadata" }] });
    } catch (metadataError) { setError(errorMessage(metadataError)); }
  };

  const copyAddress = async () => {
    await navigator.clipboard.writeText(token.address);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const copyTokenLink = async () => {
    const tokenUrl = new URL(window.location.origin);
    tokenUrl.searchParams.set("token", token.address);
    await navigator.clipboard.writeText(tokenUrl.toString());
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 1400);
  };

  return (
    <section className="canvas-section token-workspace">
      <header className="token-header">
        <div className="token-identity">
          <span className="token-glyph">{token.symbol.slice(0, 2)}</span>
          <div className="token-title-block">
            <p className="eyebrow">{token.variant === "asset" ? "B20 Asset" : `B20 Stablecoin - ${token.currency || "Currency unavailable"}`}</p>
            <div className="token-title-row">
              <h1>{token.name}</h1>
              <TokenMarketSnapshot token={token} />
            </div>
            <button className="copy-address" onClick={() => void copyAddress()} type="button"><code>{shortenAddress(token.address, 7)}</code>{copied ? <Check size={14} /> : <Copy size={14} />}</button>
          </div>
        </div>
        <div className="token-header-actions"><Button aria-label="Copy direct token link" onClick={() => void copyTokenLink()} size="icon" title={linkCopied ? "Link copied" : "Copy direct token link"} variant="secondary">{linkCopied ? <Check size={17} /> : <Link2 size={17} />}</Button><Button aria-label="Refresh token state" disabled={refreshing} onClick={() => void onRefresh()} size="icon" title="Refresh token state" variant="secondary"><RefreshCw className={refreshing ? "spin" : undefined} size={17} /></Button><a className="button button-secondary button-md" href={`${BASE_EXPLORER_URL}/token/${token.address}`} rel="noreferrer" target="_blank">BaseScan <ExternalLink size={15} /></a></div>
      </header>

      <div aria-label="Token summary" className="token-facts">
        <div><span>Your balance</span><strong>{formatTokenAmount(token.balance, token.decimals)}</strong><small>{token.scaledBalance !== null ? `${formatTokenAmount(token.scaledBalance, token.decimals)} scaled` : wallet.address ? token.symbol : "Wallet disconnected"}</small></div>
        <div><span>Supply</span><strong>{formatTokenAmount(token.totalSupply, token.decimals)}</strong><small>{token.supplyCap === MAX_UINT128 ? "Unbounded cap" : `${formatTokenAmount(token.supplyCap, token.decimals)} ${token.symbol} cap`}</small></div>
        <div><span>Transfers</span><strong className={transferPaused ? "negative" : "positive"}>{transferPaused ? "Paused" : "Active"}</strong><small>{transferPolicyCount ? `${transferPolicyCount} bound ${transferPolicyCount === 1 ? "policy" : "policies"}` : "No bound policies"}</small></div>
        <div><span>Your authority</span><strong>{activeRoles.length}</strong><small>{activeRoles.length === 1 ? "Active role" : "Active roles"}</small></div>
      </div>
      {token.supplyCap !== MAX_UINT128 ? <div className="supply-progress" aria-label={`${utilization.toFixed(2)} percent of supply cap minted`}><span style={{ width: `${utilization}%` }} /></div> : null}

      <div aria-label="Token workspace" className="workspace-tabs" role="tablist">
        <button aria-selected={tab === "analytics"} onClick={() => setTab("analytics")} role="tab" type="button"><BarChart3 size={16} /> Market</button>
        <button aria-selected={tab === "manage"} onClick={() => setTab("manage")} role="tab" type="button"><Shield size={16} /> Manage</button>
      </div>

      {tab === "manage" ? (
        <div aria-label="Token management section" className="manage-tabs" role="tablist">
          <button aria-selected={manageSection === "supply"} onClick={() => setManageSection("supply")} role="tab" type="button"><Sparkles size={15} /> Supply</button>
          <button aria-selected={manageSection === "controls"} onClick={() => setManageSection("controls")} role="tab" type="button"><Shield size={15} /> Controls</button>
          <button aria-selected={manageSection === "metadata"} onClick={() => setManageSection("metadata")} role="tab" type="button"><FileText size={15} /> Metadata</button>
          <button aria-selected={manageSection === "access"} onClick={() => setManageSection("access")} role="tab" type="button"><KeyRound size={15} /> Access</button>
          <button aria-selected={manageSection === "payments"} onClick={() => setManageSection("payments")} role="tab" type="button"><Send size={15} /> Payments</button>
          {token.variant === "asset" ? <button aria-selected={manageSection === "asset"} onClick={() => setManageSection("asset")} role="tab" type="button"><Database size={15} /> Asset</button> : null}
        </div>
      ) : null}

      {error ? <p className="inline-error workspace-error">{error}</p> : null}

      {tab === "analytics" ? <TokenAnalytics token={token} /> : null}

      {tab === "manage" && manageSection === "supply" ? (
        <div className="operation-grid supply-suite-grid">
          <section className="operation-block"><div className="operation-block-header"><div><p className="eyebrow">Issue supply</p><h2>Mint tokens</h2></div><span className={token.roles.mint ? "permission-granted" : "permission-denied"}>{token.roles.mint ? "Authorized" : "Mint role required"}</span></div><label className="field"><span>Recipient</span><input className="mono-input" onChange={(event) => setMintRecipient(event.target.value)} value={resolvedMintRecipient} /></label><div className="form-grid two-columns"><label className="field"><span>Amount</span><div className="input-suffix-wrap"><input min="0" onChange={(event) => setMintAmount(event.target.value)} step="any" type="number" value={mintAmount} /><span>{token.symbol}</span></div></label><label className="field"><span>Memo</span><input disabled={!useMintMemo} maxLength={32} onChange={(event) => setMintMemo(event.target.value)} value={mintMemo} /></label></div><label className="toggle-row"><input checked={useMintMemo} onChange={(event) => setUseMintMemo(event.target.checked)} type="checkbox" /><span className="toggle-track"><span /></span><span><strong>Emit B20 memo</strong><small>Empty value emits zero bytes32</small></span></label><Button disabled={!token.roles.mint || preparing || !mintAmount} onClick={prepareMint}>{preparing ? <LoaderCircle className="spin" size={17} /> : <ArrowUpRight size={17} />} Review mint</Button></section>
          <section className="operation-block"><div className="operation-block-header"><div><p className="eyebrow">Supply policy</p><h2>Update cap</h2></div><span className={token.roles.admin ? "permission-granted" : "permission-denied"}>{token.roles.admin ? "Admin" : "Admin required"}</span></div><label className="field"><span>New supply cap</span><div className="input-suffix-wrap"><input min="0" onChange={(event) => setNewCap(event.target.value)} step="any" type="number" value={newCap} /><span>{token.symbol}</span></div></label><Button disabled={!token.roles.admin || preparing || !newCap} onClick={prepareCapUpdate} variant="secondary"><LockKeyhole size={17} /> Review cap change</Button></section>
          <section className="operation-block"><div className="operation-block-header"><div><p className="eyebrow">Retire own supply</p><h2>Burn balance</h2></div><span className={token.roles.burn ? "permission-granted" : "permission-denied"}>{token.roles.burn ? "Authorized" : "Burn role required"}</span></div><div className="form-grid two-columns"><label className="field"><span>Amount</span><div className="input-suffix-wrap"><input min="0" onChange={(event) => setBurnAmount(event.target.value)} step="any" type="number" value={burnAmount} /><span>{token.symbol}</span></div></label><label className="field"><span>Memo</span><input disabled={!useBurnMemo} maxLength={32} onChange={(event) => setBurnMemo(event.target.value)} value={burnMemo} /></label></div><label className="toggle-row"><input checked={useBurnMemo} onChange={(event) => setUseBurnMemo(event.target.checked)} type="checkbox" /><span className="toggle-track"><span /></span><span><strong>Emit B20 memo</strong><small>Empty value emits zero bytes32</small></span></label><Button disabled={!token.roles.burn || preparing || !burnAmount} onClick={prepareBurn} variant="danger"><Flame size={17} /> Review burn</Button></section>
          <section className="operation-block danger-operation-block"><div className="operation-block-header"><div><p className="eyebrow">Freeze-and-seize</p><h2>Burn blocked balance</h2></div><span className={token.roles.burnBlocked ? "permission-granted" : "permission-denied"}>{token.roles.burnBlocked ? "Authorized" : "Burn blocked role required"}</span></div><label className="field"><span>Policy-blocked account</span><input className="mono-input" onChange={(event) => setBlockedAccount(event.target.value)} placeholder="0x..." value={blockedAccount} /></label><label className="field"><span>Amount</span><div className="input-suffix-wrap"><input min="0" onChange={(event) => setBlockedAmount(event.target.value)} step="any" type="number" value={blockedAmount} /><span>{token.symbol}</span></div></label><div className="operation-note operation-note-danger"><Shield size={15} /><span>Simulation verifies that the target is denied by the active transfer-sender policy.</span></div><Button disabled={!token.roles.burnBlocked || preparing || !blockedAccount || !blockedAmount} onClick={prepareBlockedBurn} variant="danger"><Flame size={17} /> Review blocked burn</Button></section>
        </div>
      ) : null}

      {tab === "manage" && manageSection === "controls" ? (
        <div className="controls-layout controls-suite-layout">
          <section className="operation-block pause-block"><div className="operation-block-header"><div><p className="eyebrow">Runtime controls</p><h2>Protocol surfaces</h2></div><Pause size={18} /></div><div className="control-list">{FEATURE_LABELS.map((feature) => { const isPaused = token.pausedFeatures.includes(feature.key); const authorized = isPaused ? token.roles.unpause : token.roles.pause; return <div className="control-row" key={feature.key}><span className={`control-status ${isPaused ? "paused" : "running"}`} /><div><strong>{feature.label}</strong><span>{isPaused ? "Paused" : "Active"}</span></div><Button disabled={!authorized || preparing} onClick={() => preparePauseChange(feature.key, isPaused)} size="sm" variant={isPaused ? "secondary" : "danger"}>{isPaused ? "Resume" : "Pause"}</Button></div>; })}</div><div className="operation-note"><KeyRound size={15} /><span>Pause and unpause are separate B20 roles. Default admin authority alone does not execute either operation.</span></div></section>
          <TokenPolicyBindings token={token} preparing={preparing} prepare={(review) => void prepare(review)} onError={setError} />
        </div>
      ) : null}

      {tab === "manage" && manageSection === "metadata" ? (
        <div className="metadata-layout">
          <section className="operation-block"><div className="operation-block-header"><div><p className="eyebrow">Token identity</p><h2>Name and symbol</h2></div><span className={token.roles.metadata ? "permission-granted" : "permission-denied"}>{token.roles.metadata ? "Authorized" : "Metadata role required"}</span></div><div className="metadata-action-stack"><div className="metadata-action-row"><label className="field"><span>Token name</span><input maxLength={80} onChange={(event) => setMetadataName(event.target.value)} value={metadataName} /></label><Button disabled={!token.roles.metadata || preparing || metadataName.trim() === token.name} onClick={prepareNameUpdate} size="sm" variant="secondary">Review name</Button></div><div className="metadata-action-row"><label className="field"><span>Token symbol</span><input maxLength={20} onChange={(event) => setMetadataSymbol(event.target.value)} value={metadataSymbol} /></label><Button disabled={!token.roles.metadata || preparing || metadataSymbol.trim() === token.symbol} onClick={prepareSymbolUpdate} size="sm" variant="secondary">Review symbol</Button></div></div><div className="operation-note operation-note-warning"><LockKeyhole size={15} /><span>A name change rotates the EIP-712 domain and invalidates signatures created for the previous name.</span></div></section>
          <section className="operation-block"><div className="operation-block-header"><div><p className="eyebrow">ERC-7572</p><h2>Contract metadata</h2></div><FileText size={18} /></div><label className="field"><span>Contract URI</span><input className="mono-input" onChange={(event) => setMetadataUri(event.target.value)} placeholder="ipfs://... or https://..." value={metadataUri} /></label><div className="metadata-current-value"><span>Current pointer</span><code>{token.contractUri || "Not set"}</code></div><div className="metadata-current-value"><span>EIP-712 domain separator</span><code>{shortenAddress(token.domainSeparator, 10)}</code></div>{token.variant === "stablecoin" ? <div className="operation-note"><FileText size={15} /><span>Stablecoin currency {token.currency || "--"} and 6 decimals are immutable after creation.</span></div> : null}<Button disabled={!token.roles.metadata || preparing || metadataUri.trim() === token.contractUri} onClick={prepareUriUpdate}><FileText size={17} /> Review URI</Button></section>
        </div>
      ) : null}

      {tab === "manage" && manageSection === "access" ? <TokenAccessOperations token={token} preparing={preparing} prepare={(review) => void prepare(review)} onError={setError} /> : null}
      {tab === "manage" && manageSection === "payments" ? <TokenPaymentOperations token={token} preparing={preparing} prepare={(review) => void prepare(review)} onError={setError} /> : null}
      {tab === "manage" && manageSection === "asset" && token.variant === "asset" ? <TokenAssetOperations token={token} preparing={preparing} prepare={(review) => void prepare(review)} onError={setError} /> : null}

      <TransactionReview
        confirmLabel={pending?.permit ? "Sign then submit" : "Approve in wallet"}
        description={pending?.description || "Review this B20 operation."}
        error={error}
        l2FeeEth={l2FeeEth}
        onClose={() => setReviewOpen(false)}
        onConfirm={() => void execute()}
        open={reviewOpen}
        risk={pending?.risk}
        rows={pending?.rows || []}
        state={reviewState}
        title={pending?.title || "B20 operation"}
      />
    </section>
  );
}
