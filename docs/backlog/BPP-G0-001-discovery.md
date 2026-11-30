# G0 discovery: BPP-G0-001 v1.0.0-rc.2 filled for this repository

**What this is:** the evidence the [BPP-G0-001](../spec/BPP-G0-001/README.md) admission supplement asks for, gathered from this repository. The supplement was written without a repository; its status file says it is waiting for "an authorized repository URL/path or explicit greenfield decision", and that all 17 reconciliation findings are open. This repository is an existing, built system, so it supplies the first and answers part of the second.

**Status of this document:** advisory evidence. It authorizes nothing and admits no task. The supplement's approval record stays **unsigned**, and its disposition stays **NOT ADMITTED** until the people it names sign it (product, architecture, database, security, QA, data steward, legal, human operator). No agent signs it. The supplement is a proposal (AGENTS.md §3, level 11) and does not override the root AGENTS.md, the ADRs, the PRD or the technology freeze.

**How it was made:** the discovery facts come from read-only commands in a worktree of this repository. A read-only agent did the reconciliation of the findings, decisions and matrices, and its counts were re-checked by hand: 90 permission-matrix rows, 56 of them without an SDD action; 78 API-review rows; 26 security-test rows; 17 findings; NFR-AVL-01 ratified in `docs/prd/prd.md`; the cited test files exist. Nothing was run against a database, and the supplement's `002_tenant_probe.sql` was not run. A row without a repository path is UNVERIFIED.

Provenance: source — the G0 supplement (hash-checked, see its README) and the repository below. Timestamp — 2026-12-01. Agent — Claude (Motor Agent), WP-0086.

---

## 1. Path decision (GREENFIELD_INITIALIZATION.md)

**Recommended: the existing-repository path.** This repository holds a working single-tenant pilot with 22 migrations, 73 API paths (90 operations), web and mobile apps and five CI jobs, built under Work Packages WP-0001 to WP-0085. A greenfield start would discard that.

The supplement's own rule for this path applies:

- preserve history;
- inspect the current architecture;
- do not overwrite AGENTS.md;
- create scoped worktrees only after approval.

Choosing the path is the operator's decision; the supplement asks for a signature.

## 2. Repository discovery worksheet (REPOSITORY_DISCOVERY.md)

