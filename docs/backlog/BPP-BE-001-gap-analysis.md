# Gap analysis: BPP-BE-001 v1.0.0-rc.5.1 against the current repository

**Compared:** [BPP-BE-001 v1.0.0-rc.5.1](../spec/BPP-BE-001/README.md) (BizProp+ backend implementation architecture, 1 December 2026, "Candidate, not approved or runtime verified") against the repository at `main` `5199fb4`: `apps/api/` (FastAPI service), `database/migrations/` (Alembic), `contracts/openapi/openapi.json`, `docs/api/error-codes.md`, `docs/security/permission-matrix.yaml`, `apps/worker/`, ADR-0001 and ADR-0002.

**Purpose:** show, for each of the package's 18 backend specifications, what the repository already builds, what it lacks, and what contradicts its decisions; and list the choices that belong to the operator.

**Status of this document:** advisory. It proposes; it authorizes nothing. The package is a proposal (AGENTS.md §3, level 11). It reuses the decisions of the [SDD](BPP-SDD-001-gap-analysis.md) (D-1 to D-13) and [ENG](BPP-ENG-001-gap-analysis.md) (E-1 to E-10) gap analyses instead of opening them again.

**How it was made:** the package's own `REPOSITORY_RECONCILIATION.md` (added in rc.5.1 from the same commit) was re-checked against the repository: dependency pins in `apps/api/pyproject.toml`; method+path and operationId sets of both OpenAPI files; the environment names read in `apps/api/src`; the absence of ORM models, RLS policies and worker code; the `If-Match` handling in `asset/`. Nothing was run. Rows without a repository path are UNVERIFIED.

Provenance: source — the BE package (hash-checked, see its README) and the repository above. Timestamp — 2026-12-01. Agent — Claude (Motor Agent), WP-0089.

---

## 1. Summary

The package was written without the repository. It proposes a TypeScript modular monolith with multi-tenant row-level security; the repository runs a Python/FastAPI service that is single-tenant by ADR-0002. None of the package's 78 operations matches one of the repository's 90 (0 shared method+path, 0 shared operationId).

Its value here is as a **checklist of backend concerns**. Four of them are missing in the repository and do not depend on tenancy:

1. `Idempotency-Key` replay protection on unsafe writes (BE-06, BE-09).
2. A worker process with durable job and lease records (BE-13).
3. A general domain-event outbox written in the same transaction as the change (BE-14).
4. Negative and race test cases (`assets/business-rule-registry.json`, `assets/contract-test-matrix.csv`) that can seed tests for features the repository already has.

## 2. Specification by specification

| Spec | Package | Repository evidence | Rating |
|---|---|---|---|
| BE-01 Architecture | TypeScript modular monolith; framework not selected | Python, FastAPI 0.116.1, Pydantic 2.11.7 (`apps/api/pyproject.toml`); modular monolith on PostGIS per the technology freeze | CONFLICTS (language); BUILT (monolith shape) |
| BE-02 Project structure | `apps/api/src/{http,middleware,composition}`, `packages/domain/src/modules/M01..M17`, `packages/persistence`, `packages/adapters`, `db/migrations/` | One package `apps/api/src/proptech_api/` with feature folders; Alembic in `database/migrations/` | CONFLICTS |
| BE-03 Domain services | Modules M01–M17, including workspaces, role authority, tax, sharing | Feature folders: asset, company, contact, evidence, identity, notifications, ocr, profile, reference, staff, valuation, valuation_engine | PARTLY (different decomposition; tax and sharing MISSING, see D-12) |
| BE-04 Command/query | Fixed operation-ID dispatch, DTO validation, projections omit unauthorized fields | FastAPI routers with Pydantic models (`shared_kernel.Strict`) | PARTLY (UNVERIFIED for field-level projection) |
| BE-05 Data access | No ORM; parameterized SQL; composite tenant keys; append-only ledgers | SQLAlchemy 2.0.43 Core with `text()` and bound parameters, psycopg 3.2.9; no ORM models; no `tenant_id` | BUILT (no ORM, parameterized); CONFLICTS (tenant keys, D-1) |
| BE-06 Transactions | `set_config('bpp.tenant_id', …, true)`; idempotency reservation; version checks; audit and outbox in the same transaction | `set_config('proptech.actor'/'reason'/'action', …, true)` for audit context only (`reference/admin.py`); `If-Match`/ETag and `require_version` on assets and buildings | PARTLY (versioning, transaction-local settings); MISSING (idempotency, D-8); CONFLICTS (tenant setting, D-1) |
| BE-07 Identity and tenant middleware | OIDC issuer allowlist, JWKS, issuer+subject mapping; tenant selector checked against membership | OIDC verifier in `identity/` (ADR-0001); env `OIDC_ISSUER`, `OIDC_AUDIENCE`, `OIDC_JWKS_URL`; no tenant selector | BUILT (OIDC); CONFLICTS (tenant middleware, D-1) |
| BE-08 Authorization | `authorize(context, action, facts, purpose)`; role grants scoped to tenant/property; deny wins | `docs/security/permission-matrix.yaml` checked by `tests/test_permission_matrix.py`; staff grants with maker-checker (`staff/`) | PARTLY (different role model, D-2) |
| BE-09 API handlers | 78 operations under `/v1/...` (`SDD_*`, `GAP_*`) | 90 operations under `/api/v1/...` and `/health`, generated contract with a drift test | CONFLICTS (no shared operation) |
| BE-10 Business rules | Typed aggregate methods and guards; 82 rule anchors | Rules in feature modules, surfaced as 55 codes in `docs/api/error-codes.md` | PARTLY (anchors not mapped) |
| BE-11 GIS | PostGIS validation, no silent `ST_MakeValid`, geography metres | Migration `0002_reference_geography`; boundary import repairs with `ST_MakeValid` | PARTLY (D-11); geometry mutation MISSING (D-12) |
| BE-12 Documents | Upload slots, SHA-256 and generation check, quarantine, scanner identity | `evidence/`: content sniffing, GPS stripping, ClamAV, S3 store, `NOT_SCANNED`/`MALWARE_DETECTED` | PARTLY (API-proxied upload, D-4; fail-open, D-5) |
| BE-13 Background jobs | Separate worker with durable job, lease and retry records | `apps/worker/README.md` only ("Reserved … populated in a later authorized slice") | MISSING |
| BE-14 Event outbox | Catalogued domain events in the same transaction | `notifications/outbox.py`, migration `0011_notifications` (notification delivery) | PARTLY (D-9) |
| BE-15 Intelligence pipeline | Purpose-checked contribution, lineage, withdrawal | `valuation_engine/` (versioned model), `valuation/` (market, review) | PARTLY (different scope); contribution and withdrawal MISSING |
| BE-16 Tests | Unit, contract, integration with restricted roles and two-tenant fixtures | 39 test files in `apps/api/tests`, `apps/api/formal/`; CI database job | BUILT (approach); two-tenant fixtures CONFLICT (D-1) |
| BE-17 Performance | Candidate budgets, not measured | No measured budgets | MISSING (both sides unmeasured) |
| BE-18 Observability | Correlation ID, safe error code, deployment SHA, metrics, traces | `observability/RequestLog`, toggled by `PROPTECH_REQUEST_LOG` | PARTLY (metrics and tracing UNVERIFIED) |

