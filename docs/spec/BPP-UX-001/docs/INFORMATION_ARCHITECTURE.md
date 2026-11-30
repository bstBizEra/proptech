# 03 — Information architecture

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## Route hierarchy (frontend proposals, not API contracts)
```text
/                         Public landing
/services                 Service catalog
/sign-in                  OIDC redirect
/onboarding               Workspace bootstrap
/w/{workspaceId}/         Workspace dashboard
  properties              List/map
  properties/new          Wizard
  properties/{id}         Property 360
    geometry               GIS editor
    documents              Evidence center
    tax                    Tax ledger
    sharing                Share builder
  map                      Scoped map
  directory                Administrative reference
  settings/members         Member management
  settings/governance      Policy and contribution workflow
  settings/audit           Safe audit history
/p/{token}                 Published projection (no private shell)
```
Navigation groups: Overview, Properties, Map, Administration (directory), Workspace settings (members), Governance (policy/audit). Property tabs: Overview, Location, Buildings, Evidence, Tax, Price observations (P1), Sharing, History. Render only capability-eligible links; direct routes must independently authorize. No workspace name or ID from foreign membership in error screens. Breadcrumbs use authorized names only. Switcher always visible in private shell, never on public token page. Future valuation/finance/market/intelligence modules remain absent until entitlements and contracts exist.

## Navigation behaviors
Deep links resolve workspace first; invalid membership returns generic unavailable; no fallback into a different tenant. Back/forward must not restore stale sensitive content. Search filters scoped before result totals. Browser titles and telemetry exclude owner PII, tokens and raw deed numbers. Preserve locale across workspaces; clear tenant cache, cancel in-flight queries, confirm unsaved draft before switching. No cross-tenant search. Acceptance: UX-Q04, T01–T03, S19.
