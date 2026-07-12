"use client";

import { useState } from "react";
import {
  ArrowLeftRight,
  FileStack,
  Gauge,
  LoaderCircle,
  Megaphone,
  Search,
  Tags,
} from "lucide-react";
import { formatUnits, isHex, parseUnits, type Address, type Hex } from "viem";

import type { PrepareTokenOperation } from "@/components/token-operation-review";
import { Button } from "@/components/ui/button";
import {
  convertAssetBalance,
  encodeTokenAction,
  readAnnouncementIdStatus,
  readExtraMetadata,
} from "@/lib/b20/client";
import { WAD_PRECISION } from "@/lib/b20/constants";
import type { B20Token, B20TokenAction } from "@/lib/b20/types";
import {
  errorMessage,
  formatTokenAmount,
  normalizeAddress,
} from "@/lib/utils";

function parseBatchRows(value: string, decimals: number) {
  const rows = value.split(/\r?\n/).map((row) => row.trim()).filter(Boolean);
  if (!rows.length) throw new Error("Add at least one recipient and amount row.");
  const recipients: Address[] = [];
  const amounts: bigint[] = [];
  for (const [index, row] of rows.entries()) {
    const [rawAddress, rawAmount, ...extra] = row.split(/[\s,;]+/).filter(Boolean);
    if (!rawAddress || !rawAmount || extra.length) {
      throw new Error(`Row ${index + 1} must contain exactly address and amount.`);
    }
    const amount = parseUnits(rawAmount, decimals);
    if (amount <= 0n) throw new Error(`Row ${index + 1} amount must be greater than zero.`);
    recipients.push(normalizeAddress(rawAddress));
    amounts.push(amount);
  }
  return { recipients, amounts };
}

