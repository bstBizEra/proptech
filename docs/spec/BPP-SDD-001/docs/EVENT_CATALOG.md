# 12 — Event catalog

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Envelope
```json
{"event_id":"<uuid>","event_type":"property.created","schema_version":1,"tenant_id":"<uuid>","resource_id":"<uuid>","actor_id":"<uuid>","occurred_at":"2026-11-30T00:00:00Z","correlation_id":"<uuid>"}
```
| Event | Producer | Consumer / effect |
|---|---|---|
| property.created / updated / archived | Property | Index invalidation, audit projection, eligible analytics review |
| geometry.updated | GIS | Spatial index refresh, eligibility review |
| document.verified | Documents | Metadata workflow; no raw content |
| tax.entry.recorded / accepted | Tax | Balance refresh, reminder reevaluation |
| share.published / revoked | Publication | Public cache invalidation, export access recheck |
| membership.revoked | IAM | Session/cache/job invalidation |
| contribution.authorized / rejected / withdrawn | Governance | Projection, stop-use, impact review |
| policy.approved / withdrawn | Governance | Re-evaluate contributions and queued jobs |

Atomic outbox insert with state write; worker selects pending rows with lock/skip locked, publishes, updates delivery status; crash between publish and status yields duplicate, so consumer receipts unique by tenant+consumer+event. Consumer effect and receipt in same transaction where possible; external side effects use idempotent provider key. Exponential backoff with jitter, dead-letter after configured limit, audited replay. No raw PII, secrets, document bytes or exact location in envelope. Resource references are not access tokens. Recheck source version and policy at consumption; stale events cannot overwrite newer projections. Version breaking schema changes with compatibility period; future valuation.approved, collateral.updated, market.observed, model.approved reserved, not emitted in Phase 1.

Acceptance: simulate crash before/after publish, duplicate delivery, out-of-order versions, revoked membership, withdrawn policy, worker crash and dead-letter replay. No duplicate effects, no stale authorization. Queue and retention limits unresolved G0.
