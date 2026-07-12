# Onchain Pilot

Onchain Pilot is a non-custodial Base Mainnet operations console. It combines
wallet assets, payments, Basenames, B20 issuance, token administration,
compliance policy controls, and market context behind one review-before-wallet
approval workflow.

The product is built for issuers and operators who need to understand the
authority, state transition, and expected calldata before touching a live token.
It never requests or stores a private key.

> **Status:** production-candidate web application targeting Base Mainnet
> (`8453`). Automated checks cover build, protocol encoding, API validation,
> accessibility, and responsive browser behavior. Real wallet writes remain a
> manual release gate because CI must not hold signing authority.

## Product surfaces

| Surface | Capabilities |
| --- | --- |
| Base wallet | One tabbed workspace for core assets and B20 holdings, Base Account and injected EIP-1193 connections, silent session restoration, chain checks, ETH/USDC balances, sends, receive links, EIP-681 QR requests |
| Identity | Forward-verified Basename display and Basename-to-address resolution |
| B20 discovery | Factory activation status, canonical issuance feed, verified market search, wallet token scan, saved tokens, shareable `?token=0x...` workspaces |
| B20 creation | Asset or Stablecoin creation with deterministic salt, predicted address, atomic roles, policies, supply cap, initial mint, metadata, and pause state |
| Token operations | Mint, burn, freeze-and-seize, transfer, allowance, delegated transfer, bytes32 memos, supply cap, granular pause/unpause |
| Access control | Fixed B20 roles, grants, revocations, renunciation, role-admin changes, irreversible last-admin renunciation |
| Policies | Blocklist/allowlist creation, seeded members, authorization checks, batched membership updates, two-step admin transfer, renunciation, four token policy scopes |
| Asset extensions | WAD multiplier, raw/scaled conversion, announcement brackets, batch mint, arbitrary extra metadata |
| Metadata and permit | Mutable name/symbol, ERC-7572 contract URI, EOA-only EIP-2612 permit |
| Analytics | Price, 24-hour change, liquidity, volume, FDV/market cap, holders, transfers, pool context, OHLCV chart |

Every supported write follows the same boundary:

1. Read current Base state and caller authority.
2. Encode the exact contract or precompile call.
3. Simulate against Base Mainnet.
4. Show a transaction review with impact and risk.
5. Ask the connected wallet for approval.
6. Wait for a successful receipt before recording the operation.

## Architecture

```mermaid
flowchart LR
  U["Operator browser"] --> UI["Next.js client workspace"]
  UI --> W["Base Account or EIP-1193 wallet"]
  UI --> API["Read-only Next.js route handlers"]
  UI --> RPC["Viem Base RPC fallback transport"]
  W --> B["Base Mainnet"]
  RPC --> B
  API --> RPC
  API --> GT["GeckoTerminal market API"]
  API --> BS["Base Blockscout indexer"]
```

Wallet writes go from the browser to the user-selected wallet. Server routes
adapt cached RPC and indexer data; they never sign or broadcast a transaction.
There is no application database and no custodial backend.

## Stack

- Next.js `16.2` App Router and React `19`
- TypeScript with strict mode
- Viem for Base reads, simulations, calldata, and receipts
- Base Account SDK plus injected EIP-1193 wallet support
- GeckoTerminal and Base Blockscout for informational indexed data
- Vitest with V8 coverage
- Playwright and Axe for desktop/mobile browser and accessibility checks
- GitHub Actions and Dependabot for repository automation

## Local development

Requirements:

- Node.js `^20.19.0`, `^22.13.0`, or `>=24` (`22.13.0` recommended)
- npm `10+`

```bash
npm ci
copy .env.example .env.local
npm run dev
```

On macOS or Linux, replace `copy` with `cp`. Open
`http://localhost:3000`; choose another port with
`npm run dev -- --port 3001`.

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Production | Canonical HTTPS origin for metadata, robots, and sitemap output |
| `NEXT_PUBLIC_BASE_RPC_URL` | Production | Primary browser-safe Base Mainnet RPC endpoint |
| `NEXT_PUBLIC_BASE_RPC_URLS` | No | Comma-separated fallback endpoints placed before the built-in public pool |

Without overrides, reads fall back across dRPC, Base's public RPC, and
PublicNode. Public endpoints are rate limited and should not be the primary
production transport. Basename resolution can be computationally demanding;
Base recommends a dedicated provider for dependable ENSIP-19 resolution.

