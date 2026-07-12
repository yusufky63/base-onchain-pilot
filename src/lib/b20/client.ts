import {
  createPublicClient,
  createWalletClient,
  custom,
  encodeAbiParameters,
  encodeFunctionData,
  formatEther,
  fallback,
  getAddress,
  http,
  keccak256,
  parseEventLogs,
  parseSignature,
  parseUnits,
  stringToHex,
  toBytes,
  zeroAddress,
  type Address,
  type EIP1193Provider,
  type Hex,
} from "viem";
import { base } from "viem/chains";

import {
  b20AssetAbi,
  b20FactoryAbi,
  b20StablecoinAbi,
  b20TokenAbi,
  policyRegistryAbi,
} from "@/lib/b20/abi";
import {
  B20_FACTORY_ADDRESS,
  B20_POLICY_SCOPES,
  B20_POLICY_REGISTRY_ADDRESS,
  B20_POLICY_TYPES,
  B20_ROLES,
  getBaseRpcUrls,
  MAX_UINT128,
} from "@/lib/b20/constants";
import {
  B20_INITIALIZATION_PENDING_MESSAGE,
  type B20InitializationRetryOptions,
  withB20InitializationRetry,
} from "@/lib/b20/inspection-retry";
import type {
  B20RoleName,
  B20PermitRequest,
  B20PolicyType,
  B20Token,
  B20TokenAction,
  B20Variant,
  CreateB20Input,
  PolicyInspection,
  PolicyRegistryAction,
} from "@/lib/b20/types";

function createBaseClient() {
  const rpcUrls = getBaseRpcUrls();
  return createPublicClient({
    chain: base,
    transport: fallback(
      rpcUrls.map((url, index) =>
        http(url, {
          key: `base-rpc-${index}`,
          name: `Base RPC ${index + 1}`,
          retryCount: 1,
          retryDelay: 150,
          timeout: 8_000,
        }),
      ),
      {
        retryCount: 1,
        retryDelay: 150,
      },
    ),
    batch: { multicall: true },
  });
}

let publicClient: ReturnType<typeof createBaseClient> | null = null;

export function getBasePublicClient() {
  if (!publicClient) {
    publicClient = createBaseClient();
  }
  return publicClient;
}

async function safeRead<T>(operation: Promise<T>, fallback: T) {
  try {
    return await operation;
  } catch {
    return fallback;
  }
}

function isTransientRpcError(error: unknown) {
  const message =
    error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /rpc request failed|http request failed|fetch failed|network|timeout|rate limit|\b429\b|\b503\b/i.test(
    message,
  );
}

async function withRpcRetry<T>(operation: () => Promise<T>) {
  try {
    return await operation();
  } catch (error) {
    if (!isTransientRpcError(error)) throw error;
    await new Promise((resolve) => globalThis.setTimeout(resolve, 300));
    return operation();
  }
}

export function detectB20Variant(address: Address): B20Variant {
  const variantByte = Number.parseInt(address.slice(22, 24), 16);
  return variantByte === 1 ? "stablecoin" : "asset";
}

export async function inspectB20Token(
  tokenAddress: Address,
  account?: Address | null,
  retryOptions?: B20InitializationRetryOptions,
): Promise<B20Token> {
  return withB20InitializationRetry(
    () => withRpcRetry(() => inspectB20TokenOnce(tokenAddress, account)),
    retryOptions,
  );
}

