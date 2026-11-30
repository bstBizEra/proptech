# As-built decisions — BPP-INIT-001 v1.0.0-rc.9

Aligned to `bstBizEra/proptech` at commit `58a0e3d` (origin/main, 2026-12-01).

rc.8 listed 12 open decisions with "no installation / no repository changes" as the interim control. The repository has since been built, so most of these choices now exist in code. This file records what the code shows, with the file that shows it.

"Decided in code" means the choice exists and runs in CI. It is **not** a G0 sign-off. Where a ballot or ADR exists, it is named; where none was found, the row says so.

Status values: `DECIDED_IN_CODE` (choice exists in code, with a ballot or ADR where named), `PARTIAL` (part is in code, part is still open or reserved), `OPEN` (not settled by code).

| # | rc.8 decision | As built at `58a0e3d` | Source in repository | Approval record | Status |
|---|---|---|---|---|---|
| D1 | Repository/greenfield | Not greenfield. The repository is `bstBizEra/proptech`. `scripts/initialize.py` and `scaffold/` do not apply to it. | git remote; `AGENTS.md`; `README.md` | Stage 0 `BOOTSTRAP_VERIFIED` (BALLOT-0002) in `docs/governance/stage-state.md` | DECIDED_IN_CODE |
| D2 | Node, package manager, framework versions | Node `>=22` (CI pins `22.22.0`); pnpm `10.28.0`; workspace `apps/web`, `apps/mobile`, `packages/*`. Web: Next.js `16.4.6`, React `19.2.3`, TypeScript `5.9.3`, Tailwind `4.3.3`, MapLibre GL `6.14.0`. Mobile: Expo `57.0.29`. | `package.json`; `pnpm-workspace.yaml`; `apps/web/package.json`; `apps/mobile/package.json`; `.github/workflows/ci.yml` | TCP-0001 `APPROVED_WITH_CONDITIONS` (BALLOT-0008) for web and mobile platforms | DECIDED_IN_CODE |
| D3 | Backend framework and ORM | Python `>=3.12`, FastAPI `0.116.1`, Pydantic `2.11.7`, SQLAlchemy `2.0.43`, psycopg `3.2.9`, uvicorn `0.54.0`; uv in CI. Migrations: Alembic, 22 revisions (`0001`–`0022`). | `apps/api/pyproject.toml`; `database/migrations/` | Technology baseline TF-001 (referenced by `docs/prd/prd.md` and ADR-0001); no separate backend ADR found | DECIDED_IN_CODE |
| D4 | Image digests and ports | Images pinned by digest: PostGIS `17-3.6-alpine`, Redis `7-alpine`, SeaweedFS `4.48`, ClamAV `1.5.3`, OTel Collector contrib `0.116.0`, Keycloak `26.8.1`. Exception: `localhost/bst-ocr:0.1.0` is a local build with no digest. Port bindings were not checked for this release. | `infrastructure/compose/docker-compose.yml`; `infrastructure/ocr/Dockerfile` | None found | PARTIAL |
| D5 | Migration and permission seeds | Schema migrations exist and run in the CI `db-tests` job against digest-pinned PostGIS. Permission/role seed data was not checked for this release. | `database/migrations/versions/`; `.github/workflows/ci.yml` | None found | PARTIAL |
| D6 | OIDC / BizEra tenant | Provider-neutral OIDC; Keycloak is the reference IdP (realm clients `proptech-web`, `proptech-mobile`). Production IdP selection is reserved to the operator. Pilot is single-tenant; `tenant_id` deferred. | `docs/adr/ADR-0001-identity-oidc.md`; `docs/adr/ADR-0002-single-tenant-pilot.md`; `infrastructure/keycloak/realm/proptech-realm.json` | ADR-0001 accepted for build (BALLOT-0009); ADR-0002 accepted by operator 2026-11-29 | PARTIAL (production IdP reserved) |
| D7 | Provider licensing | OpenStreetMap POI/road data stored with licence `ODbL-1.0` and an attribution notice in the reference API. Other providers (OCR, valuation evidence, maps tiles) were not checked for this release. | `apps/api/src/proptech_api/reference/loaders.py`; `apps/api/src/proptech_api/reference/router.py` | None found | PARTIAL |
| D8 | Agent OS permissions | Governed by the repository mandate and authority matrix (roles, separation of duties, R0–R4 risk classes). No agent sandbox tests were found. | `AGENTS.md`; `docs/governance/authority-matrix.md` | Mandate in `AGENTS.md` | PARTIAL |
| D9 | Test runners and generator | API: pytest `8.4.1`. Web and packages: Vitest `5.0.4`. Web E2E: Playwright `1.64.1` (`apps/web/e2e/`). Mobile: Jest. Client generator: `openapi-typescript 7.13.0` from `contracts/openapi/openapi.json` (`pnpm gen:api`). | `apps/api/pyproject.toml`; `apps/web/package.json`; `apps/mobile/package.json`; `packages/api-client/package.json` | None found beyond CI | DECIDED_IN_CODE |
| D10 | CI/CD secrets | CI is active (`api-tests`, `db-tests`, `clients`, `web-e2e`, `android-e2e`), every action pinned by commit SHA, and the workflow reads no `secrets.*`. No CD workflow exists. | `.github/workflows/ci.yml` | None found | PARTIAL (CD open) |
| D11 | Sprint staffing | Work runs as governed Work Packages by agent roles under `AGENTS.md`. No staffing commitment exists. | `docs/governance/work-packages/` | — | OPEN |
| D12 | Data sharing rights | Only development identities are seeded (`infrastructure/keycloak/dev/proptech-users-0.json`). Rights to use real title, owner or market data are not established. | `infrastructure/keycloak/dev/` | — | OPEN |

## Summary

- DECIDED_IN_CODE: D1, D2, D3, D9 (4)
- PARTIAL: D4, D5, D6, D7, D8, D10 (6)
- OPEN: D11, D12 (2)

## Not checked for this release

Port bindings (D4), permission seeds (D5), licences other than OSM (D7), agent sandbox behaviour (D8). These are named so a later release can check them; they are not claimed either way.
