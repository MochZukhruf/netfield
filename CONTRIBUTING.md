# Contributing to AEGIS

AEGIS follows the specification and execution contract in [docs/spec/AEGIS-SPEC-v0.1.md](docs/spec/AEGIS-SPEC-v0.1.md).

## Development Rules

1. **Traceability**: Reference requirement IDs (`FR-XX`, `UI-XX`, `SEC-XX`, `NFR-XX`, `AEG-XXX`) in commits and PR descriptions.
2. **Vertical slices**: Prefer small, tested vertical slices over unverified scaffolding.
3. **No secrets**: Never commit `.env`, keys, certificates, or real host telemetry/PII. Use synthetic fixtures in `fixtures/synthetic/` labeled `"demo_only": true`.
4. **Honest verification**: Never claim tests passed unless actually executed, and never claim physical gyro/iPad verification from simulated browser events.
5. **Security baseline**: Do not weaken RBAC, TLS/mTLS requirements, input validation, or audit logging without an ADR.

## Pull Request Checklist

- [ ] Requirement IDs listed
- [ ] Changed files scoped to the issue
- [ ] Exact test commands and actual outputs recorded
- [ ] Known limitations and follow-up issues noted
- [ ] Traceability updated in `docs/architecture/traceability.md`
