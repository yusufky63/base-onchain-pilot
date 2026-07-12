## Summary

Describe the user-visible or protocol-facing change.

## Verification

- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm run test:coverage`
- [ ] `npm run build`
- [ ] `npm run test:e2e`

## Onchain safety

- [ ] No private key, provider credential, or wallet data is committed.
- [ ] New write paths simulate before requesting a wallet signature.
- [ ] Role, policy, chain, and irreversible-action checks are covered.
- [ ] Mainnet behavior and rollback limitations are documented.
