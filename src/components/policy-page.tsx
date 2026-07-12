"use client";

import { useState } from "react";
import {
  ArrowRightLeft,
  CheckCircle2,
  FileSearch,
  ListFilter,
  LoaderCircle,
  LockKeyhole,
  Plus,
  ShieldCheck,
  UserRoundCog,
} from "lucide-react";
import { zeroAddress } from "viem";

import { useWallet } from "@/components/providers/wallet-provider";
import { TransactionReview, type ReviewRow } from "@/components/transaction-review";
import { Button } from "@/components/ui/button";
import {
  detectPolicyType,
  executePolicyAction,
  inspectPolicy,
  previewPolicyAction,
} from "@/lib/b20/client";
import { B20_POLICY_REGISTRY_ADDRESS } from "@/lib/b20/constants";
import type {
  B20PolicyType,
  PolicyInspection,
  PolicyRegistryAction,
  TransactionReceiptSummary,
} from "@/lib/b20/types";
import {
  errorMessage,
  normalizeAddress,
  parseAddressList,
  shortenAddress,
} from "@/lib/utils";

type PendingPolicyReview = {
  action: PolicyRegistryAction;
  title: string;
  description: string;
  rows: ReviewRow[];
  risk: "low" | "medium" | "high";
};

function parsePolicyId(value: string) {
  if (!/^\d+$/.test(value.trim())) throw new Error("Enter a valid uint64 policy ID.");
  const policyId = BigInt(value.trim());
  if (policyId < 0n || policyId > (1n << 64n) - 1n) {
    throw new Error("Policy ID must fit in uint64.");
  }
  return policyId;
}

