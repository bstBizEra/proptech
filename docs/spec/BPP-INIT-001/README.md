# BPP-INIT-001 v1.0.0-rc.10 (imported reference)

**What this is:** the operator's BizProp+ repository bootstrap package, imported unchanged as a reference. rc.8 was a proposal for starting a repository from nothing: 16 bootstrap documents (INIT-01 to INIT-16), 12 open decisions, inert templates under `scaffold/` and a copy-only `scripts/initialize.py`. rc.9 kept every rc.8 file and added `AS_BUILT_DECISIONS.md` (each open decision matched to this repository at `58a0e3d`) and `GAP_ANALYSIS.md` (the proposal compared with this repository, part by part).

rc.10 re-checks rc.9 against `main` `8e07bbe` (`8e07bbea4202c06413e84ff8841d44440a71ddac`): `GAP_ANALYSIS.md` and `AS_BUILT_DECISIONS.md` gain an rc.10 re-check of all 44 rows; 13 example files under `scaffold/` and `reference/ops/` are rewritten to mirror this repository's real files and variable names at that commit (`scaffold/config/mobile.env.example` is new); `GAP_DISPOSITION.md` lists 37 gaps (13 fixed by those rewrites, 24 open); `OPEN_DECISIONS.md` adds package decisions N-1 to N-8; `CHANGELOG.md` and `tools/` (the build script and its input) are new. The package's N-1 to N-8 are not the N-1 and N-2 of [the gap analysis](../../backlog/BPP-INIT-001-gap-analysis.md); the two lists share prefixes only.

**Standing in this repository:** a proposal (AGENTS.md §3, level 11). It does not override the technology freeze, ADR-0001, ADR-0002, TCP-0001 or the PRD. This repository is not greenfield: do not run `scripts/initialize.py` or follow the INIT-01 procedure here. Nothing in the build reads these files:

- `scaffold/` is a template tree. Its `AGENTS.md` is not an instruction file for this repository; [`/AGENTS.md`](../../../AGENTS.md) governs. Its `.gitignore` only affects paths inside `scaffold/`.
- `scaffold/packages/contracts/validation/*.json` are proposed schemas; the contract the apps use is [`contracts/openapi/openapi.json`](../../../contracts/openapi/openapi.json).
- `scaffold/db/` holds proposed SQL, not migrations; migrations are Alembic files in [`database/migrations/versions/`](../../../database/migrations/versions).
- `reference/ops/` (compose, `.env.example`, workflow), `scaffold/infra/` and `scaffold/ci/` are examples; the live ones are [`infrastructure/compose/`](../../../infrastructure/compose) and [`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml). GitHub runs workflows only from the root `.github/workflows/`. The rc.10 copies mirror the live files at `8e07bbe` and go stale when those files change; the live files win.
- `tools/build_rc10.py` and `tools/init-rc10.json` rebuild the package from rc.9 in the operator's workspace. Nothing in this repository runs them.

**Do not edit these files.** Corrections go in [the gap analysis](../../backlog/BPP-INIT-001-gap-analysis.md) or in new documents, so this copy stays identical to the source.

## Provenance

- Source: `D:\Works\BizProp+\BizProp+ Platform\System Architecture Design\BizProp_BPP-INIT-001_v1.0.0-rc.10\BPP-INIT-001\` (the operator's workspace), dated 2026-12-01, built from rc.9 by its `tools/build_rc10.py`. The operator's archive `BizProp_BPP-INIT-001_v1.0.0-rc.10.zip` has SHA-256 `3a137d59868f355fdbe0a06ae96acc12f881c57df1bfdfe98e23b75c5cc863a8`.
- Imported: all 160 files of the package; the package's README is stored as `PACKAGE-README.md` (renamed only, so this file can hold the provenance). Every file listed in `SHA256SUMS.txt` that is present matches its recorded hash, checked on the committed bytes; `SHA256SUMS.txt` does not list itself. Against the rc.9 copy: 5 files added, 19 changed, none removed.
- Not imported: the 14 baseline archives listed in `SHA256SUMS.txt`. The source package does not contain them either (see its `RESTORE_BASELINE.txt` one level up, not imported).
- `AS_BUILT_DECISIONS.md`, `GAP_ANALYSIS.md` and the rc.10 rewrites were written by the same runtime that imports them. The operator's review of this pull request is the independent check.
- rc.9 imported 2026-12-01 under WP-0095; replaced with rc.10 on 2026-12-01 under WP-0107. Both by Claude (Motor Agent), at the operator's instruction.
