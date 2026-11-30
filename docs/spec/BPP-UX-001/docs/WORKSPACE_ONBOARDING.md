# 07 — Workspace onboarding

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## UX01 / UX11
1. OIDC callback validates session; fetch GET /me/workspaces. Existing users see active membership cards, workspace type, role summaries sourced by server.
2. No membership: choose Personal, Professional or Enterprise; explain private separation. Workspace name required, locale and timezone proposed defaults. POST /workspaces with idempotency key; show actual success only on 201.
3. For enterprise, invite via POST /workspaces/{id}/invitations, choose proposed role and scope, expiry. Show grant ceiling warnings; invitation acceptance, listing, revoke and role management APIs unresolved.
4. Switch workspace: confirm dirty draft, cancel requests, remove tenant-specific query/storage state, reset route, fetch new capabilities. Never reuse last tenant fallback on denied membership.

| State | UI |
|---|---|
| Loading | neutral skeleton, no cached names |
| No workspace | create or await invitation |
| Revoked | generic no access, chooser |
| Duplicate command | resume returned workspace |
| Error | safe request ID and retry |

No position-based role automation. User may hold multiple roles; UI displays effective capabilities, with sensitivity grants shown separately. G1 must resolve capabilities endpoint, invite acceptance, revocation and bootstrap authorization. Acceptance T01–T03,S19,UX-Q04.
