# FE-05 — Workspace context and isolation

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Context contract
Server derives subject from session, validates URL workspace against SDD_01 membership and current GAP_01 capabilities. Tenant header X-Workspace-ID is derived server-side after membership check; resource parent validated by backend. Workspace name is never inferred from route ID. Workspace entitlements via GAP_43; unknown means unavailable. Per-request server cache disabled; client query keys include session generation, workspace ID, resource and normalized filters. No tenant data in global store, shared CDN, service worker, localStorage or URL query.

## Switch algorithm
On switch request: confirm unsaved edits; increment context generation; abort requests/polling/uploads; remove old query cache and optimistic state; clear form, map and object URLs; server validate membership; mount fresh workspace subtree keyed by new generation; fetch capabilities and authorized data. If denied, show unavailable without rendering new tenant; restore previous only via fresh authorization. Response handlers compare captured generation before state update. Aborting fetch does not undo committed writes: reconcile by idempotency within original authorized context, never retry into next tenant.

## Acceptance FE-A05
Two-tenant delayed response test; browser back/forward and multi-tab logout; revoke old membership while switching; prove no cached names, geometry, counts or files leak. Map UX-Q04/T01–T03/S19.