Only expose an RPC credential through a `NEXT_PUBLIC_` variable when the key is
designed for browser use and restricted to the deployed origins.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create the optimized production bundle |
| `npm run start` | Serve the production bundle |
| `npm run lint` | Run Next.js and TypeScript ESLint rules |
| `npm run typecheck` | Run TypeScript without emitting files |
| `npm test` | Run deterministic unit and API tests |
| `npm run test:coverage` | Enforce coverage thresholds on core boundaries |
| `npm run test:e2e` | Run desktop/mobile Playwright and Axe checks |
| `npm run check` | Run lint, type-check, unit tests, and production build |
| `npm run audit:prod` | Audit production dependencies |

Playwright starts its own app instance on `127.0.0.1:3100`. In CI it tests the
already-built production server; locally it uses the development server.

## Data and cache behavior

- B20 overview: canonical factory events, 15-second server cache with stale
  fallback, 15-second CDN freshness.
- Search and analytics: 30-second CDN freshness with stale revalidation.
- Basenames: five-minute CDN freshness.
- Wallet portfolio: private and `no-store`.
- Wallet B20 discovery: merges Base Blockscout balances with a recent canonical
  factory scan, then deduplicates by token address.

Market prices, holder counts, transfer counts, and pool data are informational.
They are not used to authorize writes and must not be treated as settlement or
oracle data.

## Canonical Base addresses

| Surface | Address |
| --- | --- |
| Official USDC | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` |
| WETH9 | `0x4200000000000000000000000000000000000006` |
| GasPriceOracle | `0x420000000000000000000000000000000000000F` |
| B20 Factory | `0xB20f000000000000000000000000000000000000` |
| Activation Registry | `0x8453000000000000000000000000000000000001` |
| Policy Registry | `0x8453000000000000000000000000000000000002` |

The B20 precompile addresses are identical on Base networks where the feature is
active, but this application intentionally pins all user operations to Base
Mainnet.

## Safety model

- B20 factory origin and initialization are verified before token operations.
- Activation state is read before creation.
- Policy existence is checked before binding a policy ID.
- Roles and paused surfaces are read from current token state.
- Irreversible or high-impact operations use explicit review language.
- EIP-2612 permit rejects smart-account owners because B20 accepts ECDSA EOAs,
  not ERC-1271 signatures.
- RPC and indexer failures degrade reads; they never trigger autonomous writes.

The application does not provide custody, autonomous execution, legal review,
reserve attestation, compliance advice, or price-oracle guarantees. Issuers are
responsible for their policy design, role custody, metadata availability, and
applicable obligations.

See [SECURITY.md](SECURITY.md) for vulnerability reporting and deployment
controls.

## Production release checklist

1. Use Node.js `22.13.0` and run `npm ci` from the committed lockfile.
2. Set a canonical HTTPS `NEXT_PUBLIC_SITE_URL`.
3. Configure an origin-restricted dedicated Base RPC and provider monitoring.
4. Add platform-level rate limits for public `/api/*` routes.
5. Run `npm run audit:prod`, `npm run check`, and `npm run test:e2e`.
6. Manually verify Base Account and injected-wallet connect/restore/disconnect.
7. Execute small-value canary transfers and each changed B20 write path from a
   dedicated test issuer wallet; verify calldata and receipts in BaseScan.
8. Confirm security headers at the deployed edge and monitor structured server
   errors.
9. Select and add the intended repository license before accepting external
   contributions.

A strict Content Security Policy is intentionally not shipped yet: wallet popup,
RPC, indexer, and analytics origins must first be finalized for the production
domain. Deploy an incorrect CSP and wallet or data-provider flows will fail.
Roll it out in report-only mode after those origins are known.

## Repository layout

```text
src/app/               App Router pages, metadata, and read-only API handlers
src/components/        Product views, operation panels, and wallet UI
src/lib/b20/           Canonical B20 ABI, clients, encoding, and analytics
src/lib/base/          Base identity, assets, and portfolio reads
tests/unit/            Deterministic utility, API, and protocol tests
tests/e2e/             Responsive, security-header, and Axe browser tests
.github/               CI, Dependabot, and contribution templates
```

## Primary specifications

- [Base B20 native token standard](https://docs.base.org/base-chain/specs/upgrades/beryl/b20)
- [Launch a B20 token](https://docs.base.org/get-started/launch-b20-token)
- [Base Account provider](https://docs.base.org/base-account/reference/core/getProvider)
- [Basenames with Viem](https://docs.base.org/onchainkit/latest/components/identity/socials)
- [Base RPC reference](https://docs.base.org/base-chain/api-reference/rpc-overview)

## Contributing and license

Read [CONTRIBUTING.md](CONTRIBUTING.md) before changing an onchain write path.

No license has been selected yet. Public source visibility does not grant reuse
rights by default. Choose and add the intended license before accepting
external contributions.