export function TokenAssetOperations({
  token,
  preparing,
  prepare,
  onError,
}: {
  token: B20Token;
  preparing: boolean;
  prepare: PrepareTokenOperation;
  onError: (message: string | null) => void;
}) {
  const [multiplier, setMultiplier] = useState(
    formatUnits(token.multiplier ?? WAD_PRECISION, 18),
  );
  const [announceMultiplier, setAnnounceMultiplier] = useState(true);
  const [multiplierAnnouncementId, setMultiplierAnnouncementId] = useState("");
  const [batchRows, setBatchRows] = useState("");
  const [announceBatch, setAnnounceBatch] = useState(true);
  const [batchAnnouncementId, setBatchAnnouncementId] = useState("");
  const [batchDescription, setBatchDescription] = useState("Batch issuance");
  const [batchUri, setBatchUri] = useState("");
  const [announcementId, setAnnouncementId] = useState("");
  const [announcementDescription, setAnnouncementDescription] = useState("");
  const [announcementUri, setAnnouncementUri] = useState("");
  const [announcementCalls, setAnnouncementCalls] = useState("");
  const [extraKey, setExtraKey] = useState("");
  const [extraValue, setExtraValue] = useState("");
  const [extraLookup, setExtraLookup] = useState<string | null>(null);
  const [conversionAmount, setConversionAmount] = useState("");
  const [conversionDirection, setConversionDirection] = useState<
    "raw-to-scaled" | "scaled-to-raw"
  >("raw-to-scaled");
  const [conversionResult, setConversionResult] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  const requireUnusedAnnouncement = async (id: string) => {
    if (!id.trim()) throw new Error("Announcement ID is required.");
    if (await readAnnouncementIdStatus(token.address, id.trim())) {
      throw new Error("This announcement ID has already been consumed.");
    }
  };

  const prepareMultiplier = async () => {
    try {
      onError(null);
      const value = parseUnits(multiplier, 18);
      if (value <= 0n) throw new Error("Multiplier must be greater than zero.");
      const innerAction: B20TokenAction = { kind: "update-multiplier", multiplier: value };
      if (announceMultiplier) {
        await requireUnusedAnnouncement(multiplierAnnouncementId);
        prepare({
          action: {
            kind: "announce",
            internalCalls: [encodeTokenAction(innerAction)],
            id: multiplierAnnouncementId.trim(),
            description: `Update multiplier to ${multiplier}`,
            uri: "",
          },
          title: "Announce multiplier update",
          description: "The disclosure bracket and multiplier update execute atomically.",
          risk: "high",
          rows: [
            { label: "Current multiplier", value: formatUnits(token.multiplier ?? WAD_PRECISION, 18) },
            { label: "New multiplier", value: multiplier },
            { label: "Announcement ID", value: multiplierAnnouncementId },
          ],
        });
      } else {
        prepare({
          action: innerAction,
          title: "Update Asset multiplier",
          description: "All scaled balance views change immediately; raw balances remain unchanged.",
          risk: "high",
          rows: [
            { label: "Current multiplier", value: formatUnits(token.multiplier ?? WAD_PRECISION, 18) },
            { label: "New multiplier", value: multiplier },
            { label: "Announcement", value: "Not wrapped" },
          ],
        });
      }
    } catch (multiplierError) {
      onError(errorMessage(multiplierError));
    }
  };

  const prepareBatch = async () => {
    try {
      onError(null);
      const { recipients, amounts } = parseBatchRows(batchRows, token.decimals);
      const total = amounts.reduce((sum, amount) => sum + amount, 0n);
      const innerAction: B20TokenAction = { kind: "batch-mint", recipients, amounts };
      const rows = [
        { label: "Recipients", value: recipients.length.toString() },
        { label: "Total issuance", value: `${formatTokenAmount(total, token.decimals)} ${token.symbol}` },
        { label: "Supply after", value: `${formatTokenAmount(token.totalSupply + total, token.decimals)} ${token.symbol}` },
      ];
      if (announceBatch) {
        await requireUnusedAnnouncement(batchAnnouncementId);
        prepare({
          action: {
            kind: "announce",
            internalCalls: [encodeTokenAction(innerAction)],
            id: batchAnnouncementId.trim(),
            description: batchDescription.trim() || "Batch issuance",
            uri: batchUri.trim(),
          },
          title: "Announce batch mint",
          description: "The announcement and all mint rows execute atomically or revert together.",
          risk: "high",
          rows: [...rows, { label: "Announcement ID", value: batchAnnouncementId }],
        });
      } else {
        prepare({
          action: innerAction,
          title: "Batch mint",
          description: "Every issuance row executes atomically without an announcement bracket.",
          risk: "high",
          rows: [...rows, { label: "Announcement", value: "Not wrapped" }],
        });
      }
    } catch (batchError) {
      onError(errorMessage(batchError));
    }
  };

  const prepareAnnouncement = async () => {
    try {
      onError(null);
      await requireUnusedAnnouncement(announcementId);
      if (!announcementDescription.trim()) throw new Error("Announcement description is required.");
      const internalCalls = announcementCalls
        .split(/\r?\n/)
        .map((call) => call.trim())
        .filter(Boolean)
        .map((call) => {
          if (!isHex(call) || call.length < 10 || call.length % 2 !== 0) {
            throw new Error("Each internal call must be valid calldata with a 4-byte selector.");
          }
          return call as Hex;
        });
      prepare({
        action: {
          kind: "announce",
          internalCalls,
          id: announcementId.trim(),
          description: announcementDescription.trim(),
          uri: announcementUri.trim(),
        },
        title: "Publish Asset announcement",
        description: internalCalls.length
          ? "The disclosure bracket executes each reviewed raw internal call atomically."
          : "A pure onchain disclosure will be emitted without an inner state change.",
        risk: internalCalls.length ? "high" : "medium",
        rows: [
          { label: "Announcement ID", value: announcementId },
          { label: "Description", value: announcementDescription },
          { label: "URI", value: announcementUri || "None", mono: true },
          { label: "Internal calls", value: internalCalls.length.toString() },
        ],
      });
    } catch (announcementError) {
      onError(errorMessage(announcementError));
    }
  };

  const prepareExtraMetadata = () => {
    try {
      onError(null);
      const key = extraKey.trim();
      if (!key) throw new Error("Extra metadata key is required.");
      prepare({
        action: { kind: "update-extra-metadata", key, value: extraValue },
        title: extraValue ? "Update extra metadata" : "Remove extra metadata",
        description: "The Asset key/value entry changes immediately after confirmation.",
        risk: "medium",
        rows: [
          { label: "Key", value: key },
          { label: "Value", value: extraValue || "Remove entry" },
        ],
      });
    } catch (metadataError) {
      onError(errorMessage(metadataError));
    }
  };

  const lookupExtraMetadata = async () => {
    try {
      setReading(true);
      onError(null);
      if (!extraKey.trim()) throw new Error("Enter a metadata key first.");
      setExtraLookup(await readExtraMetadata(token.address, extraKey.trim()));
    } catch (lookupError) {
      onError(errorMessage(lookupError));
    } finally {
      setReading(false);
    }
  };

  const convertBalance = async () => {
    try {
      setReading(true);
      onError(null);
      const amount = parseUnits(conversionAmount, token.decimals);
      const result = await convertAssetBalance(token.address, amount, conversionDirection);
      setConversionResult(formatTokenAmount(result, token.decimals, 8));
    } catch (conversionError) {
      onError(errorMessage(conversionError));
    } finally {
      setReading(false);
    }
  };

  return (
    <div className="asset-operations-layout">
      <section className="operation-block">
        <div className="operation-block-header"><div><p className="eyebrow">Rebase view</p><h2>Multiplier</h2></div><span className={token.roles.operator ? "permission-granted" : "permission-denied"}>{token.roles.operator ? "Operator" : "Operator required"}</span></div>
        <label className="field"><span>New WAD multiplier</span><input min="0" onChange={(event) => setMultiplier(event.target.value)} step="any" type="number" value={multiplier} /></label>
        <label className="toggle-row"><input checked={announceMultiplier} onChange={(event) => setAnnounceMultiplier(event.target.checked)} type="checkbox" /><span className="toggle-track"><span /></span><span><strong>Wrap in announcement</strong><small>Recommended for holder-impacting changes</small></span></label>
        {announceMultiplier ? <label className="field"><span>Announcement ID</span><input onChange={(event) => setMultiplierAnnouncementId(event.target.value)} placeholder="multiplier-2026-01" value={multiplierAnnouncementId} /></label> : null}
        <Button disabled={!token.roles.operator || preparing || !multiplier || (announceMultiplier && !multiplierAnnouncementId)} onClick={() => void prepareMultiplier()}><Gauge size={16} /> Review multiplier</Button>
      </section>

      <section className="operation-block">
        <div className="operation-block-header"><div><p className="eyebrow">Derived balances</p><h2>Conversion desk</h2></div><ArrowLeftRight size={18} /></div>
        <div className="segmented-control compact-segmented"><button className={conversionDirection === "raw-to-scaled" ? "selected" : undefined} onClick={() => setConversionDirection("raw-to-scaled")} type="button">Raw to scaled</button><button className={conversionDirection === "scaled-to-raw" ? "selected" : undefined} onClick={() => setConversionDirection("scaled-to-raw")} type="button">Scaled to raw</button></div>
        <label className="field"><span>Amount</span><div className="input-suffix-wrap"><input min="0" onChange={(event) => setConversionAmount(event.target.value)} step="any" type="number" value={conversionAmount} /><span>{token.symbol}</span></div></label>
        {conversionResult ? <div className="conversion-result"><span>Converted amount</span><strong>{conversionResult} {token.symbol}</strong></div> : null}
        <Button disabled={reading || !conversionAmount} onClick={() => void convertBalance()} variant="secondary">{reading ? <LoaderCircle className="spin" size={16} /> : <ArrowLeftRight size={16} />} Convert</Button>
      </section>

      <section className="operation-block asset-span-full">
        <div className="operation-block-header"><div><p className="eyebrow">Batched issuance</p><h2>Batch mint</h2></div><span className={token.roles.mint ? "permission-granted" : "permission-denied"}>{token.roles.mint ? "Mint role" : "Mint role required"}</span></div>
        <label className="field"><span>Recipients and amounts</span><textarea className="mono-input" onChange={(event) => setBatchRows(event.target.value)} placeholder={`0x123...,100\n0x456...,250`} rows={5} value={batchRows} /></label>
        <label className="toggle-row"><input checked={announceBatch} onChange={(event) => setAnnounceBatch(event.target.checked)} type="checkbox" /><span className="toggle-track"><span /></span><span><strong>Wrap batch in announcement</strong><small>Requires Operator and Mint roles</small></span></label>
        {announceBatch ? <div className="form-grid three-columns"><label className="field"><span>Announcement ID</span><input onChange={(event) => setBatchAnnouncementId(event.target.value)} value={batchAnnouncementId} /></label><label className="field"><span>Description</span><input onChange={(event) => setBatchDescription(event.target.value)} value={batchDescription} /></label><label className="field"><span>URI</span><input className="mono-input" onChange={(event) => setBatchUri(event.target.value)} value={batchUri} /></label></div> : null}
        <Button disabled={!token.roles.mint || (announceBatch && !token.roles.operator) || preparing || !batchRows || (announceBatch && !batchAnnouncementId)} onClick={() => void prepareBatch()}><FileStack size={16} /> Review batch</Button>
      </section>

      <section className="operation-block">
        <div className="operation-block-header"><div><p className="eyebrow">Disclosure</p><h2>Pure announcement</h2></div><Megaphone size={18} /></div>
        <label className="field"><span>Unique ID</span><input onChange={(event) => setAnnouncementId(event.target.value)} value={announcementId} /></label>
        <label className="field"><span>Description</span><textarea onChange={(event) => setAnnouncementDescription(event.target.value)} rows={3} value={announcementDescription} /></label>
        <label className="field"><span>Reference URI</span><input className="mono-input" onChange={(event) => setAnnouncementUri(event.target.value)} value={announcementUri} /></label>
        <label className="field"><span>Raw internal calldata (optional, one per line)</span><textarea className="mono-input" onChange={(event) => setAnnouncementCalls(event.target.value)} placeholder="0x12345678..." rows={3} value={announcementCalls} /></label>
        <Button disabled={!token.roles.operator || preparing || !announcementId || !announcementDescription} onClick={() => void prepareAnnouncement()}><Megaphone size={16} /> Review announcement</Button>
      </section>

      <section className="operation-block">
        <div className="operation-block-header"><div><p className="eyebrow">Issuer namespace</p><h2>Extra metadata</h2></div><Tags size={18} /></div>
        <label className="field"><span>Key</span><input onChange={(event) => { setExtraKey(event.target.value); setExtraLookup(null); }} placeholder="category" value={extraKey} /></label>
        <label className="field"><span>Value (empty removes)</span><input onChange={(event) => setExtraValue(event.target.value)} value={extraValue} /></label>
        {extraLookup !== null ? <div className="metadata-current-value"><span>Onchain value</span><code>{extraLookup || "Not set"}</code></div> : null}
        <div className="role-action-row"><Button disabled={reading || !extraKey} onClick={() => void lookupExtraMetadata()} variant="secondary"><Search size={16} /> Read</Button><Button disabled={!token.roles.metadata || preparing || !extraKey} onClick={prepareExtraMetadata}><Tags size={16} /> Review update</Button></div>
      </section>
    </div>
  );
}
