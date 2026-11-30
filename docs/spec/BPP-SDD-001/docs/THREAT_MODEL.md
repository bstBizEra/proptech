# 15 — Threat model and release gates

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Assets and actors
Assets: owner identities, deeds, precise parcels, tenant membership, tax records, tokens, exports, audit and analytics. Actors: anonymous visitor, malicious tenant user, compromised staff, compromised worker, privileged operator and external attacker. Trust boundaries: browser/API, auth broker, tenant DB, registry, object store, publication broker and analytics gateway.

| Threat | Risk | Mitigation | Verification |
|---|---|---|---|
| IDOR / cross-tenant join | Critical | Membership + scoped action + RLS + composite FK | T01/T02/S22 |
| Privilege escalation / stale roles | Critical | Grant ceiling, deny, revocation, MFA, dual control | T03/S19 |
| Arbitrary SQL / GUC spoof | Critical | Parameterized SQL, no direct DB users, least privilege | Injection tests, role inspection |
| Global matching inference | High | Restricted broker, generic results, timing/rate review | T06 |
| Malware or OCR injection | High | Quarantine, scan, untrusted extracted text | T07 |
| PDF/QR leakage | High | Safe projection, irreversible sanitization, revocable broker | T08/T10/S20 |
| Token guessing/replay | High | Random 256-bit token, hash, expiry, rate limits | Enumeration test |
| Ledger fraud / duplicate writes | High | Idempotency, currency checks, approval, immutable accepted entries | T11/T12/S23 |
| GIS private inference | High | Scope first, precision limits, no foreign counts | T13 |
| Analytics purpose creep | Critical | Default deny, separate training rights, lineage, withdrawal | T14–T16/S21 |
| Audit tampering | High | Append-only grants/trigger, external protected logs | S24 |
| Backup leakage/ransomware | High | Encrypted isolated backups, restore drill, restricted access | T17 |
| Insider misuse | High | Separate support identities, time-bound access, audit/alerts | Break-glass exercise |
| Supply chain compromise | High | Lockfiles, dependency scans, provenance, CI secrets isolation | CI evidence |
| DoS / runaway jobs | Medium | Rate/size/radius limits, quotas, backoff, queue monitoring | Load tests |

## Release gates
G0: repository/versions/license review. G1: role model and negative isolation tests. G2: canonical matching and GIS review. G3: clean-only document access. G4: tax reconciliation. G5: PDF leakage and revocation tests. G6: contribution default-deny and withdrawal. G7: all P0 acceptance, independent security review, restore drill, UAT, legal/product signoff for enabled capabilities. No critical/high unresolved issue may enter pilot; unvalidated capabilities feature-flagged off. Threat assessment is proposed, not penetration-test evidence.

## Explicit limitations
SQL is design draft, not executed; tenant fences are not full authorization. Application and privileged brokers, role provisioning, policy state checks, immutable ledger/document enforcement, migration harness, backup/restore and production controls remain implementation requirements. Regulatory and external source rights unresolved. No actual customer data or application repository modified.
