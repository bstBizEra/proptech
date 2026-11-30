# Repository Bootstrap

> INIT-01 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
G0 repository discovery and admission

## Implementation procedure
1. Identify authorized repository root or obtain explicit greenfield approval. Record origin with credentials removed, HEAD SHA, branch, worktree list and porcelain status. Never overwrite an existing checkout.
2. Inspect local AGENTS instructions, dependency manifests, migration history and CI. Record existing test commands and failures.
3. In greenfield mode preview `python scripts/initialize.py <new-directory>` from this package; after authorization add `--apply`. This copies files only. Review diff and resolve dependencies before renaming proposed manifests. Initialize Git only with operator permission.
4. Record base SHA and independent admission; do not activate providers or business routes.

## Acceptance and evidence
Copy refuses existing destination; no network or Git changes; G0 evidence signed independently.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
