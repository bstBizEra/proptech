# Repository discovery worksheet

> BPP-G0-001 | v1.0.0-rc.2 | Proposed admission supplement; unsigned. No runtime evidence.

Record repository URL/path: ___; operator: ___; date UTC: ___; base SHA: ___; environment: ___.

Run read-only commands in authorized checkout (examples, not executed):
```sh
git rev-parse --show-toplevel
git status --short
git branch --show-current
git rev-parse HEAD
git worktree list --porcelain
```
Inspect README, AGENTS, lockfiles, CI and migration history. Record toolchain versions, actual build/lint/test commands, route inventory, auth issuer/audience (no secrets), database roles, storage, scanner, GIS licensing, and inherited defects. Redact URLs containing credentials. Never dump environment variables. Record whether baseline test execution is authorized; use a disposable environment. For each item capture evidence path, SHA, owner, result (pass/fail/not_run/not_applicable with rationale). Stop on unexpected dirty files, wrong repo or missing authority.
