# Contributing

Contributions should keep the application non-custodial, Base-mainnet specific,
and explicit about the authority required for every B20 operation.

## Development setup

Use Node.js `22.13.0` (see `.nvmrc`) or a compatible version from
`package.json`.

```bash
npm ci
copy .env.example .env.local
npm run dev
```

On macOS or Linux, use `cp .env.example .env.local`.

## Required checks

Run the full local gate before opening a pull request:

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npm run test:e2e
npm run audit:prod
```

## Engineering rules

- Follow the existing Next.js App Router and TypeScript patterns.
- Validate addresses, ranges, and external payloads at API boundaries.
- Keep provider credentials out of client bundles unless the provider key is
  explicitly browser-safe and origin-restricted.
- Preserve review-before-approval and receipt-confirmation behavior.
- Check activation, factory origin, roles, policy existence, and token variant
  before preparing protocol writes.
- Add focused unit tests for encoding and validation changes, plus Playwright
  coverage for user-visible workflows.
- Do not add real mainnet writes to automated CI.

## Protocol changes

Link primary specifications in the pull request. B20 behavior must match the
[Base B20 specification](https://docs.base.org/base-chain/specs/upgrades/beryl/b20)
and canonical interfaces in `base-std`. Any mismatch between documentation and
observed chain behavior should be called out rather than silently normalized.

## Commits and pull requests

Keep changes focused. Explain user impact, protocol assumptions, external data
dependencies, and how the change was verified. Include screenshots for visual
changes and sanitized transaction examples for write-path changes.
