# 05 — Screen registry and acceptance

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## Screen registry and authority matrix
UX01–UX12 retain baseline IDs; UX13–UX17 are additive. Permissions listed are action-specific requirements, not an AND gate for all read-only viewers. A screen is visible only when an applicable server-derived capability exists; every operation rechecks scope, field, entitlement, state and explicit denies.

| ID | Screen | Route | Permission/action requirements | SDD API (prefix /v1) | Journey | Tests |
|---|---|---|---|---|---|---|
| UX01 | Sign in / onboarding | /onboarding | membership.read; workspace.create | GET /me/workspaces; POST /workspaces | J01 | T01,T03 |
| UX02 | Dashboard | /w/{w}/ | property.read | GET /properties (scoped); aggregate API pending | J01 | T01,T02 |
| UX03 | Property list/map | /w/{w}/properties | property.read | GET /properties | J02 | T02 |
| UX04 | Create property | /w/{w}/properties/new | property.create; property.edit; geometry.edit; document.upload (each step) | POST /properties; PATCH /properties/{id}; PUT /properties/{id}/geometry | J02 | T04,T05,T06 |
| UX05 | Property 360 | /w/{w}/properties/{id} | property.read; per-tab action grants | GET /properties/{id}; PATCH /properties/{id}; POST /properties/{id}/archive | J02 | T02,T05 |
| UX06 | Document center | /w/{w}/properties/{id}/documents | property.read; document.upload; document.original.read; document.review (separate) | POST /properties/{id}/documents; POST /documents/{id}/versions; GET /documents/{id}/versions/{version}/download; POST /documents/{id}/fields/review | J04 | T07 |
| UX07 | GIS editor | /w/{w}/properties/{id}/geometry | property.read; geometry.edit; poi.edit; reference.read | PUT /properties/{id}/geometry; GET /pois; POST /pois; GET /offices | J03 | T04,T13,S22 |
| UX08 | Tax ledger | /w/{w}/properties/{id}/tax | tax.read; tax.entry.record; tax.entry.approve (separate) | GET/POST /properties/{id}/tax-obligations; POST /tax-obligations/{id}/entries; POST /tax-entries/{id}/accept | J05 | T11,T12,S23 |
| UX09 | Share builder | /w/{w}/properties/{id}/sharing | share.draft; share.publish; share.revoke; export.pdf (separate) | POST /properties/{id}/shares; POST /shares/{id}/publish; POST /shares/{id}/revoke; POST /shares/{id}/exports; GET /exports/{id} | J06 | T08,T09,T10,S24 |
| UX10 | Public property | /p/{token} | public projection; recipient/audience policy | GET /public/shares/{token} | J07 | T10,S20 |
| UX11 | Members and roles | /w/{w}/settings/members | membership.manage; roles.manage | POST /workspaces/{id}/invitations; role/revoke APIs pending | J08 | T01,T03,S19 |
| UX12 | Governance and audit | /w/{w}/settings/governance | policy.draft; policy.approve; contribution.request; contribution.withdraw; audit.read (separate) | POST /governance/policies; POST /governance/policies/{id}/approve; POST /governance/contributions; POST /governance/contributions/{id}/withdraw; GET /audit-events | J09,J10 | T14–T16,S21,S24 |
| UX13 | Public landing | / | public marketing only | static content | J01 | UX-Q03 |
| UX14 | Administrative directory | /w/{w}/directory | reference.read | GET /admin-units; GET /offices | J03 | UX-Q07 |
| UX15 | Mobile survey | /w/{w}/properties/{id}/survey | property.read; property.edit; geometry.edit; poi.edit; document.upload (separate) | existing property, geometry, POI and upload routes | J03,J04 | T04,T07 |
| UX16 | Export jobs | /w/{w}/exports/{id} | export.pdf; current policy | GET /exports/{id} | J06 | T08,T10 |
| UX17 | Price observations (P1) | /w/{w}/properties/{id}/prices | price.observe; property.read | POST /properties/{id}/price-observations; read contract pending | J02 | UX-Q08 |

