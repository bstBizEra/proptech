# 12 — Public and private property profile

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## UX09 / UX10
Share builder: choose audience → field allowlist → geographic precision → expiry/recipients → server-generated preview → independent approval where required → publish → copy link/export. Default deny; owner identity, deed originals, exact private geometry and contacts not exposed by default. Personal nonsensitive self-approval only hard allowlist; enterprise restricted actions require separate reviewer. Share draft uses POST /properties/{id}/shares; publish freezes snapshot, source changes do not mutate it. Revocation stops future online access, not already downloaded copies.

Public page: approved title, permitted media, general location, permitted area/price, approved map/navigation, source/status note, contact only if explicitly authorized. Private recipient challenge depends on unresolved audience/auth contract. Public projection only; no private workspace shell, raw asset URL, cross-tenant match or analytics identifier. Generic unavailable state for expired/revoked/mismatch; no existence leak. Token excluded from analytics/logs and referrer; restricted response no-store.

| Action | Permission |
|---|---|
| Draft | share.draft |
| Publish | share.publish plus approval and policy |
| Revoke | share.revoke |
| Export | export.pdf plus approved snapshot/current policy |

Preview must equal server projection (client toggles cannot grant disclosure). Approval request, share list, preview and recipient challenge endpoints pending. Acceptance T08–T10,S20,S24,UX-Q06/Q10.
