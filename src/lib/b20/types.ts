import type { Address, Hex } from "viem";

export type B20Variant = "asset" | "stablecoin";
export type B20PolicyType = "blocklist" | "allowlist";
export type B20PolicyScope =
  | "transferSender"
  | "transferReceiver"
  | "transferExecutor"
  | "mintReceiver";
export type B20RoleName =
  | "admin"
  | "mint"
  | "burn"
  | "burnBlocked"
  | "pause"
  | "unpause"
  | "metadata"
  | "operator";

export type B20Token = {
  address: Address;
  variant: B20Variant;
  name: string;
  symbol: string;
  decimals: number;
  totalSupply: bigint;
  supplyCap: bigint;
  balance: bigint;
  contractUri: string;
  currency: string | null;
  multiplier: bigint | null;
  scaledBalance: bigint | null;
  domainSeparator: Hex;
  permitNonce: bigint;
  pausedFeatures: number[];
  policies: Record<B20PolicyScope, bigint>;
  roles: Record<B20RoleName, boolean>;
  roleAdmins: Record<B20RoleName, Hex>;
  syncedAtBlock: bigint;
};

export type StoredToken = {
  address: Address;
  addedAt: number;
  source: "created" | "imported" | "discovered";
};

export type ProtocolStatus = {
  asset: boolean;
  stablecoin: boolean;
  blockNumber: bigint;
};

export type CreateB20Input = {
  variant: B20Variant;
  name: string;
  symbol: string;
  decimals: number;
  currency: string;
  supplyCap: string;
  initialMint: string;
  initialAdmin: Address;
  grantedRoles: B20RoleName[];
  contractUri: string;
  policies: Record<B20PolicyScope, string>;
  pausedFeatures: number[];
  salt: Hex;
};

export type B20TokenAction =
  | {
      kind: "mint";
      recipient: Address;
      amount: bigint;
    }
  | {
      kind: "mint-with-memo";
      recipient: Address;
      amount: bigint;
      memo: Hex;
    }
  | {
      kind: "burn";
      amount: bigint;
    }
  | {
      kind: "burn-with-memo";
      amount: bigint;
      memo: Hex;
    }
  | {
      kind: "burn-blocked";
      account: Address;
      amount: bigint;
    }
  | {
      kind: "transfer";
      recipient: Address;
      amount: bigint;
    }
  | {
      kind: "transfer-with-memo";
      recipient: Address;
      amount: bigint;
      memo: Hex;
    }
  | {
      kind: "transfer-from";
      owner: Address;
      recipient: Address;
      amount: bigint;
    }
  | {
      kind: "transfer-from-with-memo";
      owner: Address;
      recipient: Address;
      amount: bigint;
      memo: Hex;
    }
  | {
      kind: "approve";
      spender: Address;
      amount: bigint;
    }
  | {
      kind: "update-supply-cap";
      amount: bigint;
    }
  | {
      kind: "pause";
      features: number[];
    }
  | {
      kind: "unpause";
      features: number[];
    }
  | {
      kind: "update-name";
      name: string;
    }
  | {
      kind: "update-symbol";
      symbol: string;
    }
  | {
      kind: "update-contract-uri";
      uri: string;
    }
  | {
      kind: "grant-role";
      role: Hex;
      account: Address;
    }
  | {
      kind: "revoke-role";
      role: Hex;
      account: Address;
    }
  | {
      kind: "renounce-role";
      role: Hex;
      account: Address;
    }
  | {
      kind: "set-role-admin";
      role: Hex;
      adminRole: Hex;
    }
  | {
      kind: "renounce-last-admin";
    }
  | {
      kind: "update-policy";
      scope: Hex;
      policyId: bigint;
    }
  | {
      kind: "update-multiplier";
      multiplier: bigint;
    }
  | {
      kind: "batch-mint";
      recipients: Address[];
      amounts: bigint[];
    }
  | {
      kind: "announce";
      internalCalls: Hex[];
      id: string;
      description: string;
      uri: string;
    }
  | {
      kind: "update-extra-metadata";
      key: string;
      value: string;
    };

export type B20PermitRequest = {
  spender: Address;
  value: bigint;
  deadline: bigint;
};

export type PolicyRegistryAction =
  | {
      kind: "create-policy";
      admin: Address;
      policyType: B20PolicyType;
      accounts: Address[];
    }
  | {
      kind: "update-policy-members";
      policyId: bigint;
      policyType: B20PolicyType;
      enabled: boolean;
      accounts: Address[];
    }
  | {
      kind: "stage-policy-admin";
      policyId: bigint;
      admin: Address;
    }
  | {
      kind: "finalize-policy-admin";
      policyId: bigint;
    }
  | {
      kind: "renounce-policy-admin";
      policyId: bigint;
    };

export type PolicyInspection = {
  policyId: bigint;
  exists: boolean;
  policyType: B20PolicyType;
  admin: Address;
  pendingAdmin: Address;
  authorized: boolean | null;
};

export type TransactionReceiptSummary = {
  id: string;
  type:
    | "create"
    | "import"
    | "permit"
    | "send-eth"
    | "send-usdc"
    | B20TokenAction["kind"]
    | PolicyRegistryAction["kind"];
  title: string;
  description: string;
  status: "confirmed" | "failed";
  hash?: Hex;
  tokenAddress?: Address;
  blockNumber?: string;
  createdAt: number;
};

export type RecentB20 = {
  address: Address;
  variant: B20Variant;
  name: string;
  symbol: string;
  decimals: number;
  blockNumber: bigint;
  transactionHash: Hex;
};

export type B20OverviewSnapshot = {
  protocolStatus: ProtocolStatus;
  recentTokens: RecentB20[];
  fromBlock: bigint;
  fetchedAt: string;
};
