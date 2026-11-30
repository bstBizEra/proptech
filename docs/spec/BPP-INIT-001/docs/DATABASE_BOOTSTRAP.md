# Database Bootstrap

> INIT-07 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Migration and fixture procedure

## Implementation procedure
Preserved 001 baseline creates 39 tables and NOLOGIN roles; 002 is a rollback smoke probe, not a migration; 003 is partial additive metadata. Use a new uniquely named disposable cluster with no external data. Verify target database, server version, extensions, empty schemas and role inventory; review migration hashes and permissions. Apply 001 as authorized migrator with psql `-X -v ON_ERROR_STOP=1 -f ...`; run 002 independently; apply 003 only after its own approval and repeat probes. Never use application runtime credentials for migrations.
`db/fixtures/two-tenants.json` is descriptive, not a seed loader. Build reviewed fixture loader using tenant-qualified relations and explicit transactions; use two tenants, dual-member and revoked identity. Test decimal ledger and geometry. No automatic production seed or rollback deletion.
Verify FORCE RLS, runtime NOLOGIN/NOBYPASSRLS, pool cleanup and cross-tenant reads/writes. Session variable is defense in depth, not authentication.

## Acceptance and evidence
Actual PostgreSQL/PostGIS execution, migration ledger, negative probes and independent review required.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
