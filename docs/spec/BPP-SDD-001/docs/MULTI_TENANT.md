# 07 — Multi-tenant design

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Workspace lifecycle
Personal, professional and enterprise workspaces share identity but have separate memberships, entitlements, data and policies. Create via trusted bootstrap transaction; owner membership and initial roles granted atomically; personal workspace count policy unresolved. Invite token random, hashed, expires, single use; verify intended recipient and approved role ceiling. Active → suspended/closed is proposed tenant lifecycle; suspension denies writes, export governed by policy. No hard-delete until retention and legal hold review.

## Isolation model
Every private row uses tenant-qualified PK/FK. Application derives tenant from validated membership; request header/path is selector only. Transaction-local context set after authorization; missing context denies; no session-level SET, no runtime owner or BYPASSRLS, no user-controlled SQL. Connection pool resets on release; workers use dedicated scoped roles. RLS fences tenant, not individual property or field permissions. Broker roles must be separately authenticated, never granted to generic web login. Global tenant and identity discovery is a restricted broker not implemented by baseline SQL. No shared cache keys without tenant, role/scope and policy version. Search indexes, file keys, background jobs and report exports enforce equivalent scope.

## Workspace switching
Validate target membership afresh; clear previous workspace UI caches, pending upload context and navigation; never mix dashboard aggregates; preserve independent drafts. Server rejects stale tenant-resource pair. Revocation invalidates membership cache, sessions where possible and queued jobs; proposed max cache TTL 60 seconds, sensitive writes recheck synchronously. Cross-tenant admin support uses separate audited break-glass path, time-bound approval, read-only by default.

## Acceptance
Run direct API, SQL and job tests for foreign ID, no context, revoked membership, pooled connection reuse, cross-tenant FK, nested includes, search counts and cache keys. Service credential rotation and restoration exercise mandatory. Workspace deactivation and data export require approved policy.
