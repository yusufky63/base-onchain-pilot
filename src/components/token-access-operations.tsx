"use client";

import { useMemo, useState } from "react";
import { KeyRound, LockKeyhole, ShieldAlert, UserRoundCog } from "lucide-react";
import type { Hex } from "viem";

import { useWallet } from "@/components/providers/wallet-provider";
import type { PrepareTokenOperation } from "@/components/token-operation-review";
import { Button } from "@/components/ui/button";
import { B20_ROLES } from "@/lib/b20/constants";
import type { B20RoleName, B20Token, B20TokenAction } from "@/lib/b20/types";
import { errorMessage, normalizeAddress, shortenAddress } from "@/lib/utils";

const ROLE_OPTIONS: Array<{
  key: B20RoleName;
  label: string;
  description: string;
  assetOnly?: boolean;
}> = [
  { key: "admin", label: "Default admin", description: "Grant roles, bind policies, and update cap" },
  { key: "mint", label: "Mint", description: "Issue new supply" },
  { key: "burn", label: "Burn", description: "Burn the holder's own balance" },
  { key: "burnBlocked", label: "Burn blocked", description: "Seize from policy-blocked accounts" },
  { key: "pause", label: "Pause", description: "Stop selected token surfaces" },
  { key: "unpause", label: "Unpause", description: "Resume selected token surfaces" },
  { key: "metadata", label: "Metadata", description: "Update identity and metadata" },
  { key: "operator", label: "Operator", description: "Operate Asset-only features", assetOnly: true },
];

function parseRoleHash(value: string): Hex {
  if (!/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error("Custom roles must be a 32-byte 0x-prefixed hash.");
  }
  return value as Hex;
}

