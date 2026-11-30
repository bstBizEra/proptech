# FE-10 — State management

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Ownership
Server state: scoped query cache, keyed by identity generation and tenant. URL state: safe filters, cursor only where non-sensitive, no deed/owner/token data. Local component state: modal, draft and map viewport; no persisted private fields. Session and capability state server-derived; never authoritatively stored client-side. Candidate TanStack Query or equivalent only after G0 compatibility. SSR dehydration contains authorized minimal DTOs only; no shared global cache on server.

## Mutation policy
Forms keep original resource version and dirty fields; submit once, display pending and request ID; reconcile server response then invalidate specific scoped queries. No optimistic updates for financial entries, approvals, grants, publication or governance. 409/428 retains draft in memory and presents server refresh/diff only for authorized fields. On unmount abort polling and discard stale generation. Polling export and document statuses uses bounded backoff and terminal stop; no cross-tenant background jobs.

## Acceptance FE-A10
Simulate timeout after commit, concurrent edit, repeated click, delayed read after switch and logout. Assert stable idempotency key and no cross-tenant query cache reuse. No actual library selected.