export function PolicyPage({
  onReceipt,
}: {
  onReceipt: (receipt: TransactionReceiptSummary) => void;
}) {
  const wallet = useWallet();
  const [inspectId, setInspectId] = useState("0");
  const [inspectAccount, setInspectAccount] = useState("");
  const [inspection, setInspection] = useState<PolicyInspection | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [createType, setCreateType] = useState<B20PolicyType>("blocklist");
  const [createAdmin, setCreateAdmin] = useState("");
  const [createAccounts, setCreateAccounts] = useState("");
  const [manageId, setManageId] = useState("");
  const [manageAccounts, setManageAccounts] = useState("");
  const [memberEnabled, setMemberEnabled] = useState(true);
  const [adminId, setAdminId] = useState("");
  const [nextAdmin, setNextAdmin] = useState("");
  const [renounceConfirmation, setRenounceConfirmation] = useState("");
  const [pending, setPending] = useState<PendingPolicyReview | null>(null);
  const [l2FeeEth, setL2FeeEth] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewState, setReviewState] = useState<
    "ready" | "executing" | "success" | "error"
  >("ready");
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedCreateAdmin = createAdmin || wallet.address || "";

  const runInspection = async (id = inspectId) => {
    try {
      setInspecting(true);
      setError(null);
      const policyId = parsePolicyId(id);
      const account = inspectAccount ? normalizeAddress(inspectAccount) : null;
      const result = await inspectPolicy(policyId, account);
      setInspection(result);
      setInspectId(policyId.toString());
    } catch (inspectionError) {
      setInspection(null);
      setError(errorMessage(inspectionError));
    } finally {
      setInspecting(false);
    }
  };

  const prepare = async (review: PendingPolicyReview) => {
    if (!wallet.address) {
      setError("Connect the wallet that will execute this policy operation.");
      return;
    }
    try {
      setPreparing(true);
      setError(null);
      setReviewState("ready");
      const preview = await previewPolicyAction(wallet.address, review.action);
      setPending(review);
      setL2FeeEth(preview.l2FeeEth);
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
      const result = await executePolicyAction(
        wallet.address,
        wallet.provider,
        pending.action,
      );
      setReviewState("success");
      const createdPolicyId = result.policyId?.toString();
      onReceipt({
        id: result.hash,
        type: pending.action.kind,
        title: pending.title,
        description: createdPolicyId ? `Policy #${createdPolicyId}` : "Policy Registry",
        status: "confirmed",
        hash: result.hash,
        blockNumber: result.receipt.blockNumber.toString(),
        createdAt: Date.now(),
      });
      if (createdPolicyId) {
        setInspectId(createdPolicyId);
        setManageId(createdPolicyId);
        setAdminId(createdPolicyId);
        await runInspection(createdPolicyId);
      } else if (inspection) {
        await runInspection(inspection.policyId.toString());
      }
    } catch (executionError) {
      setReviewState("error");
      setError(errorMessage(executionError));
    }
  };

  const prepareCreate = () => {
    try {
      const admin = normalizeAddress(resolvedCreateAdmin);
      if (admin === zeroAddress) throw new Error("Policy admin cannot be the zero address.");
      const accounts = parseAddressList(createAccounts);
      void prepare({
        action: { kind: "create-policy", admin, policyType: createType, accounts },
        title: `Create ${createType}`,
        description: "A new global Policy Registry entry will be created.",
        risk: createType === "allowlist" ? "high" : "medium",
        rows: [
          { label: "Policy type", value: createType },
          { label: "Initial admin", value: admin, mono: true },
          { label: "Initial members", value: accounts.length.toString() },
          { label: "Default behavior", value: createType === "allowlist" ? "Deny" : "Allow" },
        ],
      });
    } catch (createError) {
      setError(errorMessage(createError));
    }
  };

  const prepareMembers = () => {
    try {
      const policyId = parsePolicyId(manageId);
      const accounts = parseAddressList(manageAccounts);
      if (!accounts.length) throw new Error("Add at least one account.");
      const policyType = detectPolicyType(policyId);
      void prepare({
        action: {
          kind: "update-policy-members",
          policyId,
          policyType,
          enabled: memberEnabled,
          accounts,
        },
        title: `${memberEnabled ? "Add" : "Remove"} ${policyType} members`,
        description: "Every listed account receives the same membership state.",
        risk: memberEnabled && policyType === "blocklist" ? "high" : "medium",
        rows: [
          { label: "Policy ID", value: policyId.toString() },
          { label: "Policy type", value: policyType },
          { label: "Membership", value: memberEnabled ? "Enabled" : "Disabled" },
          { label: "Accounts", value: accounts.length.toString() },
        ],
      });
    } catch (memberError) {
      setError(errorMessage(memberError));
    }
  };

  const prepareAdminAction = (kind: "stage" | "finalize" | "renounce") => {
    try {
      const policyId = parsePolicyId(adminId);
      if (kind === "stage") {
        const admin = normalizeAddress(nextAdmin);
        void prepare({
          action: { kind: "stage-policy-admin", policyId, admin },
          title: "Stage policy admin",
          description: "The proposed admin must finalize the two-step transfer.",
          risk: "high",
          rows: [
            { label: "Policy ID", value: policyId.toString() },
            { label: "Pending admin", value: admin, mono: true },
          ],
        });
        return;
      }
      if (kind === "finalize") {
        void prepare({
          action: { kind: "finalize-policy-admin", policyId },
          title: "Finalize policy admin",
          description: "The connected pending admin becomes the active policy admin.",
          risk: "high",
          rows: [{ label: "Policy ID", value: policyId.toString() }],
        });
        return;
      }
      if (renounceConfirmation !== "RENOUNCE POLICY ADMIN") {
        throw new Error("Type RENOUNCE POLICY ADMIN to unlock permanent renunciation.");
      }
      void prepare({
        action: { kind: "renounce-policy-admin", policyId },
        title: "Permanently freeze policy",
        description: "No account will ever be able to change this policy's membership again.",
        risk: "high",
        rows: [
          { label: "Policy ID", value: policyId.toString() },
          { label: "Result", value: "Permanent admin removal" },
        ],
      });
    } catch (adminError) {
      setError(errorMessage(adminError));
    }
  };

  return (
    <section className="canvas-section policy-page">
      <header className="section-heading page-heading">
        <div><p className="eyebrow">Global registry</p><h1>Policy workspace</h1><p className="section-description">Create, inspect, administer, and test B20 allowlists and blocklists</p></div>
        <span className="registry-address"><ShieldCheck size={15} /><code>{shortenAddress(B20_POLICY_REGISTRY_ADDRESS, 7)}</code></span>
      </header>

      {error ? <p className="inline-error workspace-error">{error}</p> : null}

      <div className="policy-page-layout">
        <section className="registry-section policy-inspector-section">
          <div className="operation-block-header"><div><p className="eyebrow">Read interface</p><h2>Inspect policy</h2></div><FileSearch size={18} /></div>
          <div className="form-grid two-columns">
            <label className="field"><span>Policy ID</span><input className="mono-input" min="0" onChange={(event) => setInspectId(event.target.value)} type="number" value={inspectId} /></label>
            <label className="field"><span>Test account (optional)</span><input className="mono-input" onChange={(event) => setInspectAccount(event.target.value)} placeholder="0x..." value={inspectAccount} /></label>
          </div>
          <Button disabled={inspecting} onClick={() => void runInspection()} variant="secondary">{inspecting ? <LoaderCircle className="spin" size={16} /> : <FileSearch size={16} />} Inspect</Button>
          {inspection ? (
            <dl className="policy-inspection-grid">
              <div><dt>Exists</dt><dd>{inspection.exists ? "Yes" : "No"}</dd></div>
              <div><dt>Type</dt><dd>{inspection.policyType}</dd></div>
              <div><dt>Admin</dt><dd><code>{inspection.admin === zeroAddress ? "None" : shortenAddress(inspection.admin, 6)}</code></dd></div>
              <div><dt>Pending admin</dt><dd><code>{inspection.pendingAdmin === zeroAddress ? "None" : shortenAddress(inspection.pendingAdmin, 6)}</code></dd></div>
              {inspection.authorized !== null ? <div><dt>Test account</dt><dd className={inspection.authorized ? "status-live" : "status-wait"}>{inspection.authorized ? "Authorized" : "Denied"}</dd></div> : null}
            </dl>
          ) : null}
        </section>

        <section className="registry-section">
          <div className="operation-block-header"><div><p className="eyebrow">Permissionless</p><h2>Create policy</h2></div><Plus size={18} /></div>
          <div className="segmented-control compact-segmented">
            <button className={createType === "blocklist" ? "selected" : undefined} onClick={() => setCreateType("blocklist")} type="button">Blocklist</button>
            <button className={createType === "allowlist" ? "selected" : undefined} onClick={() => setCreateType("allowlist")} type="button">Allowlist</button>
          </div>
          <label className="field"><span>Initial admin</span><input className="mono-input" onChange={(event) => setCreateAdmin(event.target.value)} value={resolvedCreateAdmin} /></label>
          <label className="field"><span>Initial accounts</span><textarea onChange={(event) => setCreateAccounts(event.target.value)} placeholder="One address per line or comma-separated" rows={4} value={createAccounts} /></label>
          <Button disabled={preparing || !resolvedCreateAdmin} onClick={prepareCreate}><Plus size={16} /> Review creation</Button>
        </section>

        <section className="registry-section">
          <div className="operation-block-header"><div><p className="eyebrow">Membership</p><h2>Update accounts</h2></div><ListFilter size={18} /></div>
          <label className="field"><span>Policy ID</span><input className="mono-input" min="0" onChange={(event) => setManageId(event.target.value)} type="number" value={manageId} /></label>
          <div className="segmented-control compact-segmented">
            <button className={memberEnabled ? "selected" : undefined} onClick={() => setMemberEnabled(true)} type="button">Set member</button>
            <button className={!memberEnabled ? "selected" : undefined} onClick={() => setMemberEnabled(false)} type="button">Clear member</button>
          </div>
          <label className="field"><span>Accounts</span><textarea onChange={(event) => setManageAccounts(event.target.value)} placeholder="One address per line or comma-separated" rows={4} value={manageAccounts} /></label>
          <Button disabled={preparing || !manageId || !manageAccounts} onClick={prepareMembers}><CheckCircle2 size={16} /> Review membership</Button>
        </section>

        <section className="registry-section">
          <div className="operation-block-header"><div><p className="eyebrow">Two-step control</p><h2>Policy administration</h2></div><UserRoundCog size={18} /></div>
          <label className="field"><span>Policy ID</span><input className="mono-input" min="0" onChange={(event) => setAdminId(event.target.value)} type="number" value={adminId} /></label>
          <label className="field"><span>Proposed admin</span><input className="mono-input" onChange={(event) => setNextAdmin(event.target.value)} placeholder="0x..." value={nextAdmin} /></label>
          <div className="policy-admin-actions"><Button disabled={preparing || !adminId || !nextAdmin} onClick={() => prepareAdminAction("stage")}><ArrowRightLeft size={16} /> Stage</Button><Button disabled={preparing || !adminId} onClick={() => prepareAdminAction("finalize")} variant="secondary">Finalize</Button></div>
          <div className="danger-zone-inline"><label className="field"><span>Permanent renunciation confirmation</span><input onChange={(event) => setRenounceConfirmation(event.target.value)} placeholder="RENOUNCE POLICY ADMIN" value={renounceConfirmation} /></label><Button disabled={preparing || !adminId || renounceConfirmation !== "RENOUNCE POLICY ADMIN"} onClick={() => prepareAdminAction("renounce")} variant="danger"><LockKeyhole size={16} /> Renounce forever</Button></div>
        </section>
      </div>

      <TransactionReview
        confirmLabel="Approve in wallet"
        description={pending?.description || "Review this Policy Registry operation."}
        error={error}
        l2FeeEth={l2FeeEth}
        onClose={() => setReviewOpen(false)}
        onConfirm={() => void execute()}
        open={reviewOpen}
        risk={pending?.risk}
        rows={pending?.rows || []}
        state={reviewState}
        title={pending?.title || "Policy operation"}
      />
    </section>
  );
}
