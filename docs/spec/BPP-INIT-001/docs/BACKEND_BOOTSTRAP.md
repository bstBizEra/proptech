# Backend Bootstrap

> INIT-09 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
API composition and domain skeleton

## Implementation procedure
`apps/api/src/main.ts` exports a disabled admission policy; it does not listen on a port. Select HTTP framework and driver at G0. Compose identity verification, tenant context, validation, RBAC/ABAC, resource scope, entitlement and state guards before handler dispatch. Build typed command/query interfaces from 78 existing operations and 17 module owners.
Use parameterized tenant-qualified queries and transaction-scoped RLS; commit domain write/audit/outbox atomically. No generic arbitrary SQL route or privileged credential. Start with synthetic contract tests, then wire only admitted routes.

## Acceptance and evidence
Verify build, unauthorized requests, tenant isolation and exact route inventory before enabling any handler.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
