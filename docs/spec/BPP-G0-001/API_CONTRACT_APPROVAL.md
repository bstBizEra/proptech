# API contract admission protocol

> BPP-G0-001 | v1.0.0-rc.2 | Proposed admission supplement; unsigned. No runtime evidence.

Review each of the 78 original operations in assets/api-review.csv. Preserve ID, method and path; resolve base prefix separately. Record exact request/response JSON Schema, success/error statuses, permission action and resource scope, auth mode, tenant derivation, workflow state, idempotency, concurrency and audit event. Link schema migration and UX IDs. Public routes and bootstrap use separately approved broker policies; no implicit permission expansion. Generate contract tests including unauthorized, cross-tenant, stale version and duplicate requests. Approve API diff with architect, security and UX reviewers before generating clients. Generic rc.1 OpenAPI remains inventory-only. Any missing field blocks that operation, not necessarily unrelated discovery.
