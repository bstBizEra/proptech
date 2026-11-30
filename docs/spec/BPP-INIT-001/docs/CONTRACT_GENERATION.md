# Contract Generation

> INIT-11 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Contract-first generation workflow

## Implementation procedure
Preserved rc.3 OpenAPI JSON/YAML and 52 standalone schemas in `packages/contracts`. Run `node scripts/check-contracts.mjs` from scaffold for static counts. Before generation validate OpenAPI 3.1 with a selected validator; resolve all refs and operation-specific field semantics, authorization, error and state contracts. Select generator and pin version; produce deterministic types into a separate generated directory, never overwrite source contracts. Review diff and compare method/path/operation IDs.
No generator runs automatically; generic or blocked operations remain disabled. Add schema parity and generated drift checks to CI.

## Acceptance and evidence
78 unique operations, 85 task IDs unchanged; full validator and generator output independently verified after G0.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
