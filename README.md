# PropTech by BST

A property intelligence platform for the Lao PDR: structured, traceable, secure,
decision-ready records for property, Lao land-title deeds, ownership, documents,
location, and market information — with indicative, reproducible valuation.

> **Boundary (binding, Mandate §4.2):** PropTech produces *indicative* estimates
> and decision support. Its outputs are **not** a legally certified valuation,
> proof of ownership, a replacement for an authoritative land registry, legal
> advice, credit approval, investment assurance, or regulatory approval.

## Governance

This repository is operated by an autonomous agentic team under the
[Master Mandate](AGENTS.md). Authority, risk classes, and protected surfaces:
[docs/governance/authority-matrix.md](docs/governance/authority-matrix.md).
Current stage and round log:
[docs/governance/stage-state.md](docs/governance/stage-state.md).
Every material change binds to a Work Package
([schema](contracts/schemas/work-package.schema.json)) with exact-revision
evidence ([schema](contracts/schemas/evidence-receipt.schema.json)).

## Layout (frozen by [TF-001](docs/technology-freeze.md) §13)

| Path | Contents |
| --- | --- |
| `apps/api` | FastAPI domain API — includes the R1 deterministic valuation engine and reference geography |
| `apps/web` | Next.js customer/admin web app (MapLibre) — [TCP-0001](docs/architecture/TCP-0001-client-platforms.md) |
| `apps/mobile` | Expo (React Native) app for Android + iOS (MapLibre RN) |
| `packages/` | Shared TypeScript: generated API client + picker state (`api-client`), Lao/English catalogs (`i18n`) |
| `contracts/` | Machine-readable contracts: governance schemas, valuation golden vectors |
| `database/` | Alembic migrations (11 logical schemas, PostGIS) |
| `infrastructure/production` | The first launch: one Linux server, and its runbook (ADR-0004) |
| `infrastructure/compose` | Local stack (Podman): PostGIS 17/3.6, Redis, SeaweedFS (S3), ClamAV, Keycloak, OTel |
| `docs/` | Design inputs, technology freeze, governance records |

## Quickstart on Windows (Docker Desktop)

Needs Docker Desktop, Node 22+, and `uv` (`winget install astral-sh.uv`). pnpm runs through `npx`.
Run from the repository root in PowerShell:

```powershell
.\scripts\local-windows.ps1 setup   # once: secrets in infrastructure/compose/.env, containers, migrations, reference data, packages
.\scripts\local-windows.ps1 api     # terminal 1 — API on http://localhost:8000
.\scripts\local-windows.ps1 web     # terminal 2 — web on http://localhost:3000
.\scripts\local-windows.ps1 staff   # once, with api + web running — makes valuer.test / analyst.test valuation officers
.\scripts\local-windows.ps1 up      # later sessions: start the containers again (then api + web)
.\scripts\local-windows.ps1 stop    # stop the containers; data is kept
.\scripts\local-windows.ps1 e2e     # every Web E2E test as CI runs them, on its own database (stop api and web first)
```

Sign in with the dev users (`noy.test` customer, `admin.test` / `admin2.test` platform admins, `valuer.test` /
`analyst.test` valuation officers); `setup` prints their local password (`PROPTECH_DEV_USER_PASSWORD` in `.env`).

## Verified quickstart (local, WSL2 + Podman)

```bash
# infra (rootless podman; postgres listens on 5433)
cd infrastructure/compose && cp .env.example .env  # set real values
podman-compose up -d

# migrations
cd ../../database && uv sync --frozen
DATABASE_URL="postgresql+psycopg://proptech:<pw>@localhost:5433/proptech" \
  uv run alembic -c migrations/alembic.ini upgrade head

# tests (golden valuation vectors + guards + governance contracts)
cd ../apps/api && uv sync --frozen --group dev && uv run pytest
```

### Clients (Node 22, pnpm 10)

```bash
pnpm install --frozen-lockfile
pnpm gen:api                       # regenerate TS types from contracts/openapi/openapi.json
pnpm -r typecheck && pnpm -r test

# web — proxies /api/v1 to the API (default http://localhost:8000)
cd apps/web && API_ORIGIN=http://localhost:8000 pnpm dev        # http://localhost:3000

# mobile — needs Android Studio / Xcode (MapLibre is a native module, not Expo Go)
cd apps/mobile && EXPO_PUBLIC_API_URL=http://10.0.2.2:8000 pnpm android   # or: pnpm ios
```

Sign-in (OIDC, [ADR-0001](docs/adr/ADR-0001-identity-oidc.md)) — local Keycloak with the dev realm:

```bash
cd infrastructure/compose && podman-compose up -d keycloak     # http://localhost:8080 (realm: proptech)
# API:   OIDC_ISSUER=http://localhost:8080/realms/proptech OIDC_AUDIENCE=proptech-api
# web:   OIDC_ISSUER=… OIDC_CLIENT_ID=proptech-web OIDC_CLIENT_SECRET=$PROPTECH_WEB_CLIENT_SECRET \
#        APP_BASE_URL=http://localhost:3000 SESSION_SECRET=$(openssl rand -base64 32)
# mobile: defaults to localhost; on Android emulator: adb reverse tcp:8000 tcp:8000 && adb reverse tcp:8080 tcp:8080
```

Load reference data once (provinces + districts; see `docs/research/lao-admin-boundaries-and-osm.md`):

```bash
cd apps/api && DATABASE_URL=... uv run python -m proptech_api.reference.load admin \
  ../../database/seed/geo/lao-provinces.json ../../database/seed/geo/lao-districts-ngd-2019.geojson
```

Phone notifications (WP-0026) are **switched off** until a push credential exists:

```bash
# mobile build: the EAS project id makes the "Notify me on this phone" toggle appear
EXPO_PUBLIC_EAS_PROJECT_ID=<eas project id> pnpm android
# worker: delivers outbox notifications; without both variables it exits and touches nothing
cd apps/api && PUSH_PROVIDER=expo EXPO_ACCESS_TOKEN=<secret> DATABASE_URL=... \
  uv run python -m proptech_api.notifications.dispatch          # --once for a single pass
```

Contact page messages (WP-0056, WP-0058):

```bash
# daily job: deletes messages past their 12-month retention (the Contact page promises this)
cd apps/api && DATABASE_URL=... uv run python -m proptech_api.contact.purge
```

- The contact endpoint limits each network source to 5 messages an hour (WP-0113). The source is the
  socket peer unless that peer is listed in `TRUSTED_PROXIES` (comma-separated addresses or CIDRs);
  only then is `X-Forwarded-For` read, right to left, past the trusted hops. In production, list the
  edge proxy and the web server that calls the API (its `/api/v1` rewrite), and have the edge proxy
  append the client address (for example nginx `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for`).
  With nothing listed, every request through the web proxy counts as one source.

## Status

Stage 0 (bootstrap) in progress under the mandate; a ratified technology freeze
([TF-001](docs/technology-freeze.md), approved with conditions) and a verified
valuation-engine slice with golden vectors run ahead of the formal stage ladder.
See the [stage state](docs/governance/stage-state.md) for the honest picture.
