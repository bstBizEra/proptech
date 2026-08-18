# docs/

PRD, RTM, architecture, ADRs, contracts, plans, and runbooks live here
(AGENTS.md §18).

| Document | Status | Notes |
| --- | --- | --- |
| [asset-evaluation-flow.md](asset-evaluation-flow.md) | received 2026-08-19 | Customer flow, evaluation workflow, table map, calculation model, MVP R1–R3 scope |
| [land-title-database-design.md](land-title-database-design.md) | **complete** 2026-08-19 | Canonical domain model, DDL for geo/cadastre/land_registry/party/rights/document/asset/valuation, INV-LTD-01..10, P0/P1 pilot scope, §41 final relationship model + recommended design-freeze chain |
| [technology-freeze.md](technology-freeze.md) | received 2026-08-19 — `PROPOSED_FOR_APPROVAL`, verdict `APPROVE_WITH_CONDITIONS` (3 conditions) | `PROPTECH-TF-001`: Next.js + FastAPI + PostgreSQL 17/PostGIS 3.6 modular monolith; bOPEN as OIDC/entitlement platform dependency only (operator ruling: build PropTech directly, never from bOPEN); 14 modules, 11 DB schemas, CI gates, deferred/prohibited lists |
