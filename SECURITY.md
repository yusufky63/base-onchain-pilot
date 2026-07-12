# Security Policy

Onchain Pilot is non-custodial software that prepares and submits transactions
through a user-controlled wallet. Security reports are treated as sensitive
when they could affect transaction intent, authorization, privacy, or displayed
onchain state.

## Supported versions

Security fixes are applied to the latest commit on `main`. Pre-release branches
and forks are not supported unless a maintainer states otherwise.

## Reporting a vulnerability

Use the repository's **Security > Report a vulnerability** flow to open a
private GitHub Security Advisory. Do not disclose an exploitable issue in a
public issue, discussion, or pull request.

Include:

- Affected commit or deployment.
- Reproduction steps and prerequisites.
- Expected and observed transaction calldata or state.
- Impact assessment and any known mitigations.
- Sanitized logs. Never include private keys, seed phrases, session material,
  or RPC credentials.

Maintainers should acknowledge a complete report within five business days and
coordinate disclosure after a fix is available.

## Security boundary

- The app never requests or stores private keys.
- Wallets remain the final approval boundary for every write.
- Every supported write is simulated before a signature request.
- Public RPCs, Base Blockscout, GeckoTerminal, and wallet providers are external
  trust and availability dependencies.
- Market and holder data is informational and must not be treated as an oracle.
- Mainnet transactions are irreversible. A successful simulation does not
  guarantee inclusion or protect against state changes before execution.

Operational deployments should use a dedicated Base RPC, platform-level rate
limits, HTTPS, monitored server logs, and protected production environment
variables.
