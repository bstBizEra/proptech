# Engineering standards

> BPP-ENG-001 | v0.5.0-draft | 2026-12-01 | Proposed operating baseline; no execution or approval implied.

## Architecture and contracts
Modular monolith, domain-owned writes and versioned contracts; PostgreSQL/PostGIS proposed. Confirm existing stack at G0 before choosing packages, lint or test commands. Shared interfaces require owner approval; no direct foreign-domain mutation. Use explicit typed DTOs; reject unknown writable fields, validate enums, decimal strings and timestamps. Use optimistic versions, idempotency and atomic outbox where specified. No floating-point money or implicit currency conversion.

## Database
Use tenant-qualified references and transaction-local trusted context; force RLS for tenant records, test using non-owner role and pooled sessions. Migration author obtains a unique ordered migration slot from DBA; never edit applied migrations. Test empty install and upgrade from pinned baseline on disposable PostGIS, rollback/forward recovery and data reconciliation. Explain lock duration and index build strategy. Do not assume the existing draft SQL runs.

## UI / GIS / documents
Map screen IDs, server capabilities and field allowlists. Check keyboard access, Lao text, 360px layout, loading/error/conflict and tenant switching. WGS84, validate polygon geometry and distinguish surveyed vs calculated area. No originals in public PDF; inspect extracted text, metadata, embedded files and images. Private objects use short-lived authorized access; scan fails closed.

## Code review and dependencies
Use repository formatter/linter/type checker discovered at G0. Pin lockfiles, record new dependency license, provenance, security and operational cost. Separate behavior changes from formatting; no unrelated cleanup. Log correlation IDs and outcome, never tokens or private fields. Set performance targets after measuring baseline; don't invent benchmarks.
