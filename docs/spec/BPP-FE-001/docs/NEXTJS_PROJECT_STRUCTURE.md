# FE-02 — Next.js project structure

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Proposed monorepo layout (adapt after G0)
```text
apps/web/
  app/(public)/
  app/(identity)/
  app/(workspace)/w/[w]/
  app/auth/callback/route.ts
  app/api/bff/[operation]/route.ts
  features/{identity,workspace,property,documents,gis,tax,sharing,governance,audit}/
  components/{ui,layout,feedback}/
  lib/server/{session,authorization,api}/
  lib/client/{queries,forms}/
  locales/{lo,en}/
  styles/tokens.css
packages/contracts/   # generated from approved OpenAPI only
packages/design-tokens/
 tests/{unit,contract,e2e}/
```
Server-only modules must be guarded against client import; public environment configuration contains no secrets. Feature components import public contracts and shared UI, never another feature's private stores. No direct database or storage admin SDK in web client. Prefer strict TS, no implicit any, exhaustive discriminated unions. Discover package manager and test commands; do not scaffold or install dependencies before approval. Configuration examples are inert proposals.

## Acceptance FE-A02
Import boundary tests reject server code in client bundle; typecheck detects invalid request types. Verify actual Next.js version and caching semantics before approval.
