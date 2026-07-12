"use client";

import { useMemo, useState } from "react";
import {
  Check,
  CircleDollarSign,
  LoaderCircle,
  RefreshCw,
  Rocket,
  ShieldCheck,
} from "lucide-react";
import { zeroAddress, zeroHash, type Address, type Hex } from "viem";

import { useWallet } from "@/components/providers/wallet-provider";
import { TransactionReview } from "@/components/transaction-review";
import { Button } from "@/components/ui/button";
import {
  FormFieldLabel,
  InfoHint,
  RequirementLabel,
  type FieldRequirement,
} from "@/components/ui/field-help";
import {
  executeB20Creation,
  makeB20Salt,
  previewB20Creation,
} from "@/lib/b20/client";
import { PAUSABLE_FEATURES } from "@/lib/b20/constants";
import type {
  B20PolicyScope,
  B20RoleName,
  B20Variant,
  CreateB20Input,
} from "@/lib/b20/types";
import { errorMessage, normalizeAddress, shortenAddress } from "@/lib/utils";

type CreationPreview = Awaited<ReturnType<typeof previewB20Creation>>;

type CreatedResult = {
  tokenAddress: Address;
  hash: Hex;
  blockNumber: bigint;
  name: string;
  symbol: string;
  variant: B20Variant;
};

const ROLE_OPTIONS: Array<{
  key: Exclude<B20RoleName, "admin">;
  label: string;
  description: string;
  assetOnly?: boolean;
  highImpact?: boolean;
}> = [
  { key: "mint", label: "Mint", description: "Issue supply" },
  { key: "burn", label: "Burn", description: "Burn own balance" },
  { key: "pause", label: "Pause", description: "Stop surfaces" },
  { key: "unpause", label: "Unpause", description: "Resume surfaces" },
  { key: "metadata", label: "Metadata", description: "Update identity" },
  { key: "operator", label: "Operator", description: "Asset operations", assetOnly: true },
  { key: "burnBlocked", label: "Burn blocked", description: "Freeze-and-seize", highImpact: true },
];

const POLICY_FIELDS: Array<{
  key: B20PolicyScope;
  label: string;
  description: string;
}> = [
  {
    key: "transferSender",
    label: "Transfer sender",
    description: "Checks the from account on transfer and transferFrom. Use 0 or leave empty for ALWAYS_ALLOW.",
  },
  {
    key: "transferReceiver",
    label: "Transfer receiver",
    description: "Checks the to account on transfer and transferFrom. Use 0 or leave empty for ALWAYS_ALLOW.",
  },
  {
    key: "transferExecutor",
    label: "Transfer executor",
    description: "Checks the transferFrom caller when it differs from the token owner. Direct transfers do not use this scope. Use 0 or leave empty for ALWAYS_ALLOW.",
  },
  {
    key: "mintReceiver",
    label: "Mint receiver",
    description: "Checks every mint recipient, including the initial mint during bootstrap. Use 0 or leave empty for ALWAYS_ALLOW.",
  },
];

const PAUSE_OPTIONS = [
  { key: PAUSABLE_FEATURES.transfer, label: "Transfers" },
  { key: PAUSABLE_FEATURES.mint, label: "Minting" },
  { key: PAUSABLE_FEATURES.burn, label: "Burning" },
];

const EMPTY_POLICIES: Record<B20PolicyScope, string> = {
  transferSender: "0",
  transferReceiver: "0",
  transferExecutor: "0",
  mintReceiver: "0",
};

function FormSectionTitle({
  step,
  title,
  summary,
  description,
  requirement,
}: {
  step: string;
  title: string;
  summary: string;
  description: string;
  requirement: FieldRequirement;
}) {
  return (
    <div className="form-section-title">
      <span>{step}</span>
      <div>
        <div className="form-section-heading-line">
          <strong>{title}</strong>
          <InfoHint label={title}>{description}</InfoHint>
        </div>
        <small>
          <RequirementLabel requirement={requirement} />
          <span>{summary}</span>
        </small>
      </div>
    </div>
  );
}