async function inspectB20TokenOnce(
  tokenAddress: Address,
  account?: Address | null,
): Promise<B20Token> {
  const client = getBasePublicClient();
  const address = getAddress(tokenAddress);
  const [isB20, isInitialized] = await Promise.all([
    client.readContract({
      address: B20_FACTORY_ADDRESS,
      abi: b20FactoryAbi,
      functionName: "isB20",
      args: [address],
    }),
    client.readContract({
      address: B20_FACTORY_ADDRESS,
      abi: b20FactoryAbi,
      functionName: "isB20Initialized",
      args: [address],
    }),
  ]);

  if (!isB20 || !isInitialized) {
    throw new Error(B20_INITIALIZATION_PENDING_MESSAGE);
  }

  const variant = detectB20Variant(address);
  const [
    name,
    symbol,
    decimals,
    totalSupply,
    supplyCap,
    contractUri,
    pausedFeatures,
    transferSender,
    transferReceiver,
    transferExecutor,
    mintReceiver,
    balance,
    domainSeparator,
    permitNonce,
    syncedAtBlock,
  ] = await Promise.all([
    client.readContract({
      address,
      abi: b20TokenAbi,
      functionName: "name",
    }),
    client.readContract({
      address,
      abi: b20TokenAbi,
      functionName: "symbol",
    }),
    client.readContract({
      address,
      abi: b20TokenAbi,
      functionName: "decimals",
    }),
    client.readContract({
      address,
      abi: b20TokenAbi,
      functionName: "totalSupply",
    }),
    client.readContract({
      address,
      abi: b20TokenAbi,
      functionName: "supplyCap",
    }),
    safeRead(
      client.readContract({
        address,
        abi: b20TokenAbi,
        functionName: "contractURI",
      }),
      "",
    ),
    safeRead(
      client.readContract({
        address,
        abi: b20TokenAbi,
        functionName: "pausedFeatures",
      }),
      [] as readonly number[],
    ),
    client.readContract({
      address,
      abi: b20TokenAbi,
      functionName: "policyId",
      args: [B20_POLICY_SCOPES.transferSender],
    }),
    client.readContract({
      address,
      abi: b20TokenAbi,
      functionName: "policyId",
      args: [B20_POLICY_SCOPES.transferReceiver],
    }),
    client.readContract({
      address,
      abi: b20TokenAbi,
      functionName: "policyId",
      args: [B20_POLICY_SCOPES.transferExecutor],
    }),
    client.readContract({
      address,
      abi: b20TokenAbi,
      functionName: "policyId",
      args: [B20_POLICY_SCOPES.mintReceiver],
    }),
    account
      ? client.readContract({
          address,
          abi: b20TokenAbi,
          functionName: "balanceOf",
          args: [account],
        })
      : Promise.resolve(0n),
    client.readContract({
      address,
      abi: b20TokenAbi,
      functionName: "DOMAIN_SEPARATOR",
    }),
    account
      ? client.readContract({
          address,
          abi: b20TokenAbi,
          functionName: "nonces",
          args: [account],
        })
      : Promise.resolve(0n),
    client.getBlockNumber(),
  ]);

  const roleEntries = await Promise.all(
    (Object.entries(B20_ROLES) as [B20RoleName, Hex][]).map(
      async ([roleName, role]) => [
        roleName,
        account
          ? await safeRead(
              client.readContract({
                address,
                abi: b20TokenAbi,
                functionName: "hasRole",
                args: [role, account],
              }),
              false,
            )
          : false,
      ] as const,
    ),
  );

  const roleAdminEntries = await Promise.all(
    (Object.entries(B20_ROLES) as [B20RoleName, Hex][]).map(
      async ([roleName, role]) => [
        roleName,
        await client.readContract({
          address,
          abi: b20TokenAbi,
          functionName: "getRoleAdmin",
          args: [role],
        }),
      ] as const,
    ),
  );

  const currency =
    variant === "stablecoin"
      ? await safeRead(
          client.readContract({
            address,
            abi: b20StablecoinAbi,
            functionName: "currency",
          }),
          null,
        )
      : null;
  const [multiplier, scaledBalance] =
    variant === "asset"
      ? await Promise.all([
          safeRead(
            client.readContract({
              address,
              abi: b20AssetAbi,
              functionName: "multiplier",
            }),
            null,
          ),
          account
            ? safeRead(
                client.readContract({
                  address,
                  abi: b20AssetAbi,
                  functionName: "scaledBalanceOf",
                  args: [account],
                }),
                null,
              )
            : Promise.resolve(null),
        ])
      : [null, null];

  return {
    address,
    variant,
    name,
    symbol,
    decimals,
    totalSupply,
    supplyCap,
    balance,
    contractUri,
    currency,
    multiplier,
    scaledBalance,
    domainSeparator,
    permitNonce,
    pausedFeatures: [...pausedFeatures],
    policies: {
      transferSender,
      transferReceiver,
      transferExecutor,
      mintReceiver,
    },
    roles: Object.fromEntries(roleEntries) as Record<B20RoleName, boolean>,
    roleAdmins: Object.fromEntries(roleAdminEntries) as Record<B20RoleName, Hex>,
    syncedAtBlock,
  };
}

