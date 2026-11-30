# Developer Environment

> INIT-03 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Repeatable local development

## Implementation procedure
Use synthetic data only. Inventory Node, package manager, Git, Docker, Python and psql with version commands. Record OS, CPU architecture, disk availability, ports, network and sandbox constraints. Choose a supported Node LTS compatible with selected Next.js and tooling at G0. Pin exact package versions, container digests and lockfile; use frozen installs in CI after lockfile approval. Do not globally install packages or alter machine settings. Use independent Compose projects and local secret stores.
Example discovery commands: `node --version`, `npm --version`, `git --version`, `docker version`, `docker compose version`, `python --version`, `psql --version`. Missing tools are blockers, not passes.

## Acceptance and evidence
Record versions and installation provenance; no production endpoints or credentials.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
