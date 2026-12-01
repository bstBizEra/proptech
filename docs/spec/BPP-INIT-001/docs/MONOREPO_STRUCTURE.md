# Monorepo Structure

> INIT-02 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Workspace boundaries

## Implementation procedure
`apps/web` owns presentation and BFF; `apps/api` owns HTTP composition; `apps/worker` owns asynchronous dispatch. `packages/domain` owns M01–M17 business rules, `persistence` repositories and transactions, `contracts` source schemas, `adapters` provider ports. `db/proposed` is not an auto-migration directory. `tests` is organized by test size. Keep domain independent of Next.js and provider SDKs; compose dependencies at application roots. M05 read projection and M16 orchestration do not obtain independent table writes.
Use dependency checks to forbid imports from UI to persistence and direct cross-module writes. Share contracts through explicit versioned exports.

## Acceptance and evidence
Architecture reviewer approves boundaries and verifies import restrictions on actual code.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
