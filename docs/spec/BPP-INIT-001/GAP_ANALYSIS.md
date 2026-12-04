# Gap analysis — rc.8 proposal vs repository at `58a0e3d`

Each row compares a part of the rc.8 proposal with what `bstBizEra/proptech` holds at `58a0e3d`.

Disposition values: `SUPERSEDED` (the repository chose a different shape; rc.8 text stays as history), `MATCHES` (the repository follows the proposal), `GAP` (the proposal asked for something the repository does not have yet).

## Structure (INIT-02 MONOREPO_STRUCTURE)

| rc.8 proposed | Repository | Disposition |
|---|---|---|
| `apps/web` (presentation and BFF) | `apps/web` (Next.js) | MATCHES |
| `apps/api` (HTTP composition) | `apps/api` (FastAPI, `src/proptech_api/`) | MATCHES |
| `apps/worker` (async dispatch) | `apps/worker/README.md` only: reserved, not built | GAP |
| — | `apps/mobile` (Expo; TCP-0001) | SUPERSEDED (added) |
| `packages/domain` (M01–M17 rules) | Domain code lives in API modules: `asset`, `company`, `contact`, `evidence`, `identity`, `notifications`, `observability`, `ocr`, `profile`, `reference`, `shared_kernel`, `staff`, `valuation`, `valuation_engine` | SUPERSEDED |
| `packages/persistence` | Data access inside the API modules (SQLAlchemy) | SUPERSEDED |
| `packages/contracts` | Root `contracts/` (`openapi/`, `schemas/`, `valuation/`) | SUPERSEDED |
| `packages/adapters` | Adapters inside API modules (`evidence` store/scanner, `ocr`) | SUPERSEDED |
| — | `packages/api-client`, `packages/i18n` | SUPERSEDED (added) |
| `db/proposed` (not auto-migrated) | `database/migrations/` (Alembic, 22 revisions) | SUPERSEDED |
| `tests/{unit,integration,contract,e2e,security}` | Tests per app: `apps/api/tests/`, `apps/web/e2e/`, package tests | SUPERSEDED |
| Import-boundary checks (UI must not import persistence) | No dependency-boundary check found in CI | GAP |

## Environment and infrastructure (INIT-03, 04, 06)

| rc.8 proposed | Repository | Disposition |
|---|---|---|
| `reference/ops/compose.yaml`, not started | `infrastructure/compose/docker-compose.yml` and `docker-compose.windows.yml`, digest-pinned | SUPERSEDED |
| `reference/ops/.env.example` | `infrastructure/compose/.env.example` | SUPERSEDED |
| — | `infrastructure/keycloak/` (realm, dev users, login theme), `infrastructure/ocr/`, `infrastructure/seaweedfs/`, `infrastructure/helm/`, `infrastructure/terraform/` (README only) | SUPERSEDED (added) |
| All images pinned by digest | All but `localhost/bst-ocr:0.1.0` | GAP (one image) |

## Dependencies (INIT-05)

| rc.8 proposed | Repository | Disposition |
|---|---|---|
| Sentinel versions in `package.proposed.json`; no lockfile | Exact versions in manifests; `pnpm-lock.yaml`; Python pins in `pyproject.toml` | SUPERSEDED |
| SBOM and dependency scan recorded | No SBOM or dependency-scan job found in `ci.yml` | GAP |
| CI actions pinned by reviewed SHA | All actions pinned by commit SHA | MATCHES |

## Database, backend, frontend, worker (INIT-07 to INIT-10)

| rc.8 proposed | Repository | Disposition |
|---|---|---|
| Disposable DB review only | Alembic migrations run in CI `db-tests` | SUPERSEDED |
| Backend framework chosen by ADR | FastAPI per TF-001; no separate backend ADR | GAP (record) |
| Frontend bootstrap | Next.js app with E2E specs | SUPERSEDED |
| Worker bootstrap | Not built | GAP |

## Contracts and tests (INIT-11, INIT-13)

| rc.8 proposed | Repository | Disposition |
|---|---|---|
| No generation | `pnpm gen:api` (openapi-typescript) from `contracts/openapi/openapi.json` | SUPERSEDED |
| 52 validation schemas under `scaffold/packages/contracts/validation/` | Repository keeps OpenAPI plus 8 governance schemas; the 52 scaffold schemas are not in the repository | GAP (not compared field by field) |
| Test runners not chosen | pytest, Vitest, Playwright, Jest | SUPERSEDED |

## Agents, CI/CD, sprint, acceptance (INIT-12, 14, 15, 16)

