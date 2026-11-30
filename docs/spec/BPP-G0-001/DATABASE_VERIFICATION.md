# Database verification protocol

> BPP-G0-001 | v1.0.0-rc.2 | Proposed admission supplement; unsigned. No runtime evidence.

Prerequisites: authorized disposable cluster, confirmed PostgreSQL/PostGIS versions, no production credentials, migration owner and restricted runtime role. Record image digest, version, database identifier and migration checksums. Review preserved SQL before execution; it creates roles and schemas. Example only, after verifying connection is disposable:
```sh
psql -X -v ON_ERROR_STOP=1 -f assets/001_phase1_proposed.sql
psql -X -v ON_ERROR_STOP=1 -f assets/002_tenant_probe.sql
```
Use an approved connection configuration outside source control. Capture exit status and redacted output. Inventory 39 tables, constraints, indexes, RLS and grants. Verify non-owner/NOBYPASSRLS roles; test missing context, tenant A/B select/insert/update/delete, mismatched FKs, transaction pool reset, revoked memberships, worker context, broker denial and backup restore. Test upgrades separately against synthetic prior schema; do not rerun initial migration on a shared DB. Treat caller-controlled GUC as a fence, not authentication. Record each test independently; the provided probe is insufficient for final G1. No SQL executed here.
