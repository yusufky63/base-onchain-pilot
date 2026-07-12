"use client";

import { useState } from "react";
import { CheckCircle2, LoaderCircle, Search, Shield } from "lucide-react";

import type { PrepareTokenOperation } from "@/components/token-operation-review";
import { Button } from "@/components/ui/button";
import { inspectPolicy } from "@/lib/b20/client";
import {
  ALWAYS_ALLOW_POLICY_ID,
  ALWAYS_BLOCK_POLICY_ID,
  B20_POLICY_SCOPES,
} from "@/lib/b20/constants";
import type { B20PolicyScope, B20Token } from "@/lib/b20/types";
import { errorMessage, normalizeAddress, shortenAddress } from "@/lib/utils";

const SCOPE_OPTIONS: Array<{
  key: B20PolicyScope;
  label: string;
  description: string;
}> = [
  { key: "transferSender", label: "Transfer sender", description: "Checks the source account" },
  { key: "transferReceiver", label: "Transfer receiver", description: "Checks the destination account" },
  { key: "transferExecutor", label: "Transfer executor", description: "Checks delegated transfer callers" },
  { key: "mintReceiver", label: "Mint receiver", description: "Checks every mint recipient" },
];

function parsePolicyId(value: string) {
  if (!/^\d+$/.test(value.trim())) throw new Error("Enter a valid uint64 policy ID.");
  const policyId = BigInt(value.trim());
  if (policyId > (1n << 64n) - 1n) throw new Error("Policy ID must fit in uint64.");
  return policyId;
}

export function TokenPolicyBindings({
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
  const [scope, setScope] = useState<B20PolicyScope>("transferSender");
  const [policyId, setPolicyId] = useState(token.policies.transferSender.toString());
  const [testAccount, setTestAccount] = useState("");
  const [authorization, setAuthorization] = useState<boolean | null>(null);
  const [reading, setReading] = useState(false);

  const selectScope = (nextScope: B20PolicyScope) => {
    setScope(nextScope);
    setPolicyId(token.policies[nextScope].toString());
    setAuthorization(null);
  };

  const prepareBinding = async () => {
    try {
      setReading(true);
      onError(null);
      const id = parsePolicyId(policyId);
      const inspection = await inspectPolicy(id);
      if (!inspection.exists) {
        throw new Error("This policy ID does not exist. Create it in Policy workspace first.");
      }
      const selected = SCOPE_OPTIONS.find((item) => item.key === scope)!;
      prepare({
        action: {
          kind: "update-policy",
          scope: B20_POLICY_SCOPES[scope],
          policyId: id,
        },
        title: `Bind ${selected.label} policy`,
        description: "The new policy takes effect on the next operation that checks this scope.",
        risk: id === ALWAYS_ALLOW_POLICY_ID ? "medium" : "high",
        rows: [
          { label: "Scope", value: selected.label },
          { label: "Current policy", value: token.policies[scope].toString() },
          { label: "New policy", value: id.toString() },
          { label: "Policy type", value: inspection.policyType },
          { label: "Policy admin", value: inspection.admin, mono: true },
        ],
      });
    } catch (bindingError) {
      onError(errorMessage(bindingError));
    } finally {
      setReading(false);
    }
  };

  const testAuthorization = async () => {
    try {
      setReading(true);
      onError(null);
      const account = normalizeAddress(testAccount);
      const result = await inspectPolicy(parsePolicyId(policyId), account);
      if (!result.exists) throw new Error("This policy ID does not exist.");
      setAuthorization(result.authorized);
    } catch (testError) {
      setAuthorization(null);
      onError(errorMessage(testError));
    } finally {
      setReading(false);
    }
  };

  return (
    <section className="operation-block policy-binding-block">
      <div className="operation-block-header"><div><p className="eyebrow">Policy integration</p><h2>Bind and test policies</h2></div><span className={token.roles.admin ? "permission-granted" : "permission-denied"}>{token.roles.admin ? "Admin" : "Admin required"}</span></div>
      <dl className="policy-list">
        {SCOPE_OPTIONS.map((item) => (
          <div key={item.key}><dt>{item.label}</dt><dd>{token.policies[item.key] === ALWAYS_ALLOW_POLICY_ID ? "Always allow" : token.policies[item.key] === ALWAYS_BLOCK_POLICY_ID ? "Always block" : `Policy #${token.policies[item.key]}`}</dd></div>
        ))}
      </dl>
      <div className="form-grid two-columns">
        <label className="field"><span>Scope</span><select onChange={(event) => selectScope(event.target.value as B20PolicyScope)} value={scope}>{SCOPE_OPTIONS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
        <label className="field"><span>New policy ID</span><input className="mono-input" min="0" onChange={(event) => { setPolicyId(event.target.value); setAuthorization(null); }} type="number" value={policyId} /></label>
      </div>
      <div className="policy-sentinel-row"><button onClick={() => setPolicyId(ALWAYS_ALLOW_POLICY_ID.toString())} type="button">Always allow · 0</button><button onClick={() => setPolicyId(ALWAYS_BLOCK_POLICY_ID.toString())} type="button">Always block · {ALWAYS_BLOCK_POLICY_ID.toString()}</button></div>
      <Button disabled={!token.roles.admin || preparing || reading || !policyId} onClick={() => void prepareBinding()}><Shield size={16} /> Review binding</Button>
      <div className="policy-test-row"><label className="field"><span>Authorization test account</span><input className="mono-input" onChange={(event) => setTestAccount(event.target.value)} placeholder="0x..." value={testAccount} /></label><Button disabled={reading || !testAccount || !policyId} onClick={() => void testAuthorization()} size="sm" variant="secondary">{reading ? <LoaderCircle className="spin" size={15} /> : <Search size={15} />} Test</Button></div>
      {authorization !== null ? <div className={`policy-test-result ${authorization ? "authorized" : "denied"}`}>{authorization ? <CheckCircle2 size={15} /> : <Shield size={15} />}<span>{shortenAddress(testAccount, 6)} is {authorization ? "authorized" : "denied"} by policy #{policyId}</span></div> : null}
    </section>
  );
}
