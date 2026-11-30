# Agent Workspace Setup

> INIT-12 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Agent admission and Git isolation

## Implementation procedure
Record authorized task, actor, base SHA, branch, writable paths, network/tool allowlist, lease and reviewer. Inspect `git status --porcelain` and `git worktree list` before creating a new branch/worktree. Proposed command: `git worktree add -b feat/bpp-m01-01 ../bpp-wt-m01-01 <approved-base-sha>`; execute only with approval and absent target. No force push, reset, shared ref edits or global settings.
Coordinator owns task state. Agent runner identity and OS sandbox must be independently tested; prompt restrictions alone insufficient. Submit TDD evidence and handoff; reviewer distinct from author. Preserve all prior instructions.

## Acceptance and evidence
Worktree isolation, no unauthorized edits, task lease and independent review evidence.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