export function LaunchPanel({
  assetActive,
  stablecoinActive,
  onCreated,
}: {
  assetActive: boolean;
  stablecoinActive: boolean;
  onCreated: (result: CreatedResult) => void;
}) {
  const wallet = useWallet();
  const [variant, setVariant] = useState<B20Variant>("asset");
  const [name, setName] = useState("Pilot Asset");
  const [symbol, setSymbol] = useState("PILOT");
  const [decimals, setDecimals] = useState(18);
  const [currency, setCurrency] = useState("USD");
  const [supplyCap, setSupplyCap] = useState("1000000");
  const [initialMint, setInitialMint] = useState("100000");
  const [initialAdmin, setInitialAdmin] = useState("");
  const [grantedRoles, setGrantedRoles] = useState<B20RoleName[]>([
    "mint",
    "pause",
    "unpause",
    "metadata",
    "operator",
  ]);
  const [contractUri, setContractUri] = useState("");
  const [policies, setPolicies] =
    useState<Record<B20PolicyScope, string>>(EMPTY_POLICIES);
  const [pausedFeatures, setPausedFeatures] = useState<number[]>([]);
  const [salt, setSalt] = useState<Hex>(zeroHash);
  const [preview, setPreview] = useState<CreationPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewState, setReviewState] = useState<
    "ready" | "executing" | "success" | "error"
  >("ready");
  const [error, setError] = useState<string | null>(null);

  const resolvedAdmin = initialAdmin || wallet.address || "";
  const active = variant === "asset" ? assetActive : stablecoinActive;
  const effectiveDecimals = variant === "asset" ? decimals : 6;

  const input = useMemo<CreateB20Input | null>(() => {
    try {
      if (!name.trim()) throw new Error("Token name is required.");
      if (!symbol.trim()) throw new Error("Token symbol is required.");
      if (symbol.trim().length > 12) {
        throw new Error("Token symbol must be 12 characters or shorter.");
      }
      if (variant === "asset" && (decimals < 6 || decimals > 18)) {
        throw new Error("Asset decimals must be between 6 and 18.");
      }
      if (variant === "stablecoin" && !/^[A-Z]+$/.test(currency)) {
        throw new Error("Currency must contain uppercase A-Z characters only.");
      }
      if (supplyCap && Number(supplyCap) <= 0) {
        throw new Error("Supply cap must be greater than zero or left empty.");
      }
      if (contractUri && !/^(https:\/\/|ipfs:\/\/|ar:\/\/)/i.test(contractUri)) {
        throw new Error("Use an https://, ipfs://, or ar:// contract URI.");
      }
      for (const value of Object.values(policies)) {
        if (value.trim() && !/^\d+$/.test(value)) {
          throw new Error("Policy IDs must be unsigned integers.");
        }
      }

      const admin = normalizeAddress(resolvedAdmin || zeroAddress);
      if (
        admin === zeroAddress &&
        (grantedRoles.length > 0 || Number(initialMint || "0") > 0)
      ) {
        throw new Error("Admin-less creation cannot grant roles or mint to the zero address.");
      }

      return {
        variant,
        name: name.trim(),
        symbol: symbol.trim().toUpperCase(),
        decimals: effectiveDecimals,
        currency: currency.trim().toUpperCase(),
        supplyCap,
        initialMint: initialMint || "0",
        initialAdmin: admin,
        grantedRoles,
        contractUri: contractUri.trim(),
        policies,
        pausedFeatures,
        salt,
      };
    } catch {
      return null;
    }
  }, [
    contractUri,
    currency,
    decimals,
    effectiveDecimals,
    grantedRoles,
    initialMint,
    name,
    pausedFeatures,
    policies,
    resolvedAdmin,
    salt,
    supplyCap,
    symbol,
    variant,
  ]);

  const toggleRole = (role: B20RoleName) => {
    setGrantedRoles((current) =>
      current.includes(role)
        ? current.filter((item) => item !== role)
        : [...current, role],
    );
    setPreview(null);
  };

  const togglePause = (feature: number) => {
    setPausedFeatures((current) =>
      current.includes(feature)
        ? current.filter((item) => item !== feature)
        : [...current, feature],
    );
    setPreview(null);
  };

  const regenerateSalt = () => {
    setSalt(makeB20Salt(`${variant}:${name}:${symbol}`));
    setPreview(null);
  };

  const reviewLaunch = async () => {
    setError(null);
    setReviewState("ready");
    if (!active) {
      setError(`The B20 ${variant} variant is not active on Base Mainnet.`);
      return;
    }
    if (!wallet.address) {
      setError("Connect a wallet to prepare this launch.");
      return;
    }
    if (!input) {
      setError("Check the token configuration before continuing.");
      return;
    }

    try {
      setPreviewing(true);
      const launchInput =
        input.salt === zeroHash
          ? { ...input, salt: makeB20Salt(`${variant}:${name}:${symbol}`) }
          : input;
      if (launchInput.salt !== input.salt) setSalt(launchInput.salt);
      const result = await previewB20Creation(launchInput, wallet.address);
      setPreview(result);
      setReviewOpen(true);
    } catch (previewError) {
      setError(errorMessage(previewError));
    } finally {
      setPreviewing(false);
    }
  };

  const launch = async () => {
    if (!input || !wallet.address || !wallet.provider) return;
    try {
      setReviewState("executing");
      setError(null);
      const result = await executeB20Creation(
        input,
        wallet.address,
        wallet.provider,
      );
      setReviewState("success");
      onCreated({
        tokenAddress: result.tokenAddress,
        hash: result.hash,
        blockNumber: result.receipt.blockNumber,
        name: input.name,
        symbol: input.symbol,
        variant: input.variant,
      });
    } catch (launchError) {
      setReviewState("error");
      setError(errorMessage(launchError));
    }
  };

  return (
    <section className="canvas-section launch-section">
      <header className="section-heading page-heading">
        <div>
          <p className="eyebrow">Issue</p>
          <h1>Create B20 token</h1>
          <p className="section-description">
            Canonical factory, deterministic address, and atomic bootstrap configuration
          </p>
        </div>
        <span className={`activation-chip ${active ? "active" : "inactive"}`}>
          <span /> {active ? `${variant} active` : `${variant} inactive`}
        </span>
      </header>

      <div className="launch-layout">
        <form className="operation-form" onSubmit={(event) => event.preventDefault()}>
          <div className="form-section">
            <FormSectionTitle
              description="Asset tokens use configurable immutable decimals from 6 to 18 and add operator features. Stablecoins use fixed 6 decimals and require a self-declared A-Z currency code."
              requirement="required"
              step="01"
              summary="Choose the protocol identity"
              title="Variant"
            />
            <div className="segmented-control variant-control">
              <button aria-pressed={variant === "asset"} className={variant === "asset" ? "selected" : undefined} onClick={() => { setVariant("asset"); setPreview(null); }} type="button">
                <Rocket size={16} /> Asset
              </button>
              <button aria-pressed={variant === "stablecoin"} className={variant === "stablecoin" ? "selected" : undefined} onClick={() => { setVariant("stablecoin"); setPreview(null); }} type="button">
                <CircleDollarSign size={16} /> Stablecoin
              </button>
            </div>
          </div>

          <div className="form-section">
            <FormSectionTitle
              description="Name and symbol can later change with METADATA_ROLE. Asset decimals and Stablecoin currency are fixed permanently at creation."
              requirement="required"
              step="02"
              summary="Core identity; metadata URI is optional"
              title="Identity"
            />
            <div className="form-grid two-columns">
              <label className="field field-wide"><FormFieldLabel description="The human-readable token name. METADATA_ROLE can update it later, but a name change rotates the EIP-712 permit domain and invalidates signatures created for the previous name." label="Token name" requirement="required" /><input maxLength={64} onChange={(event) => setName(event.target.value)} required value={name} /></label>
              <label className="field"><FormFieldLabel description="The ticker displayed by wallets and indexers. This app limits it to 12 characters. METADATA_ROLE can update it later." label="Symbol" requirement="required" /><input maxLength={12} onChange={(event) => setSymbol(event.target.value.toUpperCase())} required value={symbol} /></label>
              {variant === "asset" ? (
                <label className="field"><FormFieldLabel description="Display precision for an Asset token. B20 accepts 6 to 18 decimals, and the value cannot change after creation." label="Decimals" requirement="required" /><input max={18} min={6} onChange={(event) => setDecimals(Number(event.target.value))} required type="number" value={decimals} /></label>
              ) : (
                <label className="field"><FormFieldLabel description="A self-declared ISO-style currency code using A-Z only. It is immutable and does not prove reserves, redemption, or external verification." label="Currency" requirement="required" /><input maxLength={12} onChange={(event) => setCurrency(event.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} required value={currency} /></label>
              )}
              <label className="field field-wide"><FormFieldLabel description="An optional ERC-7572 pointer to issuer or project metadata. Use an https://, ipfs://, or ar:// URI. METADATA_ROLE can update it later." label="Contract URI" requirement="optional" /><input className="mono-input" onChange={(event) => setContractUri(event.target.value)} placeholder="ipfs://... or https://..." value={contractUri} /></label>
            </div>
          </div>

          <div className="form-section">
            <FormSectionTitle
              description="The supply cap limits total issuance. Initial mint creates genesis supply for the initial admin in the same atomic factory transaction."
              requirement="optional"
              step="03"
              summary="Cap and genesis mint"
              title="Supply"
            />
            <div className="form-grid two-columns">
              <label className="field"><FormFieldLabel description="Maximum total supply. Leave empty for the protocol maximum (unbounded). DEFAULT_ADMIN_ROLE can change it later, but never below current supply." label="Supply cap" requirement="optional" /><input min="0" onChange={(event) => setSupplyCap(event.target.value)} placeholder="Empty = unbounded" step="any" type="number" value={supplyCap} /></label>
              <label className="field"><FormFieldLabel description="Genesis amount minted to the initial admin during creation. Use 0 or leave empty for no initial supply. It cannot exceed the supply cap." label="Initial mint" requirement="optional" /><input min="0" onChange={(event) => setInitialMint(event.target.value)} placeholder="0 = no initial mint" step="any" type="number" value={initialMint} /></label>
            </div>
          </div>

          <div className="form-section">
            <FormSectionTitle
              description="The initial admin receives DEFAULT_ADMIN_ROLE. Selected roles are granted to that address during bootstrap. The zero address creates a permanently admin-less token and cannot be combined with role grants or an initial mint."
              requirement="conditional"
              step="04"
              summary="Admin and optional bootstrap roles"
              title="Authority"
            />
            <label className="field"><FormFieldLabel description="Defaults to the connected wallet. This address receives DEFAULT_ADMIN_ROLE and all selected roles. The zero address is only valid for an intentionally admin-less launch and is irreversible." label="Initial admin" requirement="conditional" /><input className="mono-input" onChange={(event) => setInitialAdmin(event.target.value)} placeholder="Defaults to connected wallet" value={resolvedAdmin} /></label>
            <div className="launch-role-grid">
              {ROLE_OPTIONS.filter((role) => !role.assetOnly || variant === "asset").map((role) => (
                <label className={role.highImpact ? "high-impact-option" : undefined} key={role.key}>
                  <input checked={grantedRoles.includes(role.key)} onChange={() => toggleRole(role.key)} type="checkbox" />
                  <span><strong>{role.label}</strong><small>{role.description}</small></span>
                </label>
              ))}
            </div>
          </div>

          <div className="form-section">
            <FormSectionTitle
              description="Each scope references an existing uint64 Policy Registry ID. ID 0 is the built-in ALWAYS_ALLOW policy. Non-zero IDs are validated and bound atomically during creation."
              requirement="optional"
              step="05"
              summary="Policy Registry scope bindings"
              title="Policies"
            />
            <div className="form-grid two-columns">
              {POLICY_FIELDS.map((field) => (
                <label className="field" key={field.key}><FormFieldLabel description={field.description} label={`${field.label} policy ID`} requirement="optional" /><input className="mono-input" min="0" onChange={(event) => setPolicies((current) => ({ ...current, [field.key]: event.target.value }))} placeholder="0 = always allow" type="number" value={policies[field.key]} /></label>
              ))}
            </div>
          </div>

          <div className="form-section">
            <FormSectionTitle
              description="Checked surfaces are paused immediately after bootstrap. Transfers, minting, and burning are independent. Resuming a surface later requires UNPAUSE_ROLE."
              requirement="optional"
              step="06"
              summary="Selected surfaces start paused"
              title="Initial state"
            />
            <div className="feature-check-grid">
              {PAUSE_OPTIONS.map((feature) => (
                <label key={feature.key}><input checked={pausedFeatures.includes(feature.key)} onChange={() => togglePause(feature.key)} type="checkbox" /><span>{feature.label}</span></label>
              ))}
            </div>
          </div>
        </form>

        <aside className="launch-preview">
          <div className="preview-header">
            <span className="token-glyph">{symbol.slice(0, 2) || "B2"}</span>
            <div><p className="eyebrow">Launch preview</p><h2>{name || "Untitled token"}</h2><span>{symbol || "--"} · {effectiveDecimals} decimals</span></div>
          </div>
          <dl className="preview-list">
            <div><dt>Variant</dt><dd>B20 {variant === "asset" ? "Asset" : "Stablecoin"}</dd></div>
            {variant === "stablecoin" ? <div><dt>Currency</dt><dd>{currency || "--"}</dd></div> : null}
            <div><dt>Supply cap</dt><dd>{supplyCap || "Unbounded"} {symbol}</dd></div>
            <div><dt>Initial mint</dt><dd>{initialMint || "0"} {symbol}</dd></div>
            <div><dt>Granted roles</dt><dd>{grantedRoles.filter((role) => role !== "operator" || variant === "asset").length}</dd></div>
            <div><dt>Admin</dt><dd className="mono-value">{resolvedAdmin ? shortenAddress(resolvedAdmin, 6) : "Connect wallet"}</dd></div>
            <div><dt>Predicted address</dt><dd className="mono-value">{preview ? shortenAddress(preview.predictedAddress, 6) : "Calculated on review"}</dd></div>
          </dl>
          <div className="salt-row"><div><span className="salt-label-line"><span>Creation salt</span><InfoHint label="Creation salt">Random 32-byte entropy combined with the deployer and variant to derive the deterministic token address. The app generates it automatically; regenerating it changes the predicted address.</InfoHint><RequirementLabel requirement="automatic" /></span><code>{shortenAddress(salt, 8)}</code></div><Button aria-label="Regenerate creation salt" onClick={regenerateSalt} size="icon" title="Generate a new creation salt" variant="ghost"><RefreshCw size={16} /></Button></div>
          <div className="safety-note"><ShieldCheck size={17} /><span>All init calls are simulated atomically before the wallet request.</span></div>
          {variant === "stablecoin" ? <div className="operation-note operation-note-warning"><CircleDollarSign size={15} /><span>Currency is self-declared and does not prove reserves or redemption.</span></div> : null}
          {error ? <p className="inline-error">{error}</p> : null}
          <Button className="full-width-button" disabled={previewing || !active} onClick={() => void reviewLaunch()}>{previewing ? <LoaderCircle className="spin" size={17} /> : <Check size={17} />}{previewing ? "Simulating" : "Review launch"}</Button>
        </aside>
      </div>

      <TransactionReview
        confirmLabel="Approve in wallet"
        description="One factory transaction creates and configures this B20 token."
        error={error}
        l2FeeEth={preview?.l2FeeEth}
        onClose={() => setReviewOpen(false)}
        onConfirm={() => void launch()}
        open={reviewOpen}
        risk={grantedRoles.includes("burnBlocked") ? "high" : "medium"}
        rows={[
          { label: "Type", value: `B20 ${variant === "asset" ? "Asset" : "Stablecoin"}` },
          { label: "Name", value: name },
          { label: "Symbol", value: symbol },
          { label: "Supply cap", value: `${supplyCap || "Unbounded"} ${symbol}` },
          { label: "Initial mint", value: `${initialMint || "0"} ${symbol}` },
          { label: "Granted roles", value: grantedRoles.join(", ") || "None" },
          { label: "Admin", value: resolvedAdmin, mono: true },
          { label: "Token address", value: preview?.predictedAddress || "Pending simulation", mono: true },
        ]}
        state={reviewState}
        title={`Create B20 ${variant === "asset" ? "Asset" : "Stablecoin"}`}
      />
    </section>
  );
}