| Field | Value | Source |
|---|---|---|
| Repository | `https://github.com/bstBizEra/proptech` (private) | `git remote get-url origin` |
| Local checkout | `D:\bst_AgentsWorkspace\Projects\bprop` (worktrees beside it) | `git rev-parse --show-toplevel` |
| Base SHA | `a0ad59e3bf4c245b615ea3387518f4fc644b088d` (`main`, 2026-12-01, merge of PR #40) | `git rev-parse origin/main` |
| Governance | Root `AGENTS.md` (mandate), `docs/governance/` (authority matrix, stage state, rounds, Work Packages, exceptions), `contracts/schemas/` | Repository tree |
| Commit admission | Every commit names a valid Work Package (`[WP-NNNN]`) | `.github/scripts/check_wp_admission.py`, CI step |
| CI jobs | API tests; Database tests; Clients (typecheck, unit, contract drift, builds); Web E2E (Playwright with API, PostGIS, Keycloak, S3, ClamAV); Android emulator | `.github/workflows/ci.yml` |
| API | Python ≥ 3.12, FastAPI 0.116.1, SQLAlchemy 2.0.43, `uv sync --frozen` | `apps/api/pyproject.toml` |
| Database | PostgreSQL 17 with PostGIS 3.6 (pinned image digest in CI); Alembic migrations `0001`–`0022`, upgrade/downgrade/upgrade round trip in CI | `ci.yml`, `database/migrations/versions/` |
| Web | Next.js 16.4.6, React 19.2.3, TypeScript 5.9.3, pnpm with frozen lockfile, Node 22.22.0 | `apps/web/package.json`, `ci.yml` |
| Mobile | Expo 57.0.29, React Native 0.86.3 | `apps/mobile/package.json` |
| Contracts | `contracts/openapi/openapi.json` (73 paths), drift-checked; generated error catalog `docs/api/error-codes.md` | `test_openapi_contract.py`, `test_error_catalog.py` |
| Routes and permissions | 90 operations × 5 roles, deny by default, enforced by a test | `docs/security/permission-matrix.yaml`, `test_permission_matrix.py` |
| Identity | OIDC through Keycloak (issuer and audience configured per environment, no secrets recorded here) | ADR-0001, ADR-0002 |
| Storage | S3-compatible object store (SeaweedFS in CI), private keys | `apps/api/src/proptech_api/evidence/storage.py` |
| Scanner | ClamAV; uploads PENDING until clean (two fail-open cases recorded) | `evidence/scanner.py`, threat model |
| Database roles | None: the API connects as the schema owner; no `CREATE ROLE`, `GRANT` or RLS in the migrations | `database/migrations/versions/`; threat model X-1 |
| GIS data licensing | Reference boundaries and POIs loaded with source and licence fields; the licence decisions are open | Migration 0002; SDD gap analysis |
| Inherited defects | Recorded in `docs/security/threat-model.md` §13 (FU-1 to FU-11) and the permission matrix's suspicious gates | Those files |
| Tenancy | Single-tenant pilot | ADR-0002 |
| Baseline test execution | CI runs every job on each pull request; the latest `main` run on `233f0ca` (run 46482148092) passed all five | GitHub Actions |

## 3. Admission steps (ADMISSION_PLAN.md)

| Step | Required output | State in this repository | Remaining for the operator |
|---|---|---|---|
| G0.1 | Repository identity and scope | §2 above | Sign the path decision (§1) |
| G0.2 | Stack inventory and baseline commands | §2; CI green on `233f0ca` | — |
| G0.3 | Disposable database report | CI database job runs migrations and DB tests on a fresh PostGIS; data dictionary generated with a drift test (WP-0082) | Database roles (D-3); the tenant probe does not apply under ADR-0002 |
| G0.4 | Contract review register | OpenAPI drift check, error catalog (WP-0081), permission matrix (WP-0080); API review §5 | D-8 conventions; approve contracts for any admitted new scope |
| G0.5 | Dependency and task admission | Work happens by Work Package; the supplement's 85-task graph waits on deferred workspaces ([ENG gap analysis](BPP-ENG-001-gap-analysis.md), E-1) | E-1, E-8 |
| G0.6 | Signed admission record | Unsigned; disposition NOT ADMITTED | Signatures |

## 4. Reconciliation findings (17)

| ID | Finding | What the repository shows | Status | Decision |
|---|---|---|---|---|
| RC01 | RTO 4 h versus 8 h | No RTO anywhere; NFR-AVL-01 ≥ 99.5 % ratified (`docs/prd/prd.md`); no backups or restore drill (threat model X-2, FU-4) | OPERATOR_DECISION | — |
| RC02 | Self-approval | Maker-checker enforced in the database for staff grants (migration 0013) and valuation review (0010), and in the API for reference data (`apps/api/src/proptech_api/reference/admin.py`); admins cannot review their own assets (`test_assets_db.py`) | RESOLVED_BY_REPO | — |
| RC03 | Permission seed gap | Permission matrix covers all 90 operations; 34 mapped to an SDD action, 56 without one; workspace actions do not apply | PARTLY | D-2 |
| RC04 | Physical schema drift | Repository schema (`0001`–`0022`, `docs/database/data-dictionary.md`) is a different model from `001_phase1_proposed.sql` | CONFLICTS | D-7, D-13 |
| RC05 | Tenant context trust | No tenant context or RLS (ADR-0002); runtime roles missing | CONFLICTS; roles OPEN | D-1, D-3 |
| RC06 | Publication broker | Not built; forward controls in threat model §12 | OPEN | D-12 |
| RC07 | UX contract gaps | Covered by the [UX gap analysis](BPP-UX-001-gap-analysis.md) | OPERATOR_DECISION | U-9, U-11 |
| RC08 | Dependency ordering | Work is ordered by Work Package; the supplement's waves do not exist here | OPERATOR_DECISION | E-1 |
| RC09 | HTTP contract ambiguity | OpenAPI committed and drift-checked; error catalog generated; 412 versus 409 and `detail` versus `{error}` remain | PARTLY | D-8 |
| RC10 | PDF revocation | No PDF or sharing | OPEN | D-12 |
| RC11 | Tax revision | No tax | OPEN | D-12 |
| RC12 | Scope and localization | Lao and English shipped with a review package (`test_lao_review_package.py`); Thai open | PARTLY | U-7 |
| RC13 | SQL probe coverage | No RLS to probe; migration round trip and DB tests run in CI | CONFLICTS | D-1 |
| RC14 | Availability and workload | 99.5 % ratified; load testing is a harness self-test (`test_load_baseline.py`); no capacity sizing | PARTLY | — |
| RC15 | Global role grants | No `CREATE ROLE`, `GRANT` or RLS in the migrations | OPEN | D-3 |
| RC16 | Legal and data rights | Not answerable from code; real-data migration is R3 in the authority matrix | OPERATOR_DECISION (external) | — |
| RC17 | Archived property sharing | Archive and restore built (`/assets/{id}/archive`, 409 `ASSET_ARCHIVED`); no sharing | OPEN | D-12 |

Totals: 1 resolved, 5 partly, 3 conflicts, 4 open, 4 operator decisions.

## 5. Registers

**Decisions (`assets/decision-register.json`):** 63 base decisions plus RC01–RC17 (§4). Of the 63:

| Group | Count | Note |
|---|---|---|
| Settled | 9 | Monolith, PostgreSQL/PostGIS and outbox by the technology freeze; OIDC by ADR-0001; stack, migrations and test harness by the freeze and CI; merge authority by AGENTS.md and the authority matrix; independent approval by database maker-checker |
| Partly settled | 9 | Each has a built part and an open part, e.g. scanner built but fail-open open (D-5); OpenAPI built but conventions open (D-8); brand set by DESIGN.md but token mapping open (U-1) |
| Conflict with ADR-0002 | 4 | Tenant keys and RLS, trusted tenant context, entitlements, cross-tenant support |
| Moot | 1 | The supplement's own task split |
| Open operator or external decisions | 40 | About 12 distinct questions repeated across packages: title and registry rights, tax rules, privacy and residency, map/OCR/tile licensing, valuation standards, social data reuse, pricing and quotas, AI and analytics rights, bank confidentiality, PDF/QR disclosure, vendor terms, retention; plus token revocation, cohort thresholds, tax carry-forward, scope and dual control, backup retention, document versions, disclosure precision, agent isolation, staffing |

**API review (`assets/api-review.csv`, 78 rows):**

- 17 have a direct route. Examples: assets list, create, read and edit; archive; buildings; staff roles; price observations; invitation accept.
- 12 have a partial match. Examples: organisation invitations, POI proximity, title verification, `/admin/decisions`, `/me`.
- 49 are missing:

| Area | Missing rows |
|---|---|
| Sharing and exports | 11 |
| Tax | 7 |
| Governance | 7 |
| Tenancy (conflicts with ADR-0002) | 7 |
| Geometry, POI and offices | 6 |
| Document versions | 3 |
| Role management (D-2) | 3 |
| Other | 5 |

The matching was by path and permission only, not request and response shapes.

**Security tests (`assets/security-test-matrix.csv`, 26 rows):**

- 1 has a direct test: duplicate-deed disclosure (`test_assets_db.py`).
- 7 have partial or analogous tests: per-record IDOR, roles re-read every request, scanner (fail-open noted), permission matrix and self-approval, 404 with no existence oracle, one primary parcel, append-only audit.
- 2 do not apply: tenant switch.
- 16 are missing, most of them for sharing, tax, analytics and backups.

**Tenant probe (`assets/002_tenant_probe.sql`):** does not apply. It needs `iam.tenants`, `property.records`, a `bpp_runtime` role and a `bpp.tenant_id` setting, none of which exist under ADR-0002. Its non-tenant intent belongs to D-3: run as a non-owner runtime role and prove access is denied.

## 6. Decisions for the operator

Most of the supplement's open items are already listed in the earlier gap analyses. These are the ones G0 needs first:

| ID | Decision | Unblocks |
|---|---|---|
| G-1 | Choose the existing-repository path (§1) and sign G0.1 | G0.1, and every step after it |
| G-2 | Keep ADR-0002 and mark the tenant items deferred (RC05, RC13, four decisions, two security rows, the probe), or supersede it (D-1) | RC05, RC13 |
| G-3 | Open database runtime roles as a Work Package (D-3) | RC15, part of RC05, security row S25 |
| G-4 | Decide the property model and delivery form before any supplement schema or route work (D-7, D-13) | RC04 and 49 API rows |
| G-5 | Decide the order of sharing, tax and governance (D-12) | RC06, RC10, RC11, RC17 |
| G-6 | Merge the ~40 legal and commercial decisions into one list of about 12 questions for legal and product (RC16) | RC16 |
| G-7 | Name the signers for the approval record | G0.6 |

**Two recorded facts:**

- `evidence.document` carries `tenant_id TEXT NOT NULL DEFAULT 'T01'` (migration 0006). It predates ADR-0002, which says no table carries a tenant column.
- The threat model's threat ids (D-, E-, U-) overlap with the gap analyses' decision ids. Read each in its own document.

## 7. Not checked

- The supplement's acceptance matrix and task admission overlay in detail.
- Request and response shapes behind the API review rows.
- Web and mobile code beyond file names.
- Anything that needs a running database.
- BPP-BASE-001, BPP-MOD-001 and BPP-OPS-001, which are not imported yet.
