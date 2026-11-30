# BE-02 — Backend project structure

> BPP-BE-001 | v1.0.0-rc.5 | Candidate, not approved or runtime verified.

Proposed monorepo paths (not scaffolded):
```
apps/api/src/{http,middleware,composition}
apps/worker/src/{dispatch,handlers}
packages/domain/src/modules/M01..M17/{domain,application,ports}
packages/persistence/src/{repositories,transactions,spatial}
packages/contracts/{openapi,schemas,events}
packages/adapters/{oidc,storage,scanner,pdf,telemetry}
db/migrations/
tests/{unit,contract,integration,security,e2e}
```
Domain imports no HTTP, database, framework or adapter code. Application imports its domain and public ports; composition root injects implementations. Repositories are infrastructure, not exposed to other modules. Shared kernel limited to IDs, money, clocks, errors and context types. Enforce import boundaries with repository-native lint rules; no cyclic imports. Framework, ORM and worker library selection at G0. No secrets in browser or source control. Verify compile, import-boundary and dependency graph checks before merge.
