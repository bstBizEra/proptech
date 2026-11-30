# 02 — Domain model

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

| Domain | Aggregate root | State and invariant |
|---|---|---|
| IAM | Tenant, membership | invited → active → revoked; positions do not grant rights |
| Registry | Canonical identity | candidate → confirmed → retired; review before link; lineage not ownership |
| Property | Record | draft → active → archived; active requires location and area or exception |
| GIS | Geometry version | one current version; prior geometry retained |
| Documents | Document/version | quarantine → clean/infected/failed; clean only for controlled retrieval |
| Tax | Obligation | revisioned assessed amounts; accepted ledger entries only |
| Publication | Share | draft → published → revoked; immutable snapshots |
| Governance | Policy/contribution | draft → approved → withdrawn; purpose-bound |
| Integration | Outbox event | pending → delivered/dead-letter; retry idempotently |

## Commands and consistency
Property creation transaction owns record and event; buildings, interests and geometry are child resources. Geometry replacement locks parent, deactivates previous current version and inserts new version in one transaction. Document registration creates upload slot and quarantine version; scanning is asynchronous. Tax assessment revisions lock obligation series; reconcile existing ledger and document carry-forward before superseding; no double counting. Share publication locks draft, verifies current policy and reviewer, freezes allowlisted projection then publishes; revocation disables all online access paths. Canonical resolution never modifies tenant facts; unlink records reviewed reason. Deletion is a controlled retention operation rather than generic CRUD.

## Future bounded contexts
| Phase | Aggregates and links | Guardrail |
|---|---|---|
| 2 | valuation.cases → tenant property; versions, adjustments, comparables, approvals | Approved version immutable; value type/date/currency/method/evidence |
| 3 | finance.pledges → property and valuation version; exposures; development.projects → inventory | Institution scope; external loan ref not global; collateral and ownership distinct |
| 4 | market.sources → observations → licensed listing/transaction evidence → index series | Asking vs transaction prices separate; deduplication and rights |
| 5 | intelligence.datasets → contributions → features → model versions → predictions | Training independent of analytics; lineage and model review |

## Common types and identifiers
UUID opaque IDs; composite tenant-qualified references; UTC timestamps and local display Asia/Vientiane; ISO currency codes validated against approved reference list; numeric monetary values, never float; area m², length m; unknown distinct from zero; geometry SRID 4326. IDs in evidence references must not grant access. Tenant IDs are internal context, not proof of membership. Domain events version independently of API versions.
