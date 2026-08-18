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
| `apps/api` | FastAPI domain API — includes the R1 deterministic valuation engine |
| `contracts/` | Machine-readable contracts: governance schemas, valuation golden vectors |
| `database/` | Alembic migrations (11 logical schemas, PostGIS) |
| `infrastructure/compose` | Local stack (Podman): PostGIS 17/3.6, Redis, MinIO, OTel |
| `docs/` | Design inputs, technology freeze, governance records |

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

## Status

Stage 0 (bootstrap) in progress under the mandate; a ratified technology freeze
([TF-001](docs/technology-freeze.md), approved with conditions) and a verified
valuation-engine slice with golden vectors run ahead of the formal stage ladder.
See the [stage state](docs/governance/stage-state.md) for the honest picture.