export function TokenAccessOperations({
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
  const [accessRole, setAccessRole] = useState<B20RoleName>("mint");
  const [accessAccount, setAccessAccount] = useState("");
  const [adminTargetRole, setAdminTargetRole] = useState<B20RoleName>("mint");
  const [newAdminRole, setNewAdminRole] = useState<B20RoleName>("admin");
  const [renounceRole, setRenounceRole] = useState<B20RoleName>("mint");
  const [lastAdminConfirmation, setLastAdminConfirmation] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [customAdminRole, setCustomAdminRole] = useState("");
  const [customAccount, setCustomAccount] = useState("");

  const manageableRoles = useMemo(
    () => ROLE_OPTIONS.filter((role) => !role.assetOnly || token.variant === "asset"),
    [token.variant],
  );
  const activeRoles = useMemo(
    () => manageableRoles.filter((role) => token.roles[role.key]),
    [manageableRoles, token.roles],
  );

  const prepareRoleChange = (mode: "grant" | "revoke") => {
    try {
      onError(null);
      const account = normalizeAddress(accessAccount);
      const selected = manageableRoles.find((role) => role.key === accessRole);
      if (!selected) throw new Error("Select a role supported by this B20 variant.");
      const action: B20TokenAction = mode === "grant"
        ? { kind: "grant-role", role: B20_ROLES[selected.key], account }
        : { kind: "revoke-role", role: B20_ROLES[selected.key], account };
      const highImpact = selected.key === "admin" || selected.key === "burnBlocked";
      prepare({
        action,
        title: `${mode === "grant" ? "Grant" : "Revoke"} ${selected.label}`,
        description: `${selected.description}. The role change takes effect immediately.`,
        risk: highImpact ? "high" : mode === "grant" ? "high" : "medium",
        rows: [
          { label: "Action", value: mode === "grant" ? "Grant role" : "Revoke role" },
          { label: "Role", value: selected.label },
          { label: "Account", value: account, mono: true },
          { label: "Admin role hash", value: token.roleAdmins[selected.key], mono: true },
        ],
      });
    } catch (roleError) {
      onError(errorMessage(roleError));
    }
  };

  const prepareRoleAdminChange = () => {
    const target = manageableRoles.find((role) => role.key === adminTargetRole);
    const next = manageableRoles.find((role) => role.key === newAdminRole);
    if (!target || !next) {
      onError("Select roles supported by this B20 variant.");
      return;
    }
    prepare({
      action: {
        kind: "set-role-admin",
        role: B20_ROLES[target.key],
        adminRole: B20_ROLES[next.key],
      },
      title: `Change ${target.label} administrator`,
      description: "Future grants and revocations for this role require the selected admin role.",
      risk: "high",
      rows: [
        { label: "Managed role", value: target.label },
        { label: "Current admin hash", value: token.roleAdmins[target.key], mono: true },
        { label: "New admin role", value: next.label },
        { label: "New admin hash", value: B20_ROLES[next.key], mono: true },
      ],
    });
  };

  const prepareSelfRenunciation = () => {
    if (!wallet.address) {
      onError("Connect the wallet that will renounce its role.");
      return;
    }
    const selected = manageableRoles.find((role) => role.key === renounceRole);
    if (!selected) return;
    prepare({
      action: {
        kind: "renounce-role",
        role: B20_ROLES[selected.key],
        account: wallet.address,
      },
      title: `Renounce ${selected.label}`,
      description: "The connected wallet removes this role from itself.",
      risk: selected.key === "admin" ? "high" : "medium",
      rows: [
        { label: "Role", value: selected.label },
        { label: "Account", value: wallet.address, mono: true },
        { label: "Recovery", value: selected.key === "admin" ? "Requires another admin" : "Role admin may grant again" },
      ],
    });
  };

  const prepareLastAdminRenunciation = () => {
    if (lastAdminConfirmation !== "RENOUNCE LAST ADMIN") {
      onError("Type RENOUNCE LAST ADMIN to unlock permanent admin removal.");
      return;
    }
    prepare({
      action: { kind: "renounce-last-admin" },
      title: "Permanently remove last admin",
      description: "Admin-gated operations become permanently unavailable and admin authority cannot be restored.",
      risk: "high",
      rows: [
        { label: "Required state", value: "Connected wallet is sole default admin" },
        { label: "Role grants", value: "Permanently disabled" },
        { label: "Policy and cap updates", value: "Permanently disabled" },
        { label: "Existing operational roles", value: "Remain active" },
      ],
    });
  };

  const prepareCustomRoleAction = (
    mode: "grant" | "revoke" | "set-admin" | "renounce",
  ) => {
    try {
      onError(null);
      const role = parseRoleHash(customRole);
      let action: B20TokenAction;
      let title: string;
      if (mode === "set-admin") {
        const adminRole = parseRoleHash(customAdminRole);
        action = { kind: "set-role-admin", role, adminRole };
        title = "Set custom role administrator";
      } else {
        const account =
          mode === "renounce"
            ? wallet.address
            : normalizeAddress(customAccount);
        if (!account) throw new Error("Connect the wallet renouncing this custom role.");
        action =
          mode === "grant"
            ? { kind: "grant-role", role, account }
            : mode === "revoke"
              ? { kind: "revoke-role", role, account }
              : { kind: "renounce-role", role, account };
        title = `${mode === "grant" ? "Grant" : mode === "revoke" ? "Revoke" : "Renounce"} custom role`;
      }
      prepare({
        action,
        title,
        description: "User-defined B20 roles have no built-in token behavior unless another role hierarchy references them.",
        risk: "high",
        rows: [
          { label: "Custom role", value: role, mono: true },
          { label: "Operation", value: mode },
          ...(mode === "set-admin"
            ? [{ label: "Admin role", value: customAdminRole, mono: true }]
            : [{ label: "Account", value: mode === "renounce" ? wallet.address || "Disconnected" : customAccount, mono: true }]),
        ],
      });
    } catch (customError) {
      onError(errorMessage(customError));
    }
  };

  return (
    <div className="access-suite-layout">
      <section className="operation-block">
        <div className="operation-block-header"><div><p className="eyebrow">AccessControl</p><h2>Grant or revoke role</h2></div><KeyRound size={18} /></div>
        <div className="form-grid two-columns"><label className="field"><span>Role</span><select onChange={(event) => setAccessRole(event.target.value as B20RoleName)} value={accessRole}>{manageableRoles.map((role) => <option key={role.key} value={role.key}>{role.label}</option>)}</select></label><label className="field"><span>Account</span><input className="mono-input" onChange={(event) => setAccessAccount(event.target.value)} placeholder="0x..." value={accessAccount} /></label></div>
        <div className="role-selection-context"><strong>{manageableRoles.find((role) => role.key === accessRole)?.label}</strong><span>{manageableRoles.find((role) => role.key === accessRole)?.description}</span></div>
        <div className="role-action-row"><Button disabled={preparing || !accessAccount || !wallet.address} onClick={() => prepareRoleChange("grant")}><KeyRound size={16} /> Grant</Button><Button disabled={preparing || !accessAccount || !wallet.address} onClick={() => prepareRoleChange("revoke")} variant="secondary">Revoke</Button></div>
      </section>

      <section className="operation-block">
        <div className="operation-block-header"><div><p className="eyebrow">Role hierarchy</p><h2>Set role administrator</h2></div><UserRoundCog size={18} /></div>
        <div className="form-grid two-columns"><label className="field"><span>Managed role</span><select onChange={(event) => setAdminTargetRole(event.target.value as B20RoleName)} value={adminTargetRole}>{manageableRoles.map((role) => <option key={role.key} value={role.key}>{role.label}</option>)}</select></label><label className="field"><span>New admin role</span><select onChange={(event) => setNewAdminRole(event.target.value as B20RoleName)} value={newAdminRole}>{manageableRoles.map((role) => <option key={role.key} value={role.key}>{role.label}</option>)}</select></label></div>
        <div className="operation-note operation-note-warning"><ShieldAlert size={15} /><span>Changing a role administrator can lock out future grants if no wallet holds the selected admin role.</span></div>
        <Button disabled={preparing || !wallet.address} onClick={prepareRoleAdminChange}><UserRoundCog size={16} /> Review hierarchy</Button>
      </section>

      <section className="operation-block">
        <div className="operation-block-header"><div><p className="eyebrow">Connected wallet</p><h2>Current authority</h2></div><KeyRound size={18} /></div>
        <div className="authority-list">{activeRoles.length ? activeRoles.map((role) => <span key={role.key}>{role.label}</span>) : <p>No fixed B20 roles detected for this wallet.</p>}</div>
        <dl className="role-admin-list">{manageableRoles.map((role) => <div key={role.key}><dt>{role.label}</dt><dd><code>{shortenAddress(token.roleAdmins[role.key], 7)}</code></dd></div>)}</dl>
      </section>

      <section className="operation-block">
        <div className="operation-block-header"><div><p className="eyebrow">Self-service</p><h2>Renounce own role</h2></div><LockKeyhole size={18} /></div>
        <label className="field"><span>Role</span><select onChange={(event) => setRenounceRole(event.target.value as B20RoleName)} value={renounceRole}>{manageableRoles.map((role) => <option key={role.key} value={role.key}>{role.label}</option>)}</select></label>
        <Button disabled={preparing || !wallet.address || !token.roles[renounceRole]} onClick={prepareSelfRenunciation} variant="secondary">Review renunciation</Button>
      </section>

      <section className="operation-block access-span-full danger-operation-block">
        <div className="operation-block-header"><div><p className="eyebrow">Irreversible transition</p><h2>Renounce last admin</h2></div><ShieldAlert size={18} /></div>
        <div className="operation-note operation-note-danger"><ShieldAlert size={15} /><span>This permanently disables all future role grants, role hierarchy changes, policy bindings, and supply-cap updates. There is no recovery path.</span></div>
        <label className="field"><span>Type RENOUNCE LAST ADMIN</span><input onChange={(event) => setLastAdminConfirmation(event.target.value)} value={lastAdminConfirmation} /></label>
        <Button disabled={preparing || !token.roles.admin || lastAdminConfirmation !== "RENOUNCE LAST ADMIN"} onClick={prepareLastAdminRenunciation} variant="danger"><LockKeyhole size={16} /> Review permanent removal</Button>
      </section>

      <section className="operation-block access-span-full">
        <div className="operation-block-header"><div><p className="eyebrow">Advanced AccessControl</p><h2>User-defined role hashes</h2></div><KeyRound size={18} /></div>
        <div className="operation-note"><KeyRound size={15} /><span>Custom roles carry no built-in B20 behavior. They are useful only when assigned as administrators for other roles or interpreted by external systems.</span></div>
        <div className="form-grid three-columns"><label className="field"><span>Custom role bytes32</span><input className="mono-input" onChange={(event) => setCustomRole(event.target.value)} placeholder="0x + 64 hex characters" value={customRole} /></label><label className="field"><span>Account</span><input className="mono-input" onChange={(event) => setCustomAccount(event.target.value)} placeholder="0x..." value={customAccount} /></label><label className="field"><span>New admin role bytes32</span><input className="mono-input" onChange={(event) => setCustomAdminRole(event.target.value)} placeholder="0x + 64 hex characters" value={customAdminRole} /></label></div>
        <div className="custom-role-actions"><Button disabled={preparing || !customRole || !customAccount} onClick={() => prepareCustomRoleAction("grant")}>Grant</Button><Button disabled={preparing || !customRole || !customAccount} onClick={() => prepareCustomRoleAction("revoke")} variant="secondary">Revoke</Button><Button disabled={preparing || !customRole || !customAdminRole} onClick={() => prepareCustomRoleAction("set-admin")} variant="secondary">Set admin</Button><Button disabled={preparing || !customRole || !wallet.address} onClick={() => prepareCustomRoleAction("renounce")} variant="secondary">Renounce self</Button></div>
      </section>
    </div>
  );
}
