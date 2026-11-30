# Test-driven development strategy

> BPP-ENG-001 | v0.5.0-draft | 2026-12-01 | Proposed operating baseline; no execution or approval implied.

## RED–GREEN–REFACTOR
Discover test framework and repository commands at G0. Write a focused test linked to rule ID; run it on pre-change SHA and show intended failure (not missing environment). Implement minimum logic; run same test and demonstrate pass. Refactor only with green tests, run affected integration and full repository suite before review. Bug fixes require reproducible failing case. Documentation-only changes require structural checks, not fabricated RED evidence.

## Test inventory
| Layer | Mandatory coverage |
|---|---|
| Unit | State transitions, validation, decimal math, policy decisions |
| DB integration | Real PostGIS, FK tenant boundaries, RLS non-owner, pooled context, concurrency, migrations |
| API contract | Request/response/error shapes, 401/403/404, 409/428/422, retries, scope before pagination |
| Browser E2E | Workspace switch, property create, evidence, tax, share/revoke, QR and PDF |
| Security | Cross-tenant ID substitution, revoked grants, expired links, job replay, export leakage, restricted support |
| Operational | Backup restore, failed worker retry, outbox replay, alerts, rollback and recovery |

Use at least two synthetic tenants with overlapping property attributes and independently scoped users. Include positive and negative tests per action, direct SQL probes with runtime role, stale versions and parallel requests. Avoid mock-only validation of RLS or storage. PDF tests inspect text/images/metadata and unauthorized download. Intelligence tests deny absent policy and re-evaluate withdrawal. Map all baseline T/S/UX-Q and module A/NEG/RACE IDs; no tests executed in this package. Record browser viewport, locale and accessibility results; manual Lao language review required. Coverage threshold to be agreed after G0, not invented.