function encodeB20Creation(input: CreateB20Input) {
  const decimals = input.variant === "stablecoin" ? 6 : input.decimals;
  const supplyCap = input.supplyCap
    ? parseUnits(input.supplyCap, decimals)
    : MAX_UINT128;
  const initialMint = input.initialMint
    ? parseUnits(input.initialMint, decimals)
    : 0n;

  if (initialMint > supplyCap) {
    throw new Error("Initial mint cannot exceed the supply cap.");
  }

  if (
    input.variant === "stablecoin" &&
    (!input.currency || !/^[A-Z]+$/.test(input.currency))
  ) {
    throw new Error("Stablecoin currency must use uppercase A-Z characters only.");
  }

  const params =
    input.variant === "asset"
      ? encodeAbiParameters(
          [
            {
              type: "tuple",
              components: [
                { name: "version", type: "uint8" },
                { name: "name", type: "string" },
                { name: "symbol", type: "string" },
                { name: "initialAdmin", type: "address" },
                { name: "decimals", type: "uint8" },
              ],
            },
          ],
          [
            {
              version: 1,
              name: input.name.trim(),
              symbol: input.symbol.trim().toUpperCase(),
              initialAdmin: input.initialAdmin,
              decimals,
            },
          ],
        )
      : encodeAbiParameters(
          [
            {
              type: "tuple",
              components: [
                { name: "version", type: "uint8" },
                { name: "name", type: "string" },
                { name: "symbol", type: "string" },
                { name: "initialAdmin", type: "address" },
                { name: "currency", type: "string" },
              ],
            },
          ],
          [
            {
              version: 1,
              name: input.name.trim(),
              symbol: input.symbol.trim().toUpperCase(),
              initialAdmin: input.initialAdmin,
              currency: input.currency,
            },
          ],
        );

  const initCalls: Hex[] = [
    encodeFunctionData({
      abi: b20TokenAbi,
      functionName: "updateSupplyCap",
      args: [supplyCap],
    }),
  ];

  for (const roleName of [...new Set(input.grantedRoles)]) {
    if (
      roleName === "admin" ||
      (roleName === "operator" && input.variant !== "asset") ||
      input.initialAdmin === zeroAddress
    ) {
      continue;
    }
    initCalls.push(
      encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "grantRole",
        args: [B20_ROLES[roleName], input.initialAdmin],
      }),
    );
  }

  for (const [scope, rawPolicyId] of Object.entries(input.policies) as [
    keyof typeof B20_POLICY_SCOPES,
    string,
  ][]) {
    const policyId = rawPolicyId.trim() ? BigInt(rawPolicyId) : 0n;
    if (policyId === 0n) continue;
    initCalls.push(
      encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "updatePolicy",
        args: [B20_POLICY_SCOPES[scope], policyId],
      }),
    );
  }

  if (input.contractUri.trim()) {
    initCalls.push(
      encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "updateContractURI",
        args: [input.contractUri.trim()],
      }),
    );
  }

  if (initialMint > 0n) {
    initCalls.push(
      encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "mint",
        args: [input.initialAdmin, initialMint],
      }),
    );
  }

  if (input.pausedFeatures.length) {
    initCalls.push(
      encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "pause",
        args: [[...new Set(input.pausedFeatures)]],
      }),
    );
  }

  const variant = input.variant === "asset" ? 0 : 1;

  const data = encodeFunctionData({
    abi: b20FactoryAbi,
    functionName: "createB20",
    args: [variant, input.salt, params, initCalls],
  });

  return { data, decimals, initialMint, supplyCap, variant };
}

export async function previewB20Creation(
  input: CreateB20Input,
  sender: Address,
) {
  const client = getBasePublicClient();
  const { data, supplyCap, initialMint, variant } = encodeB20Creation(input);
  const predictedAddress = await client.readContract({
    address: B20_FACTORY_ADDRESS,
    abi: b20FactoryAbi,
    functionName: "getB20Address",
    args: [variant, sender, input.salt],
  });

  await client.call({ account: sender, to: B20_FACTORY_ADDRESS, data });
  const [gas, gasPrice] = await Promise.all([
    client.estimateGas({ account: sender, to: B20_FACTORY_ADDRESS, data }),
    client.getGasPrice(),
  ]);

  return {
    predictedAddress,
    gas,
    l2FeeEth: formatEther(gas * gasPrice),
    supplyCap,
    initialMint,
  };
}

