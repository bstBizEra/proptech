# BPP-FE-001 v1.0.0-rc.4 (imported reference)

**What this is:** the operator's BizProp+ frontend implementation architecture, imported unchanged as a reference. It holds 16 specifications (structure, routing, authentication, authorization, API client, workspace context, state, components, tokens, uploads, forms, GIS, localization, performance, tests), machine-readable assets (route, component, screen and permission registries, an endpoint-to-UI matrix, an API mapping, state machines, an error catalog, a proposed `openapi.json`, the task registry) and inert config examples. Its own README calls it a "Candidate frontend implementation architecture" with "all live routes … disabled pending G0", and says no application code or dependencies were installed.

**Standing in this repository:** a proposal (AGENTS.md §3, level 11). It does not override `DESIGN.md`, ADR-0001 (OIDC through a web BFF), ADR-0002 (single-tenant pilot), the PRD or the technology freeze. Its `assets/openapi.json` is a **proposed** contract; the contract the apps use is [`contracts/openapi/openapi.json`](../../../contracts/openapi/openapi.json). Its `config/` files are examples only; nothing in the build reads them (the pnpm workspace covers `apps/*` and `packages/*`, and the API client generates from the repository contract by path). Conflicts are listed in [the gap analysis](../../backlog/BPP-FE-001-gap-analysis.md).

**Do not edit these files.** Corrections and adaptations go in the gap analysis or in new documents, so this copy stays identical to the source.

## Provenance

- Source: `D:\Works\BizProp+\BizProp+ Platform\System Architecture Design\BizProp_BPP-FE-001_v1.0.0-rc.4\BPP-FE-001\` (the operator's workspace), extracted from `BizProp_BPP-FE-001_v1.0.0-rc.4.zip`, SHA-256 `fea60ef0745d61202c0570ca5b5a70eb9c2237688a14b04329ca6843114c0159`, dated 2026-12-01.
- Imported: `MANIFEST.json`, the 16 documents, `OPEN_DECISIONS.md`, `STATIC_VALIDATION.md`, `assets/` (12 files), `config/` (5 files) and the package's README as `PACKAGE-README.md` (renamed only, so this file can hold the provenance). All 36 match the SHA-256 recorded in `MANIFEST.json`, checked on the committed bytes.
- `assets/task-registry.csv` is byte-identical to the ENG package's [`assets/task-registry.csv`](../BPP-ENG-001/assets/task-registry.csv), once that file is stored without line-ending conversion (this Work Package).
- Not imported: `baseline/` (ten archives). SDD-001, UX-001, ENG-001 and G0-001 are already imported (same SHA-256), and DEV-001 and the Phase 1 package have their own gap analysis. Not yet in this repository: BPP-BASE-001 rc.1, BPP-CONTRACT-001 rc.3 (`30940b15…d8711`), BPP-MOD-001 v0.4.0 and BPP-OPS-001 v0.6.0.
- Imported 2026-12-01 by Claude (Motor Agent) under WP-0087, at the operator's instruction.
