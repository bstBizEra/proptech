# BE-14 — Event outbox implementation

> BPP-BE-001 | v1.0.0-rc.5 | Candidate, not approved or runtime verified.

| Event | Producer | Candidate consumers |
| --- | --- | --- |
| property.created | M04 | M05, M11, M14 |
| property.updated | M04 | M05, M11, M14 |
| property.archived | M04 | M05, M11, M14 |
| geometry.updated | M08 | M05, M14 |
| document.verified | M06 | M05, M14 |
| tax.entry.recorded | M10 | M05 |
| tax.entry.accepted | M10 | M05 |
| share.published | M11 | M12 |
| share.revoked | M11 | M12 |
| membership.revoked | M02 | M03, M05 |
| contribution.authorized | M14 | M14 |
| contribution.rejected | M14 | M14 |
| contribution.withdrawn | M14 | M14 |
| policy.approved | M14 | M14, M11 |
| policy.withdrawn | M14 | M14, M11 |

Producer writes exact rc.3 event schema with resource reference, tenant, correlation and version (optional in source; adoption pending) in same transaction as state and audit. Worker claims outbox rows with bounded leases; at-least-once, never promise exactly once. Consumer receipt unique per tenant/consumer/event; receipt and local effect committed together. External effects need separate durable idempotency. Re-fetch authorized current state, discard stale version and fail closed on withdrawal. No secrets or raw PII. Dead-letter/lease schema and retention are unresolved; no new event types introduced. Test rollback, duplicate and out-of-order delivery, crash/replay, policy withdrawal and schema compatibility.
