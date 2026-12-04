# BizProp+ greenfield scaffold (historical)

Example aligned to bprop 8e07bbe (bstBizEra/proptech main, 8e07bbea4202c06413e84ff8841d44440a71ddac).

This scaffold is the rc.8 greenfield proposal. The repository `bstBizEra/proptech` already exists and is the
source of truth: exact versions, `pnpm-lock.yaml`, `apps/api/uv.lock`, Alembic migrations and an active CI.
Do not copy this scaffold into the repository. See `../GAP_ANALYSIS.md` and `../AS_BUILT_DECISIONS.md`.

Files aligned to the repository in rc.10, as examples only:

- `config/*.env.example`: the environment names each service reads, with the file that reads each one.
- `infra/.env.example`, `infra/compose.yaml`: copies of `infrastructure/compose/` (run them there, not here).
- `package.proposed.json`, `tsconfig.proposed.json`, `ci/verify-proposal.yml`: the repository's package
  manager, TypeScript options and SHA-pinned actions.

Everything else here (contracts, proposed SQL, app stubs, policies) is unchanged rc.8 text; decision N-1 covers its future.