**Other assets:**

- `assets/error-catalog.json` maps 8 HTTP statuses to generic codes; the repository uses 55 domain codes. CONFLICTS (D-8).
- `assets/*.sql` are written for an empty database; adopted tables arrive as Alembic migrations (D-13).
- `config/*.env.example` use `BPP_*` names that nothing reads; the mapping to the repository's names is in the package's `REPOSITORY_RECONCILIATION.md`.
- `assets/task-registry.*` is the ENG registry unchanged; its tasks are handled by E-1 and E-8.

## 3. Decisions for the operator

Existing decisions this package touches, unchanged here: D-1 tenancy (every tenant-scoped part of BE-05 to BE-08 and BE-16), D-2 role model, D-3 database roles, D-4 and D-5 uploads, D-8 API conventions including `Idempotency-Key`, D-9 events, D-11 boundary repair, D-12 order of missing areas, D-13 delivery as Alembic migrations, E-1 and E-8 task model.

New:

| Id | Decision | Options |
|---|---|---|
| B-1 | **Language.** The package proposes TypeScript (BE-01, BE-D01); the build and the technology freeze use Python/FastAPI | Keep the build and read the package as language-neutral guidance (recommended), or reopen the freeze (R4) |
| B-2 | **Worker.** A worker process (BE-13) is needed for scanning, PDF rendering and reminders; `apps/worker/` is reserved | Open a Work Package for a job table and worker on the existing codebase, or defer |
| B-3 | **Idempotency first or events first.** Both are missing and independent of tenancy | Sequence one of them as the next backend Work Package |
| B-4 | **Negative tests.** The package's NEG/RACE cases could seed tests for existing features | Convert the matching ones into a test Work Package, or leave as reference |

### Operator decisions (2026-12-01)

Decided by the operator in session on 2026-12-01, choosing the recommended option each time. Recorded by Claude (Motor Agent), WP-0089; the agent recommended, the operator decided.

| Id | Decision | Consequence |
|---|---|---|
| B-1 | **Keep Python/FastAPI.** The technology freeze stands; BPP-BE-001 is read as language-neutral guidance. | BE-01 and BE-02 stay CONFLICTS as reference only; no rewrite and no freeze review. BE-D01 is answered by the existing build for this repository. |
| B-2 | **Open a worker Work Package now.** | A Work Package for a job and lease table (Alembic migration, D-13) and a worker on the existing codebase in `apps/worker/`, disabled by default until admitted. |
| B-3 | **Idempotency first.** | The next backend Work Package adds `Idempotency-Key` handling to unsafe writes; its conventions settle the idempotency part of D-8. The general event outbox (D-9) follows later. |
| B-4 | **Convert the matching negative tests.** | A test-only Work Package converts the NEG/RACE cases from `assets/business-rule-registry.json` and `assets/contract-test-matrix.csv` that map to features the repository already has (for example version conflict, duplicate submit, stale scan). |

None of these Work Packages is opened by this record; each needs its own Work Package before work starts.

## 4. What this import does not do

It changes no code, migration, contract, configuration or test. It does not import `baseline/`. It closes no BE-D, RC or FE-D decision.
