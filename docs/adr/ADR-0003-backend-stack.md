# ADR-0003 — Backend stack: Python, FastAPI, Pydantic, SQLAlchemy, Alembic, PostgreSQL + PostGIS

**Status:** PROPOSED. It records decisions already taken and decides nothing new; the
operator's merge of the pull request accepts it.
**Date:** 2026-12-01 · **WP:** WP-0105 (the stack item of WP-0006's planned ADR set) ·
**Records:** TF-001 §2 (`docs/technology-freeze.md`, ratified 2026-08-19) and operator
decision B-1 of 2026-12-01 (`docs/backlog/BPP-BE-001-gap-analysis.md`) · **Answers:** gap
I-5 of `docs/backlog/BPP-INIT-001-gap-analysis.md`.

## Context

The backend stack is frozen in one place only: six rows of the TF-001 §2 table with a
one-line purpose each, plus short rationale paragraphs for PostgreSQL, PostGIS and FastAPI.
No ADR records it, so twice it had to be rebuilt from the freeze and the code:

- **BPP-BE-001** proposed a TypeScript backend (BE-01, BE-D01). The operator kept
  Python/FastAPI (decision B-1, 2026-12-01) and read the package as language-neutral
  guidance.
- **BPP-INIT-001 rc.8** listed the backend framework as an open decision. The rc.9 as-built
  alignment (WP-0095) found it decided in code and recorded the missing ADR as gap I-5.

ADR-0002 (2026-11-29) also confirmed in passing that Python + FastAPI stays.

## Decision

The backend is built on the following stack, as TF-001 §2 froze it and as the repository
runs it on this ADR's base commit:

| Layer | TF-001 §2 | In the repository |
|---|---|---|
| Language | Python | `apps/api/.python-version` and `database/.python-version`: 3.13; `requires-python = ">=3.12"` |
| API framework | Python + FastAPI | `apps/api/pyproject.toml`: `fastapi==0.163.2` with `starlette==1.10.0` (WP-0109; was 0.116.1 / 0.47.3), served by `uvicorn==0.54.0` |
| Validation | Pydantic | `pydantic==2.11.7` |
| ORM | SQLAlchemy 2.x | `sqlalchemy==2.0.43` (API and migrations), driver `psycopg[binary]==3.2.9` |
| Migrations | Alembic | `database/pyproject.toml`: `alembic==1.16.4`; migrations in `database/migrations/` |
| Database | PostgreSQL 17 | `postgis/postgis:17-3.6-alpine`, pinned by digest in `infrastructure/compose/docker-compose.yml` and `.github/workflows/ci.yml` |
| Geospatial | PostGIS 3.6 | same image |

The version-line rules of TF-001 §3 apply unchanged: exact Python package versions with
lockfile hashes (`uv.lock`), PostgreSQL major 17 with minor updates allowed, PostGIS line
3.6 with patch updates allowed.

The application is one modular monolith (TF-001 §1), with its modules under
`apps/api/src/proptech_api/`. A check of the boundaries between them is planned in WP-0101;
the modular-monolith ADR itself stays with WP-0006.

**Changing any part of this stack** goes through a `TECH_CHANGE_PROPOSAL` under TF-001
§18. A framework or runtime major upgrade is a "Major" change (architecture ballot);
replacing the database is a "System-of-record" change (executive architecture approval).
TF-001 §17 already forbids replacing PostgreSQL with a document database or storing parcel
geometry only as JSON without an approved ADR.

## Alternatives (reconstructed)

TF-001 records no alternatives for these rows, and none survive from 2026-08. The ones
below are reconstructed from what the repository shows; they are not a record of what was
weighed at the time.

- **TypeScript backend (BPP-BE-001 BE-01, BE-D01).** Rejected by operator decision B-1:
  the build and the freeze are Python, and a rewrite would reopen the freeze (R4) with no
  product gain.
- **One language across clients and API.** The clients are TypeScript (TF-001 §2 web row;
  TCP-0001, `docs/architecture/TCP-0001-client-platforms.md`, for Android and iOS). The
  shared contract between them and the API is the OpenAPI document and its generated
  client, not a shared language, so this does not require a TypeScript backend.
- **Database without PostGIS.** Ruled out by the domain: parcels are
  `geometry(MultiPolygon, 4326)` (TF-001 §6.3) and need spatial indexes and functions, and
  TF-001 §17 forbids geometry stored only as JSON.

## Consequences / open items

- This ADR does not edit TF-001. A freeze amendment that points at it can follow, as
  ADR-0002 noted for itself.
- **Not decided here** (they stay where they are):
  - Background processing: TF-001 §2 and §11 freeze "Python workers with PostgreSQL
    transactional outbox"; the worker and durable job table are WP-0098, the outbox ADR is
    in WP-0006.
  - Modular monolith, schema naming and valuation determinism ADRs: WP-0006.
  - Production deployment of the API (TF-001 §12). TF-001 §3 requires the exact Python
    minor version in the container image; there is no API container image yet, so today
    the pin is `.python-version` (3.13), with `requires-python` still allowing 3.12.
- Future upgrades within the version lines above (for example FastAPI or Pydantic minor
  releases) need no new ADR; they follow the TF-001 §18 "Patch" and "Minor" categories.