export async function executeB20Creation(
  input: CreateB20Input,
  sender: Address,
  provider: EIP1193Provider,
) {
  const client = getBasePublicClient();
  const { data, variant } = encodeB20Creation(input);
  const predictedAddress = await client.readContract({
    address: B20_FACTORY_ADDRESS,
    abi: b20FactoryAbi,
    functionName: "getB20Address",
    args: [variant, sender, input.salt],
  });

  await client.call({ account: sender, to: B20_FACTORY_ADDRESS, data });
  const walletClient = createWalletClient({
    account: sender,
    chain: base,
    transport: custom(provider),
  });
  const hash = await walletClient.sendTransaction({
    account: sender,
    chain: base,
    to: B20_FACTORY_ADDRESS,
    data,
  });
  const receipt = await client.waitForTransactionReceipt({ hash });

  if (receipt.status !== "success") {
    throw new Error("The B20 creation transaction failed.");
  }

  return { hash, receipt, tokenAddress: predictedAddress };
}

export function memoToBytes32(value: string) {
  const encoded = toBytes(value);
  if (encoded.length > 32) {
    throw new Error("Memo must be 32 bytes or shorter.");
  }
  return stringToHex(value, { size: 32 });
}

export function makeB20Salt(seed: string) {
  const entropy =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}:${Math.random()}`;
  return keccak256(toBytes(`${seed}:${entropy}`));
}

export function encodeTokenAction(action: B20TokenAction) {
  switch (action.kind) {
    case "mint":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "mint",
        args: [action.recipient, action.amount],
      });
    case "mint-with-memo":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "mintWithMemo",
        args: [action.recipient, action.amount, action.memo],
      });
    case "burn":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "burn",
        args: [action.amount],
      });
    case "burn-with-memo":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "burnWithMemo",
        args: [action.amount, action.memo],
      });
    case "burn-blocked":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "burnBlocked",
        args: [action.account, action.amount],
      });
    case "transfer":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "transfer",
        args: [action.recipient, action.amount],
      });
    case "transfer-with-memo":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "transferWithMemo",
        args: [action.recipient, action.amount, action.memo],
      });
    case "transfer-from":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "transferFrom",
        args: [action.owner, action.recipient, action.amount],
      });
    case "transfer-from-with-memo":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "transferFromWithMemo",
        args: [action.owner, action.recipient, action.amount, action.memo],
      });
    case "approve":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "approve",
        args: [action.spender, action.amount],
      });
    case "update-supply-cap":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "updateSupplyCap",
        args: [action.amount],
      });
    case "pause":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "pause",
        args: [action.features],
      });
    case "unpause":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "unpause",
        args: [action.features],
      });
    case "update-name":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "updateName",
        args: [action.name],
      });
    case "update-symbol":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "updateSymbol",
        args: [action.symbol],
      });
    case "update-contract-uri":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "updateContractURI",
        args: [action.uri],
      });
    case "grant-role":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "grantRole",
        args: [action.role, action.account],
      });
    case "revoke-role":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "revokeRole",
        args: [action.role, action.account],
      });
    case "renounce-role":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "renounceRole",
        args: [action.role, action.account],
      });
    case "set-role-admin":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "setRoleAdmin",
        args: [action.role, action.adminRole],
      });
    case "renounce-last-admin":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "renounceLastAdmin",
      });
    case "update-policy":
      return encodeFunctionData({
        abi: b20TokenAbi,
        functionName: "updatePolicy",
        args: [action.scope, action.policyId],
      });
    case "update-multiplier":
      return encodeFunctionData({
        abi: b20AssetAbi,
        functionName: "updateMultiplier",
        args: [action.multiplier],
      });
    case "batch-mint":
      return encodeFunctionData({
        abi: b20AssetAbi,
        functionName: "batchMint",
        args: [action.recipients, action.amounts],
      });
    case "announce":
      return encodeFunctionData({
        abi: b20AssetAbi,
        functionName: "announce",
        args: [action.internalCalls, action.id, action.description, action.uri],
      });
    case "update-extra-metadata":
      return encodeFunctionData({
        abi: b20AssetAbi,
        functionName: "updateExtraMetadata",
        args: [action.key, action.value],
      });
  }
}

export async function previewTokenAction(
  token: Address,
  sender: Address,
  action: B20TokenAction,
) {
  const client = getBasePublicClient();
  const data = encodeTokenAction(action);
  await client.call({ account: sender, to: token, data });
  const [gas, gasPrice] = await Promise.all([
    client.estimateGas({ account: sender, to: token, data }),
    client.getGasPrice(),
  ]);

  return { gas, l2FeeEth: formatEther(gas * gasPrice) };
}

export async function executeTokenAction(
  token: Address,
  sender: Address,
  provider: EIP1193Provider,
  action: B20TokenAction,
) {
  const client = getBasePublicClient();
  const data = encodeTokenAction(action);
  await client.call({ account: sender, to: token, data });

  const walletClient = createWalletClient({
    account: sender,
    chain: base,
    transport: custom(provider),
  });
  const hash = await walletClient.sendTransaction({
    account: sender,
    chain: base,
    to: token,
    data,
  });
  const receipt = await client.waitForTransactionReceipt({ hash });

  if (receipt.status !== "success") {
    throw new Error("The B20 transaction failed.");
  }

  return { hash, receipt };
}

export async function readTokenAllowance(
  token: Address,
  owner: Address,
  spender: Address,
) {
  return getBasePublicClient().readContract({
    address: token,
    abi: b20TokenAbi,
    functionName: "allowance",
    args: [owner, spender],
  });
}

export async function readExtraMetadata(token: Address, key: string) {
  return getBasePublicClient().readContract({
    address: token,
    abi: b20AssetAbi,
    functionName: "extraMetadata",
    args: [key],
  });
}

export async function readAnnouncementIdStatus(token: Address, id: string) {
  return getBasePublicClient().readContract({
    address: token,
    abi: b20AssetAbi,
    functionName: "isAnnouncementIdUsed",
    args: [id],
  });
}

export async function convertAssetBalance(
  token: Address,
  amount: bigint,
  direction: "raw-to-scaled" | "scaled-to-raw",
) {
  return getBasePublicClient().readContract({
    address: token,
    abi: b20AssetAbi,
    functionName:
      direction === "raw-to-scaled" ? "toScaledBalance" : "toRawBalance",
    args: [amount],
  });
}

export function detectPolicyType(policyId: bigint): B20PolicyType {
  return ((policyId >> 56n) & 0xffn) === 1n ? "allowlist" : "blocklist";
}

export async function inspectPolicy(
  policyId: bigint,
  account?: Address | null,
): Promise<PolicyInspection> {
  const client = getBasePublicClient();
  const [exists, admin, pendingAdmin, authorized] = await Promise.all([
    client.readContract({
      address: B20_POLICY_REGISTRY_ADDRESS,
      abi: policyRegistryAbi,
      functionName: "policyExists",
      args: [policyId],
    }),
    client.readContract({
      address: B20_POLICY_REGISTRY_ADDRESS,
      abi: policyRegistryAbi,
      functionName: "policyAdmin",
      args: [policyId],
    }),
    client.readContract({
      address: B20_POLICY_REGISTRY_ADDRESS,
      abi: policyRegistryAbi,
      functionName: "pendingPolicyAdmin",
      args: [policyId],
    }),
    account
      ? client.readContract({
          address: B20_POLICY_REGISTRY_ADDRESS,
          abi: policyRegistryAbi,
          functionName: "isAuthorized",
          args: [policyId, account],
        })
      : Promise.resolve(null),
  ]);

  return {
    policyId,
    exists,
    policyType: detectPolicyType(policyId),
    admin,
    pendingAdmin,
    authorized,
  };
}

function encodePolicyAction(action: PolicyRegistryAction) {
  switch (action.kind) {
    case "create-policy":
      return action.accounts.length
        ? encodeFunctionData({
            abi: policyRegistryAbi,
            functionName: "createPolicyWithAccounts",
            args: [
              action.admin,
              B20_POLICY_TYPES[action.policyType],
              action.accounts,
            ],
          })
        : encodeFunctionData({
            abi: policyRegistryAbi,
            functionName: "createPolicy",
            args: [action.admin, B20_POLICY_TYPES[action.policyType]],
          });
    case "update-policy-members":
      return action.policyType === "allowlist"
        ? encodeFunctionData({
            abi: policyRegistryAbi,
            functionName: "updateAllowlist",
            args: [action.policyId, action.enabled, action.accounts],
          })
        : encodeFunctionData({
            abi: policyRegistryAbi,
            functionName: "updateBlocklist",
            args: [action.policyId, action.enabled, action.accounts],
          });
    case "stage-policy-admin":
      return encodeFunctionData({
        abi: policyRegistryAbi,
        functionName: "stageUpdateAdmin",
        args: [action.policyId, action.admin],
      });
    case "finalize-policy-admin":
      return encodeFunctionData({
        abi: policyRegistryAbi,
        functionName: "finalizeUpdateAdmin",
        args: [action.policyId],
      });
    case "renounce-policy-admin":
      return encodeFunctionData({
        abi: policyRegistryAbi,
        functionName: "renounceAdmin",
        args: [action.policyId],
      });
  }
}

export async function previewPolicyAction(
  sender: Address,
  action: PolicyRegistryAction,
) {
  const client = getBasePublicClient();
  const data = encodePolicyAction(action);
  await client.call({
    account: sender,
    to: B20_POLICY_REGISTRY_ADDRESS,
    data,
  });
  const [gas, gasPrice] = await Promise.all([
    client.estimateGas({
      account: sender,
      to: B20_POLICY_REGISTRY_ADDRESS,
      data,
    }),
    client.getGasPrice(),
  ]);
  return { gas, l2FeeEth: formatEther(gas * gasPrice) };
}

export async function executePolicyAction(
  sender: Address,
  provider: EIP1193Provider,
  action: PolicyRegistryAction,
) {
  const client = getBasePublicClient();
  const data = encodePolicyAction(action);
  await client.call({
    account: sender,
    to: B20_POLICY_REGISTRY_ADDRESS,
    data,
  });

  const walletClient = createWalletClient({
    account: sender,
    chain: base,
    transport: custom(provider),
  });
  const hash = await walletClient.sendTransaction({
    account: sender,
    chain: base,
    to: B20_POLICY_REGISTRY_ADDRESS,
    data,
  });
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") {
    throw new Error("The Policy Registry transaction failed.");
  }

  const createdEvents = parseEventLogs({
    abi: policyRegistryAbi,
    eventName: "PolicyCreated",
    logs: receipt.logs,
    strict: false,
  });

  return {
    hash,
    receipt,
    policyId: createdEvents[0]?.args.policyId,
  };
}

export async function previewPermitRequest(
  token: Address,
  owner: Address,
  request: B20PermitRequest,
) {
  const client = getBasePublicClient();
  const [bytecode, nonce, name] = await Promise.all([
    client.getCode({ address: owner }),
    client.readContract({
      address: token,
      abi: b20TokenAbi,
      functionName: "nonces",
      args: [owner],
    }),
    client.readContract({
      address: token,
      abi: b20TokenAbi,
      functionName: "name",
    }),
  ]);

  if (bytecode && bytecode !== "0x") {
    throw new Error("B20 permit accepts EOA signatures only; this owner has contract code.");
  }
  if (request.deadline <= BigInt(Math.floor(Date.now() / 1000))) {
    throw new Error("Permit deadline must be in the future.");
  }

  return { name, nonce };
}

export async function executePermitRequest(
  token: Address,
  owner: Address,
  provider: EIP1193Provider,
  request: B20PermitRequest,
) {
  const client = getBasePublicClient();
  const { name, nonce } = await previewPermitRequest(token, owner, request);
  const walletClient = createWalletClient({
    account: owner,
    chain: base,
    transport: custom(provider),
  });
  const signature = await walletClient.signTypedData({
    account: owner,
    domain: {
      name,
      version: "1",
      chainId: base.id,
      verifyingContract: token,
    },
    types: {
      Permit: [
        { name: "owner", type: "address" },
        { name: "spender", type: "address" },
        { name: "value", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    },
    primaryType: "Permit",
    message: {
      owner,
      spender: request.spender,
      value: request.value,
      nonce,
      deadline: request.deadline,
    },
  });
  const parsed = parseSignature(signature);
  const v = Number(parsed.v ?? BigInt((parsed.yParity ?? 0) + 27));
  const data = encodeFunctionData({
    abi: b20TokenAbi,
    functionName: "permit",
    args: [
      owner,
      request.spender,
      request.value,
      request.deadline,
      v,
      parsed.r,
      parsed.s,
    ],
  });

  await client.call({ account: owner, to: token, data });
  const hash = await walletClient.sendTransaction({
    account: owner,
    chain: base,
    to: token,
    data,
  });
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") {
    throw new Error("The B20 permit transaction failed.");
  }
  return { hash, receipt };
}