## Role authority source
The matrix below is copied from SDD-09; A baseline candidate, S assigned-resource, G separately granted, P published projection; all require server enforcement. No UI expansion of roles. Membership bootstrap/reference permissions are not specified by this matrix and need G1 approval.

| Action | Owner/Admin | Manager | Surveyor | Document officer | Tax officer | Publisher | Reviewer | Data steward | Auditor | Visitor |
|---|---|---|---|---|---|---|---|---|---|---|
| `membership.manage` | A | - | - | - | - | - | - | - | - | - |
| `roles.manage` | A | - | - | - | - | - | - | - | - | - |
| `property.read` | A | A | S | S | S | S | S | S | S | P |
| `property.create` | A | A | S | - | - | - | - | - | - | - |
| `property.edit` | A | A | S | - | - | - | - | - | - | - |
| `property.archive` | A | G | - | - | - | - | - | - | - | - |
| `geometry.edit` | A | A | S | - | - | - | - | - | - | - |
| `poi.edit` | A | A | S | - | - | - | - | - | - | - |
| `document.upload` | G | G | S | S | - | - | - | - | - | - |
| `document.original.read` | G | G | - | G | - | - | G | - | G | - |
| `document.review` | G | - | - | G | - | - | G | - | - | - |
| `tax.read` | G | G | - | - | S | - | S | - | S | - |
| `tax.entry.record` | G | G | - | - | S | - | - | - | - | - |
| `tax.entry.approve` | G | - | - | - | - | - | G | - | - | - |
| `price.observe` | A | A | S | - | - | - | - | - | - | - |
| `share.draft` | A | A | - | - | - | S | - | - | - | - |
| `share.publish` | G | - | - | - | - | G | G | - | - | - |
| `share.revoke` | G | G | - | - | - | G | - | - | - | - |
| `export.pdf` | G | G | - | - | - | G | - | - | - | - |
| `policy.draft` | G | - | - | - | - | - | - | G | - | - |
| `policy.approve` | G | - | - | - | - | - | G | - | - | - |
| `contribution.request` | G | - | - | - | - | - | - | G | - | - |
| `contribution.withdraw` | G | - | - | - | - | - | - | G | - | - |
| `audit.read` | G | - | - | - | - | - | G | G | S | - |


## UX acceptance additions
| ID | Requirement | Verification |
|---|---|---|
| UX-Q01 | Keyboard access, focus restore, accessible names, error announcement | keyboard and assistive technology manual test |
| UX-Q02 | Contrast AA target, text zoom 200%, no clipped Lao text | automated contrast and manual viewport review |
| UX-Q03 | 360–1920px layouts; no page overflow; reduced motion | screenshot and interaction review |
| UX-Q04 | Tenant switch clears cached data, filters, pending requests and stale responses | two synthetic tenants, delayed response race |
| UX-Q05 | 409/428 edit conflict and 422 field errors never claim success | mocked API and integration test |
| UX-Q06 | Publication preview equals server projection, no unauthorized original image | compare approved fields and PDF extraction T08 |
| UX-Q07 | Reference office provenance and unverified label; no implied official status | fixture with outdated and unknown source |
| UX-Q08 | Owner price distinct from formal value; decimal/currency preserved | LAK/USD fixture and no FX without source |
| UX-Q09 | Network failure retains safe draft only; no sensitive browser cache | storage inspection and offline test |
| UX-Q10 | Public token excluded from telemetry/referrer and revoked URL denied | network/log inspection, T10/S20 |
| UX-Q11 | Policy training separate from analytics; no self-approval | S19/S21 |
| UX-Q12 | Lao PDF text selectable, QR valid and access revoked online | Lao device and scanner test T18 |
All tests proposed, not executed. P0 failures block pilot. Record build, device, locale, fixture, expected/actual and evidence.
