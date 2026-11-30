# Changelog

## v1.0.0-rc.10 — 2026-12-01
Aligned to bprop main at 8e07bbea4202c06413e84ff8841d44440a71ddac. Built from v1.0.0-rc.9 by `tools/build_rc10.py`. Still a proposal: nothing here grants a G0 approval or runtime admission.

| File | Change | Gaps |
| --- | --- | --- |
| README.md | Title v1.0.0-rc.9 -> v1.0.0-rc.10; rc.10 summary line added. | - |
| reference/ops/.env.example | Replaced: Replaced the PostGIS 16 + MinIO proposal (BPP_DB_*, BPP_S3_*, *_IMAGE) with the repository's compose variables: POSTGRES_*, S3_*, KC_BOOTSTRAP_ADMIN_*, PROPTECH_*. Sources: infrastructure/compose/.env.example, infrastructure/compose/docker-compose.yml. | FIXED rows |
| reference/ops/compose.yaml | Replaced: Replaced the PostGIS 16 + MinIO proposal with the repository's seven services (PostGIS 17-3.6-alpine, Redis 7, SeaweedFS 4.48, ClamAV 1.5.3, OCR, OTel Collector 0.116.0, Keycloak 26.8.1), digests and ports. Sources: infrastructure/compose/docker-compose.yml, infrastructure/compose/docker-compose.windows.yml, infrastructure/compose/otel-collector-config.yaml. | FIXED rows |
| scaffold/README.md | Replaced: "Not buildable until G0 approves versions" replaced: the repository has exact versions and lockfiles; the scaffold is marked historical and the aligned files are listed. Sources: package.json, pnpm-lock.yaml, apps/api/uv.lock, database/migrations/versions, .github/workflows/ci.yml, infrastructure/compose. | FIXED rows |
| scaffold/ci/verify-proposal.yml | Replaced: Pinned actions/checkout and added actions/setup-node by the repository's commit SHAs, Node 22.22.0; was actions/checkout@v4 (floating tag). Sources: .github/workflows/ci.yml. | FIXED rows |
| scaffold/config/backend.env.example | Replaced: Replaced proposed BPP_* names with the names the FastAPI service reads (DATABASE_URL, DB_*, OIDC_*, S3_*, CLAMD_*, OCR_URL, PROPTECH_REQUEST_LOG); dropped BPP_*_ENABLED flags and the telemetry endpoint the code does not read. Sources: apps/api/src/proptech_api/evidence/scanner.py, apps/api/src/proptech_api/evidence/storage.py, apps/api/src/proptech_api/identity/tokens.py, apps/api/src/proptech_api/main.py, apps/api/src/proptech_api/ocr/client.py, apps/api/src/proptech_api/reference/db.py, scripts/local-windows.ps1, .github/workflows/ci.yml. | FIXED rows |
| scaffold/config/integration.env.example | Replaced: Replaced BPP_* endpoint and secret-ref names with the settings Keycloak, SeaweedFS, ClamAV and the OCR service read; lists rc.9 integrations that do not exist. Sources: infrastructure/compose/docker-compose.yml, infrastructure/keycloak/dev/proptech-users-0.json, infrastructure/keycloak/realm/proptech-realm.json, infrastructure/ocr/server.py, infrastructure/seaweedfs/s3-identities.sh, infrastructure/keycloak/README.md, infrastructure/ocr/Dockerfile. | FIXED rows |
| scaffold/config/mobile.env.example | Added: New file: the Expo client's EXPO_PUBLIC_* bundle-time settings and its CI/E2E-only names. Sources: apps/mobile/e2e-android/driver.mjs, apps/mobile/plugins/with-ci-cleartext.js, apps/mobile/src/config.ts, README.md. | FIXED rows |
| scaffold/config/web.env.example | Replaced: Replaced BPP_API_BASE_URL, SESSION_STORE_URL, SESSION_ENCRYPTION_KEY and feature flags with what the BFF reads: OIDC_*, APP_BASE_URL, SESSION_SECRET, API_ORIGIN, NEXT_PUBLIC_MAP_STYLE_URL; added test-only names. Sources: .github/workflows/ci.yml, apps/web/components/LocationMap.tsx, apps/web/e2e/global-setup.ts, apps/web/lib/auth/config.ts, apps/web/lib/bff/requestLog.ts, apps/web/next.config.ts, apps/web/playwright.config.ts, scripts/local-windows.ps1. | FIXED rows |
| scaffold/config/worker.env.example | Replaced: Replaced BPP_WORKER_* names with the jobs that exist (push dispatch, bucket provisioning, contact purge) and the names they read; records that jobs share the API's DATABASE_URL. Sources: apps/api/src/proptech_api/evidence/provision.py, apps/api/src/proptech_api/notifications/dispatch.py, apps/api/src/proptech_api/reference/db.py, apps/worker/README.md, apps/api/src/proptech_api/contact/purge.py, README.md. | FIXED rows |
| scaffold/infra/.env.example | Replaced: Replaced the PostGIS 16 + MinIO proposal (BPP_DB_*, BPP_S3_*, *_IMAGE) with the repository's compose variables: POSTGRES_*, S3_*, KC_BOOTSTRAP_ADMIN_*, PROPTECH_*. Sources: infrastructure/compose/.env.example, infrastructure/compose/docker-compose.yml. | FIXED rows |
| scaffold/infra/compose.yaml | Replaced: Replaced the PostGIS 16 + MinIO proposal with the repository's seven services (PostGIS 17-3.6-alpine, Redis 7, SeaweedFS 4.48, ClamAV 1.5.3, OCR, OTel Collector 0.116.0, Keycloak 26.8.1), digests and ports. Sources: infrastructure/compose/docker-compose.yml, infrastructure/compose/docker-compose.windows.yml, infrastructure/compose/otel-collector-config.yaml. | FIXED rows |
| scaffold/package.proposed.json | Replaced: npm workspaces + G0 TypeScript sentinel replaced by the repository root: name proptech-clients, packageManager pnpm@10.28.0, engines node >=22, scripts gen:api/typecheck/test. Sources: package.json, pnpm-workspace.yaml, apps/web/package.json, packages/api-client/package.json. | FIXED rows |
| scaffold/tsconfig.proposed.json | Replaced: Dropped exactOptionalPropertyTypes (no workspace uses it) and noted noUncheckedIndexedAccess is set only in packages/*. Sources: apps/web/tsconfig.json, apps/mobile/tsconfig.json, packages/api-client/tsconfig.json, packages/i18n/tsconfig.json. | FIXED rows |
| GAP_ANALYSIS.md | Appended the rc.10 re-check of 32 rows (0 changed since rc.9). | Re-check |
| AS_BUILT_DECISIONS.md | Appended the rc.10 re-check of 12 rows (1 changed since rc.9). | Re-check |
| OPEN_DECISIONS.md | Appended 8 new decisions; earlier rows kept. | OPEN rows |
| tools/build_rc10.py, tools/init-rc10.json | New. The build script and its repo-facts input; rerun to reproduce. | - |
| GAP_DISPOSITION.md | New. 37 gaps: 13 fixed, 24 open with a decision ID. | All |
| CHANGELOG.md | New. | - |
| STATIC_VALIDATION.md | Appended the rc.10 checks. | - |
| SHA256SUMS.txt | Regenerated. | - |

Unchanged byte for byte: every other file and the 14 baseline zips, which rc.10 still ships without (see RESTORE_BASELINE.txt).

## v1.0.0-rc.9
See the package as published; it had no changelog.
