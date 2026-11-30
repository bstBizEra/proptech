# BPP-UI-001 v1.0.0-rc.7 (imported reference)

**What this is:** the operator's BizProp+ detailed UI design and screen specifications, imported unchanged as a reference. It holds a visual design system and 19 screen documents for the 17 BPP-UX-001 screens, schematic wireframes (`wireframes/`), machine-readable assets (screen and component contracts, route, screen and component registries, an API mapping, permissions, state machines, an error catalog, draft Lao and English labels, a proposed `openapi.json`, the task registry) and, new in rc.7, a reconciliation with this repository at `main` `5199fb4` (`REPOSITORY_RECONCILIATION.md`, `assets/repo-reconciliation.json`, `assets/operation-reconciliation.csv`) with the script that built it (`tools/build_from_rc6.py`). Its own README says "No application implementation, deployment or approval."

**Standing in this repository:** a proposal (AGENTS.md §3, level 11). It does not override `DESIGN.md` or `PRODUCT.md` (the approved brand), ADR-0001, ADR-0002 (single-tenant pilot), TCP-0001, the PRD or the technology freeze. Its `assets/openapi.json` and operation IDs come from BPP-CONTRACT-001 rc.3 and are **proposed**; the contract the apps use is [`contracts/openapi/openapi.json`](../../../contracts/openapi/openapi.json). Nothing in the build reads these files. Conflicts are listed in [the gap analysis](../../backlog/BPP-UI-001-gap-analysis.md) (WP-0091).

**Do not edit these files.** Corrections and adaptations go in the gap analysis or in new documents, so this copy stays identical to the source.

## Provenance

- Source: `D:\Works\BizProp+\BizProp+ Platform\System Architecture Design\BizProp_BPP-UI-001_v1.0.0-rc.7\BPP-UI-001\` (the operator's workspace), built 2026-12-01 from rc.6 by the package's `tools/build_from_rc6.py`; its `MANIFEST.json` has SHA-256 `ca6a8c808df7e9923d216ef9afac71823295525bc4d38a3c999f6f985a72579e`, the hash the gap analysis cites.
- Imported: `MANIFEST.json` and the 66 files it lists outside `baseline/`, with the package's README as `PACKAGE-README.md` (renamed only, so this file can hold the provenance). All 66 match the SHA-256 recorded in `MANIFEST.json`, checked on the committed bytes.
- `assets/task-registry.csv` is byte-identical to [`../BPP-FE-001/assets/task-registry.csv`](../BPP-FE-001/assets/task-registry.csv).
- Not imported: `baseline/` (eleven archives and the development spec). SDD-001, UX-001, ENG-001 and FE-001 rc.4 are already in `docs/spec/`; the others (BASE-001 rc.1, BE-001 rc.5, CONTRACT-001 rc.3, G0-001 rc.2, MOD-001, OPS-001, the Phase 1 package, the development spec) are imported or compared by their own Work Packages.
- Imported 2026-12-01 by Claude (Motor Agent) under WP-0092, at the operator's instruction.
