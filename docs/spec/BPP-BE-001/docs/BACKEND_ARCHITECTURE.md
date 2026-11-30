# BE-01 — Backend architecture

> BPP-BE-001 | v1.0.0-rc.5 | Candidate, not approved or runtime verified.

## Topology and scope
A TypeScript modular monolith is proposed, not a framework selection. Web BFF calls authenticated API; API invokes application commands/queries; domain owns invariants; repositories use PostgreSQL/PostGIS; worker runs as separately provisioned process of same codebase. Object storage, OIDC and scanner are ports. No direct browser DB access. Future valuation, finance, market and AI modules consume approved references/events only.
```mermaid
flowchart TD
 BFF --> HTTP --> Auth --> Application --> Domain --> Repositories --> PG[(PostGIS)]
 Application --> AuditOutbox --> PG
 PG --> Worker --> Adapters
 Worker --> Governance --> Projection
```
## Admission
G0 determines actual framework, package manager, database driver and deployment topology. Preserve 78 operations and 85 task IDs; no new endpoint is authorized. Run synthetic tests only. Public, restricted and unapproved routes fail closed. Separate process identities; no implicit platform override. Independent architecture/security review before admission.