| rc.8 proposed | Repository | Disposition |
|---|---|---|
| Agent claims disabled | Agents work under `AGENTS.md` and the authority matrix | SUPERSEDED |
| Agent sandbox tests | None found | GAP |
| `reference/ops/verify-proposal.yml`, inactive | `.github/workflows/ci.yml`, active, 5 jobs, no secrets | SUPERSEDED |
| CD pipeline | None | GAP |
| First sprint plan | Work Packages under `docs/governance/work-packages/` | SUPERSEDED |
| G0 evidence via `templates/G0_EVIDENCE.md` | Stage ladder and ballots in `docs/governance/stage-state.md` | SUPERSEDED |

## Totals

Counted from the tables above: 32 rows: MATCHES 3, SUPERSEDED 20, GAP 9.

## How to use this file

The SUPERSEDED rows mean rc.8's procedure must not be run on this repository. `scripts/initialize.py` copies `scaffold/` into a new directory only, so it cannot harm the repository, but its output would not match it. The GAP rows are candidate Work Packages; none is authorized by this release.

## v1.0.0-rc.10 re-check at `8e07bbe`
Every row above re-checked against bprop 8e07bbea4202c06413e84ff8841d44440a71ddac. Rows above are kept as written; this table is the current state.

| Row | v1.0.0-rc.9 | At `8e07bbe` | Evidence | Note |
| --- | --- | --- | --- | --- |
| `apps/web` (presentation and BFF) | MATCHES | MATCHES | apps/web/package.json; apps/web/next.config.ts | Holds. Next.js 16.4.6 BFF; /api/v1 rewritten to API_ORIGIN. |
| `apps/api` (HTTP composition) | MATCHES | MATCHES | apps/api/src/proptech_api/main.py | Holds. FastAPI app, version string 0.11.0. |
| `apps/worker` (async dispatch) | GAP | GAP | apps/worker/README.md; apps/api/src/proptech_api/notifications/dispatch.py; apps/api/src/proptech_api/contact/purge.py | Holds: README only. Background work runs as python -m modules of the API package (push dispatch loop, contact purge); see N-3. |
| — (`apps/mobile` (Expo; TCP-0001)) | SUPERSEDED (added) | SUPERSEDED (added) | apps/mobile/package.json | Holds. Expo 57.0.29, React Native 0.86.3. First cell is an em dash; Repository cell quoted to disambiguate. |
| `packages/domain` (M01–M17 rules) | SUPERSEDED | SUPERSEDED | apps/api/src/proptech_api | Holds. Same 14 module directories; shared_kernel gained idempotency.py (WP-0090). |
| `packages/persistence` | SUPERSEDED | SUPERSEDED | apps/api/pyproject.toml; apps/api/src/proptech_api/reference/db.py | Holds. SQLAlchemy 2.0.43 inside the API. |
| `packages/contracts` | SUPERSEDED | SUPERSEDED | contracts/openapi/openapi.json; contracts/schemas; contracts/valuation | Holds. OpenAPI changed since rc.9: Idempotency-Key accepted on four create routes (WP-0090). |
| `packages/adapters` | SUPERSEDED | SUPERSEDED | apps/api/src/proptech_api/evidence/storage.py; apps/api/src/proptech_api/evidence/scanner.py; apps/api/src/proptech_api/ocr/client.py | Holds. |
| — (`packages/api-client`, `packages/i18n`) | SUPERSEDED (added) | SUPERSEDED (added) | packages/api-client/package.json; packages/i18n/package.json | Holds. First cell is an em dash; Repository cell quoted to disambiguate. |
| `db/proposed` (not auto-migrated) | SUPERSEDED | SUPERSEDED | database/migrations/versions; database/migrations/versions/0023_idempotency_keys.py | CHANGED evidence: 23 Alembic revisions (0001–0023), not 22. 0023_idempotency_keys added by WP-0090. |
| `tests/{unit,integration,contract,e2e,security}` | SUPERSEDED | SUPERSEDED | apps/api/tests; apps/web/e2e; apps/api/tests/test_idempotency_db.py; apps/api/tests/test_record_access_matrix_db.py | Holds. test_idempotency_db.py (WP-0090) and test_record_access_matrix_db.py (WP-0093) added and run in db-tests. |
| Import-boundary checks (UI must not import persistence) | GAP | GAP | .github/workflows/ci.yml | Holds. No boundary tool in ci.yml; its header says security scans and SBOM arrive later. See N-7. |
| `reference/ops/compose.yaml`, not started | SUPERSEDED | SUPERSEDED | infrastructure/compose/docker-compose.yml; infrastructure/compose/docker-compose.windows.yml | Holds. rc.10 compose.yaml files now copy the repository file. |
| `reference/ops/.env.example` | SUPERSEDED | SUPERSEDED | infrastructure/compose/.env.example | Holds. rc.10 .env.example files now mirror it. |
| — (`infrastructure/keycloak/` ... `infrastructure/terraform/`) | SUPERSEDED (added) | SUPERSEDED (added) | infrastructure/keycloak/realm/proptech-realm.json; infrastructure/keycloak/themes; infrastructure/ocr/Dockerfile; infrastructure/seaweedfs/s3-identities.sh; infrastructure/helm/README.md; infrastructure/terraform/README.md | Holds. helm and terraform are still README only. First cell is an em dash; Repository cell quoted to disambiguate. |
| All images pinned by digest | GAP (one image) | GAP (one image) | infrastructure/compose/docker-compose.yml; infrastructure/ocr/Dockerfile | Holds. localhost/bst-ocr:0.1.0 has no digest; its Debian base image is digest-pinned. |
| Sentinel versions in `package.proposed.json`; no lockfile | SUPERSEDED | SUPERSEDED | pnpm-lock.yaml; apps/api/pyproject.toml; apps/api/uv.lock; database/uv.lock | Holds. rc.10 package.proposed.json now mirrors the root package.json. |
| SBOM and dependency scan recorded | GAP | GAP | .github/workflows/ci.yml | Holds. No SBOM, audit or scanner step. See N-8. |
| CI actions pinned by reviewed SHA | MATCHES | MATCHES | .github/workflows/ci.yml | Holds. All 15 uses: lines pin a 40-character SHA (checkout v7.0.1, setup-node v7.1.0, setup-uv v10.0.1, pnpm/action-setup v6.1.0). |
| Disposable DB review only | SUPERSEDED | SUPERSEDED | .github/workflows/ci.yml | Holds. db-tests runs migrations and now test_idempotency_db.py and test_record_access_matrix_db.py. |
| Backend framework chosen by ADR | GAP (record) | GAP (record) | docs/adr/ADR-0001-identity-oidc.md; docs/adr/ADR-0002-single-tenant-pilot.md; docs/technology-freeze.md | Holds. docs/adr has only ADR-0001 and ADR-0002; FastAPI comes from TF-001. |
| Frontend bootstrap | SUPERSEDED | SUPERSEDED | apps/web/e2e; apps/web/playwright.config.ts | Holds. |
| Worker bootstrap | GAP | GAP | apps/worker/README.md | Holds. See N-3. |
| No generation | SUPERSEDED | SUPERSEDED | packages/api-client/package.json; packages/api-client/src/schema.d.ts | Holds. schema.d.ts regenerated for WP-0090. |
| 52 validation schemas under `scaffold/packages/contracts/validation/` | GAP (not compared field by field) | GAP (not compared field by field) | contracts/schemas | Holds. contracts/schemas still holds the 8 governance schemas. See N-1. |
| Test runners not chosen | SUPERSEDED | SUPERSEDED | apps/api/pyproject.toml; apps/web/package.json; apps/mobile/package.json | Holds. |
| Agent claims disabled | SUPERSEDED | SUPERSEDED | AGENTS.md; docs/governance/authority-matrix.md; .github/scripts/check_wp_admission.py | Holds. CI also runs the Work Package admission check. |
| Agent sandbox tests | GAP | GAP | .github/workflows/ci.yml; apps/api/tests | Holds. No sandbox test in CI, apps/api/tests, AGENTS.md or the authority matrix. |
| `reference/ops/verify-proposal.yml`, inactive | SUPERSEDED | SUPERSEDED | .github/workflows/ci.yml | Holds. 5 jobs (api-tests, db-tests, clients, web-e2e, android-e2e); 0 secrets.* references. |
| CD pipeline | GAP | GAP | .github/workflows | Holds. .github/workflows holds only ci.yml and README.md. |
| First sprint plan | SUPERSEDED | SUPERSEDED | docs/governance/work-packages; docs/governance/work-packages/WP-0090.yaml; docs/governance/work-packages/WP-0092.yaml; docs/governance/work-packages/WP-0093.yaml; docs/governance/work-packages/WP-0095.yaml | Holds. WP-0090, WP-0092, WP-0093 and WP-0095 added since rc.9. |
| G0 evidence via `templates/G0_EVIDENCE.md` | SUPERSEDED | SUPERSEDED | docs/governance/stage-state.md; docs/spec/BPP-G0-001 | Holds. BPP-G0-001 is imported under docs/spec as a reference. |
