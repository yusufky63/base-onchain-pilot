"use client";

import { useState } from "react";
import {
  ArrowRightLeft,
  KeyRound,
  LoaderCircle,
  Search,
  Send,
  Signature,
} from "lucide-react";
import { parseUnits } from "viem";

import type { PrepareTokenOperation } from "@/components/token-operation-review";
import { useWallet } from "@/components/providers/wallet-provider";
import { Button } from "@/components/ui/button";
import { memoToBytes32, readTokenAllowance } from "@/lib/b20/client";
import { PAUSABLE_FEATURES } from "@/lib/b20/constants";
import type { B20Token } from "@/lib/b20/types";
import {
  errorMessage,
  formatTokenAmount,
  normalizeAddress,
  shortenAddress,
} from "@/lib/utils";

export function TokenPaymentOperations({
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
  const wallet = useWallet();
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const [useMemoTransfer, setUseMemoTransfer] = useState(true);
  const [allowanceOwner, setAllowanceOwner] = useState("");
  const [allowanceSpender, setAllowanceSpender] = useState("");
  const [allowance, setAllowance] = useState<bigint | null>(null);
  const [readingAllowance, setReadingAllowance] = useState(false);
  const [approveSpender, setApproveSpender] = useState("");
  const [approveAmount, setApproveAmount] = useState("");
  const [fromOwner, setFromOwner] = useState("");
  const [fromRecipient, setFromRecipient] = useState("");
  const [fromAmount, setFromAmount] = useState("");
  const [fromMemo, setFromMemo] = useState("");
  const [useFromMemo, setUseFromMemo] = useState(false);
  const [permitSpender, setPermitSpender] = useState("");
  const [permitAmount, setPermitAmount] = useState("");
  const [permitMinutes, setPermitMinutes] = useState("60");

  const prepareTransfer = () => {
    try {
      onError(null);
      const to = normalizeAddress(recipient);
      const value = parseUnits(amount, token.decimals);
      if (value <= 0n) throw new Error("Transfer amount must be greater than zero.");
      prepare({
        action: useMemoTransfer
          ? { kind: "transfer-with-memo", recipient: to, amount: value, memo: memoToBytes32(memo) }
          : { kind: "transfer", recipient: to, amount: value },
        title: `Send ${amount} ${token.symbol}`,
        description: useMemoTransfer
          ? "A memo-tagged B20 transfer will be submitted."
          : "A standard ERC-20 compatible transfer will be submitted.",
        risk: "low",
        rows: [
          { label: "Mode", value: useMemoTransfer ? "Transfer with memo" : "Standard transfer" },
          { label: "Amount", value: `${amount} ${token.symbol}` },
          { label: "Recipient", value: to, mono: true },
          ...(useMemoTransfer ? [{ label: "Memo", value: memo || "Empty" }] : []),
        ],
      });
    } catch (transferError) {
      onError(errorMessage(transferError));
    }
  };

  const inspectAllowance = async () => {
    try {
      setReadingAllowance(true);
      onError(null);
      const owner = normalizeAddress(allowanceOwner || wallet.address || "");
      const spender = normalizeAddress(allowanceSpender);
      setAllowance(await readTokenAllowance(token.address, owner, spender));
    } catch (allowanceError) {
      setAllowance(null);
      onError(errorMessage(allowanceError));
    } finally {
      setReadingAllowance(false);
    }
  };

  const prepareApproval = () => {
    try {
      onError(null);
      const spender = normalizeAddress(approveSpender);
      const value = parseUnits(approveAmount, token.decimals);
      prepare({
        action: { kind: "approve", spender, amount: value },
        title: "Set token allowance",
        description: "The spender's ERC-20 allowance is replaced with the exact reviewed amount.",
        risk: value > 0n ? "high" : "medium",
        rows: [
          { label: "Spender", value: spender, mono: true },
          { label: "New allowance", value: `${approveAmount || "0"} ${token.symbol}` },
          { label: "Policy check", value: "Not applied to approve" },
        ],
      });
    } catch (approvalError) {
      onError(errorMessage(approvalError));
    }
  };

  const prepareTransferFrom = () => {
    try {
      onError(null);
      const owner = normalizeAddress(fromOwner);
      const to = normalizeAddress(fromRecipient);
      const value = parseUnits(fromAmount, token.decimals);
      if (value <= 0n) throw new Error("Transfer amount must be greater than zero.");
      prepare({
        action: useFromMemo
          ? { kind: "transfer-from-with-memo", owner, recipient: to, amount: value, memo: memoToBytes32(fromMemo) }
          : { kind: "transfer-from", owner, recipient: to, amount: value },
        title: `Transfer from ${shortenAddress(owner)}`,
        description: "The connected executor spends the owner's existing allowance.",
        risk: "high",
        rows: [
          { label: "Owner", value: owner, mono: true },
          { label: "Recipient", value: to, mono: true },
          { label: "Amount", value: `${fromAmount} ${token.symbol}` },
          { label: "Memo", value: useFromMemo ? fromMemo || "Zero bytes32" : "None" },
        ],
      });
    } catch (transferError) {
      onError(errorMessage(transferError));
    }
  };

  const preparePermit = () => {
    try {
      onError(null);
      if (!wallet.address) throw new Error("Connect the EOA that owns the tokens.");
      const spender = normalizeAddress(permitSpender);
      const value = parseUnits(permitAmount, token.decimals);
      const minutes = Number(permitMinutes);
      if (!Number.isFinite(minutes) || minutes <= 0) {
        throw new Error("Permit validity must be greater than zero minutes.");
      }
      const deadline = BigInt(Math.floor(Date.now() / 1000) + Math.floor(minutes * 60));
      prepare({
        permit: { spender, value, deadline },
        title: "Sign and submit permit",
        description: "The wallet signs EIP-712 data, then submits the resulting EIP-2612 permit onchain.",
        risk: value > 0n ? "high" : "medium",
        rows: [
          { label: "Owner", value: wallet.address, mono: true },
          { label: "Spender", value: spender, mono: true },
          { label: "Allowance", value: `${permitAmount || "0"} ${token.symbol}` },
          { label: "Current nonce", value: token.permitNonce.toString() },
          { label: "Valid for", value: `${minutes} minutes` },
          { label: "Signature support", value: "EOA only" },
        ],
      });
    } catch (permitError) {
      onError(errorMessage(permitError));
    }
  };

  return (
    <div className="payment-suite-layout">
      <section className="operation-block payment-block">
        <div className="operation-block-header"><div><p className="eyebrow">Holder transfer</p><h2>Send tokens</h2></div><Send size={18} /></div>
        <label className="field"><span>Recipient</span><input className="mono-input" onChange={(event) => setRecipient(event.target.value)} placeholder="0x..." value={recipient} /></label>
        <div className="form-grid two-columns"><label className="field"><span>Amount</span><div className="input-suffix-wrap"><input min="0" onChange={(event) => setAmount(event.target.value)} step="any" type="number" value={amount} /><span>{token.symbol}</span></div></label><label className="field"><span>Memo</span><input disabled={!useMemoTransfer} maxLength={32} onChange={(event) => setMemo(event.target.value)} placeholder="order-42" value={memo} /></label></div>
        <label className="toggle-row"><input checked={useMemoTransfer} onChange={(event) => setUseMemoTransfer(event.target.checked)} type="checkbox" /><span className="toggle-track"><span /></span><span><strong>Emit B20 memo</strong><small>Disable for a plain ERC-20 transfer</small></span></label>
        <Button disabled={preparing || !amount || !recipient || !wallet.address} onClick={prepareTransfer}><Send size={16} /> Review transfer</Button>
      </section>

      <aside className="payment-context">
        <p className="eyebrow">Payment context</p>
        <dl><div><dt>Available</dt><dd>{formatTokenAmount(token.balance, token.decimals)} {token.symbol}</dd></div><div><dt>Transfer state</dt><dd>{token.pausedFeatures.includes(PAUSABLE_FEATURES.transfer) ? "Paused" : "Active"}</dd></div><div><dt>Sender policy</dt><dd>{token.policies.transferSender === 0n ? "Open" : `#${token.policies.transferSender}`}</dd></div><div><dt>Receiver policy</dt><dd>{token.policies.transferReceiver === 0n ? "Open" : `#${token.policies.transferReceiver}`}</dd></div><div><dt>Permit nonce</dt><dd>{token.permitNonce.toString()}</dd></div></dl>
      </aside>

      <section className="operation-block">
        <div className="operation-block-header"><div><p className="eyebrow">ERC-20 allowance</p><h2>Approve spender</h2></div><KeyRound size={18} /></div>
        <label className="field"><span>Spender</span><input className="mono-input" onChange={(event) => setApproveSpender(event.target.value)} placeholder="0x..." value={approveSpender} /></label>
        <label className="field"><span>Exact allowance</span><div className="input-suffix-wrap"><input min="0" onChange={(event) => setApproveAmount(event.target.value)} step="any" type="number" value={approveAmount} /><span>{token.symbol}</span></div></label>
        <Button disabled={preparing || !approveSpender || approveAmount === "" || !wallet.address} onClick={prepareApproval}><KeyRound size={16} /> Review approval</Button>
      </section>

      <section className="operation-block">
        <div className="operation-block-header"><div><p className="eyebrow">Read allowance</p><h2>Allowance inspector</h2></div><Search size={18} /></div>
        <label className="field"><span>Owner</span><input className="mono-input" onChange={(event) => setAllowanceOwner(event.target.value)} placeholder={wallet.address || "0x..."} value={allowanceOwner} /></label>
        <label className="field"><span>Spender</span><input className="mono-input" onChange={(event) => setAllowanceSpender(event.target.value)} placeholder="0x..." value={allowanceSpender} /></label>
        {allowance !== null ? <div className="conversion-result"><span>Current allowance</span><strong>{formatTokenAmount(allowance, token.decimals)} {token.symbol}</strong></div> : null}
        <Button disabled={readingAllowance || !allowanceSpender} onClick={() => void inspectAllowance()} variant="secondary">{readingAllowance ? <LoaderCircle className="spin" size={16} /> : <Search size={16} />} Read allowance</Button>
      </section>

      <section className="operation-block payment-span-full">
        <div className="operation-block-header"><div><p className="eyebrow">Delegated movement</p><h2>Transfer from</h2></div><ArrowRightLeft size={18} /></div>
        <div className="form-grid three-columns"><label className="field"><span>Owner</span><input className="mono-input" onChange={(event) => setFromOwner(event.target.value)} placeholder="0x..." value={fromOwner} /></label><label className="field"><span>Recipient</span><input className="mono-input" onChange={(event) => setFromRecipient(event.target.value)} placeholder="0x..." value={fromRecipient} /></label><label className="field"><span>Amount</span><input min="0" onChange={(event) => setFromAmount(event.target.value)} step="any" type="number" value={fromAmount} /></label></div>
        <label className="field"><span>Memo</span><input disabled={!useFromMemo} maxLength={32} onChange={(event) => setFromMemo(event.target.value)} value={fromMemo} /></label>
        <label className="toggle-row"><input checked={useFromMemo} onChange={(event) => setUseFromMemo(event.target.checked)} type="checkbox" /><span className="toggle-track"><span /></span><span><strong>Emit B20 memo</strong><small>Empty value emits zero bytes32</small></span></label>
        <Button disabled={preparing || !fromOwner || !fromRecipient || !fromAmount || !wallet.address} onClick={prepareTransferFrom}><ArrowRightLeft size={16} /> Review transfer from</Button>
      </section>

      <section className="operation-block payment-span-full">
        <div className="operation-block-header"><div><p className="eyebrow">EIP-2612</p><h2>Permit approval</h2></div><Signature size={18} /></div>
        <div className="form-grid three-columns"><label className="field"><span>Spender</span><input className="mono-input" onChange={(event) => setPermitSpender(event.target.value)} placeholder="0x..." value={permitSpender} /></label><label className="field"><span>Allowance</span><input min="0" onChange={(event) => setPermitAmount(event.target.value)} step="any" type="number" value={permitAmount} /></label><label className="field"><span>Valid minutes</span><input min="1" onChange={(event) => setPermitMinutes(event.target.value)} type="number" value={permitMinutes} /></label></div>
        <div className="operation-note operation-note-warning"><Signature size={15} /><span>B20 permit accepts ECDSA signatures from EOAs only. Smart-account signatures are not supported by the protocol.</span></div>
        <Button disabled={preparing || !permitSpender || permitAmount === "" || !wallet.address} onClick={preparePermit}><Signature size={16} /> Review permit</Button>
      </section>
    </div>
  );
}
