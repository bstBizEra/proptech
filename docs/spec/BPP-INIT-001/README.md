# BPP-INIT-001 v1.0.0-rc.9 (imported reference)

**What this is:** the operator's BizProp+ repository bootstrap package, imported unchanged as a reference. rc.8 was a proposal for starting a repository from nothing: 16 bootstrap documents (INIT-01 to INIT-16), 12 open decisions, inert templates under `scaffold/` and a copy-only `scripts/initialize.py`. rc.9 keeps every rc.8 file and adds `AS_BUILT_DECISIONS.md` (each open decision matched to this repository at `58a0e3d`) and `GAP_ANALYSIS.md` (the proposal compared with this repository, part by part).

**Standing in this repository:** a proposal (AGENTS.md §3, level 11). It does not override the technology freeze, ADR-0001, ADR-0002, TCP-0001 or the PRD. This repository is not greenfield: do not run `scripts/initialize.py` or follow the INIT-01 procedure here. Nothing in the build reads these files:

- `scaffold/` is a template tree. Its `AGENTS.md` is not an instruction file for this repository; [`/AGENTS.md`](../../../AGENTS.md) governs. Its `.gitignore` only affects paths inside `scaffold/`.
- `scaffold/packages/contracts/validation/*.json` are proposed schemas; the contract the apps use is [`contracts/openapi/openapi.json`](../../../contracts/openapi/openapi.json).
- `scaffold/db/` holds proposed SQL, not migrations; migrations are Alembic files in [`database/migrations/versions/`](../../../database/migrations/versions).
- `reference/ops/` (compose, `.env.example`, workflow), `scaffold/infra/` and `scaffold/ci/` are examples; the live ones are [`infrastructure/compose/`](../../../infrastructure/compose) and [`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml). GitHub runs workflows only from the root `.github/workflows/`.

**Do not edit these files.** Corrections go in [the gap analysis](../../backlog/BPP-INIT-001-gap-analysis.md) or in new documents, so this copy stays identical to the source.

## Provenance

- Source: `D:\Works\BizProp+\BizProp+ Platform\System Architecture Design\BizProp_BPP-INIT-001_v1.0.0-rc.9\BPP-INIT-001\` (the operator's workspace), dated 2026-12-01. It was built from `BizProp_BPP-INIT-001_v1.0.0-rc.8_Bootstrap`, which sits unchanged beside it; `MANIFEST.json` records the SHA-256 of rc.8's `SHA256SUMS.txt`.
- Imported: all 155 files of the package; the package's README is stored as `PACKAGE-README.md` (renamed only, so this file can hold the provenance). Every file listed in `SHA256SUMS.txt` that is present matches its recorded hash, checked on the committed bytes; `SHA256SUMS.txt` does not list itself.
- Not imported: the 14 baseline archives listed in `SHA256SUMS.txt`. The source package does not contain them either (see its `RESTORE_BASELINE.txt` one level up, not imported).
- `AS_BUILT_DECISIONS.md` and `GAP_ANALYSIS.md` were written by the same runtime that imports them. The operator's review of this pull request is the independent check.
- Imported 2026-12-01 by Claude (Motor Agent) under WP-0095, at the operator's instruction.
