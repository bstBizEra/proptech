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

## Added in v1.0.0-rc.10

| ID | Decision | Options |
| --- | --- | --- |
| N-1 | Future of the greenfield scaffold | (a) Mark scaffold/ and scripts/initialize.py historical and stop aligning them (rc.10 README already says historical). (b) Keep aligning example files each release, and compare the 52 validation schemas with contracts/ field by field. (c) Remove scaffold/ from the package and keep only the gap and decision records. |
| N-2 | Update the BPP-INIT-001 reference copy to rc.10 | (a) Replace docs/spec/BPP-INIT-001 (rc.9, imported by WP-0095) with rc.10 through a Work Package, as WP-0096 does for BPP-UI-001 rc.8. (b) Keep rc.9 as the repository reference and hold rc.10 operator-side. |
| N-3 | Background-job runtime and credentials | (a) Build apps/worker (TF-001 section 13) and move notifications.dispatch and contact.purge into it. (b) Keep jobs as python -m modules of the API package and record that in TF-001 or an ADR. Either way: (c) give jobs a separate, narrower database role than the API, or (d) accept the shared DATABASE_URL with a recorded exception. |
| N-4 | Telemetry export | (a) Add the OpenTelemetry SDK to the API and BFF, reading OTEL_EXPORTER_OTLP_ENDPOINT, to feed the running collector. (b) Remove the collector from compose until a Work Package needs it. (c) Keep both as is and record the collector as idle. |
| N-5 | Integration enablement model | (a) Keep presence-based enablement (unset env means fail closed) and drop the adapter and runtime policy proposals. (b) Add explicit enable flags or an adapter allow-list file that the code checks. (c) Presence-based now, flags when a production admission gate needs them. |
| N-6 | Proposed integrations with no code | (a) Drop geocoder, PDF renderer, public-share origin, tenant API and intelligence endpoint from the package until a Work Package adds them. (b) Keep them listed as planned, with the owning Work Package named. |
| N-7 | Dependency-boundary check in CI | (a) Add a boundary check (for example import-linter for apps/api modules, a lint rule for apps/web) as a CI step. (b) Rely on review and record an exception. (c) Defer until a second backend module boundary is needed. |
| N-8 | SBOM and dependency scanning | (a) Add SBOM generation and a dependency vulnerability scan job to ci.yml with SHA-pinned actions. (b) Run them only at release-candidate assembly (Stage 10). (c) Defer with a recorded exception. |
