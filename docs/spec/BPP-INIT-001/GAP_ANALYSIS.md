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
