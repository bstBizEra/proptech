# Greenfield or existing repository decision

> BPP-G0-001 | v1.0.0-rc.2 | Proposed admission supplement; unsigned. No runtime evidence.

Choose exactly one path with operator signature. Existing repository: preserve history, inspect current architecture, create a scoped worktree only after approval. Do not overwrite AGENTS or migrate live data. Greenfield: approve repository name, owner, private visibility, license, framework versions, package manager, branch protection and initial commit. Proposed layout: apps/web, packages/domain, packages/contracts, db/migrations, tests, docs, infra. Confirm modular monolith and PostgreSQL/PostGIS; decide OIDC and object storage separately. Establish synthetic fixtures, secret exclusions and CI before admitting feature tasks. No repository creation or dependency installation has occurred. Record chosen path, approved ADRs and initial SHA.
