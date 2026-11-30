# Open decisions — reconstructed rc.8

All pending G0. Historical decisions remain unchanged in baseline.

| Decision | Interim control | Proposed owner |
|---|---|---|
| Repository/greenfield | No repository changes | Operator |
| Node/package manager/framework versions | No installation | Architecture |
| Backend framework and ORM | No DB runtime | Architecture |
| Image digests and ports | No startup | DevOps |
| Migration/permission seeds | Disposable DB review only | Security |
| OIDC/BizEra Tenant | Disabled | Architecture |
| Provider licensing | Adapters disabled | Product |
| Agent OS permissions | No claims | Security |
| Test runners/generator | No generation | QA |
| CI/CD secrets | Inactive workflow | DevOps |
| Sprint staffing | No commitments | Product |
| Data sharing rights | Synthetic only | Governance |

## rc.9 disposition (as built at `bstBizEra/proptech@58a0e3d`)

The table above is kept as written in rc.8. Detail and sources are in `AS_BUILT_DECISIONS.md`.

| Decision | rc.9 status |
|---|---|
| Repository/greenfield | DECIDED_IN_CODE: existing repository, not greenfield |
| Node/package manager/framework versions | DECIDED_IN_CODE: Node 22, pnpm 10.28.0, Next.js 16.4.6, Expo 57 |
| Backend framework and ORM | DECIDED_IN_CODE: FastAPI, SQLAlchemy 2.0, Alembic |
| Image digests and ports | PARTIAL: digests pinned except the local OCR image; ports not checked |
| Migration/permission seeds | PARTIAL: 22 migrations run in CI; seeds not checked |
| OIDC/BizEra Tenant | PARTIAL: ADR-0001 (OIDC, Keycloak reference), ADR-0002 (single tenant); production IdP reserved to operator |
| Provider licensing | PARTIAL: OSM ODbL-1.0 recorded; other providers not checked |
| Agent OS permissions | PARTIAL: `AGENTS.md` and authority matrix; no sandbox tests |
| Test runners/generator | DECIDED_IN_CODE: pytest, Vitest, Playwright, Jest, openapi-typescript |
| CI/CD secrets | PARTIAL: CI active with no secrets; no CD |
| Sprint staffing | OPEN |
| Data sharing rights | OPEN: development identities only |
