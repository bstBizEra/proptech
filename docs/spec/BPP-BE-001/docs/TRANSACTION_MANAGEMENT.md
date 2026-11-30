# BE-06 — Transaction management

> BPP-BE-001 | v1.0.0-rc.5 | Candidate, not approved or runtime verified.

## Unit of work
1. Authenticate and resolve context through approved identity broker; validate input outside transaction.
2. Acquire restricted connection, BEGIN; parameterized `SELECT set_config('bpp.tenant_id', $1, true)` with verified tenant; never session-global SET. Re-read membership/grants and lock relevant rows before write.
3. Reserve idempotency key under tenant/actor/operation scope, compare canonical payload hash; reject mismatch. Exact persistence scope and token-return replay are unresolved.
4. Apply business command with version check and deterministic lock order (tenant, aggregate, child); write audit and catalogued outbox in same transaction.
5. Commit then respond; rollback on exception; release/reset connection; discard on uncertain cleanup. External calls not inside transaction; durable job state required before acknowledging asynchronous work.
Read committed with row locks is candidate default; use serializable/retry for invariants spanning rows after testing. Lock last-owner membership and tax obligation during changes. Never blindly retry non-idempotent effects or treat client cancellation as rollback. Tests: rollback audit/outbox, duplicate key races, pool reuse, stale version, deadlock handling and ambiguous commit reconciliation.
