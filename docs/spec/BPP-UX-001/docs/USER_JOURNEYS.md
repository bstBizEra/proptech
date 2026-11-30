# 04 — Golden user journeys

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

| ID | Actor and precondition | Happy path | Alternatives / recovery | Evidence |
|---|---|---|---|---|
| J01 | Authenticated user, no workspace | UX01 sign in → select/create → UX02 | invite pending/expired; missing bootstrap API; revoked membership returns chooser | T01,T03 |
| J02 | Owner/manager with create scope | UX03 → UX04 basics → location → buildings → evidence → review → UX05 | save server draft; missing area stays unknown; stale update conflict; no activation until endpoint resolved | T04,T05,T06 |
| J03 | Surveyor assigned property | UX05 → UX07 pin → polygon → POI → source/accuracy → save | no GPS permission manual pin; invalid polygon correction; weak network no false save | T04,T13,S22 |
| J04 | Upload grant | UX06 choose category → upload slot → quarantine → scan → authorized review | size/type reject; expired URL reinitiate; infected no preview; original separately gated | T07 |
| J05 | Tax officer and independent reviewer | UX08 obligation → record receipt/payment → pending → reviewer accepts → balance | duplicate request same key; currency mismatch; reject unsupported reversals; no official tax determination | T11,T12,S23 |
| J06 | Publisher with grant | UX09 audience → allowed fields → precision → preview → independent approval/publish → export | unsafe fields blocked; approval pending; old snapshot remains; revoke | T08,T09,T10,S24 |
| J07 | Public visitor/private recipient | UX10 resolve token → approved snapshot → allowed directions | expired/revoked/mismatch generic unavailable; no original link | T10,S20 |
| J08 | Admin | UX11 invite → scoped grant → member accepts → revoke | role ceiling deny; invitations endpoint gaps; no position-derived grants | T01,T03,S19 |
| J09 | Steward and reviewer | UX12 draft policy → independent approve → request contribution → lineage → withdrawal | no rights deny; analytics does not authorize training; withdrawal impact pending | T14–T16,S21 |
| J10 | Auditor scoped | UX12 audit list → filter by event/resource/date → safe detail | no raw originals without separate grant; no audit edits | S24 |

```mermaid
flowchart LR
 A[Sign in] --> B[Choose workspace]
 B --> C[Property list]
 C --> D[Create draft]
 D --> E[Location and buildings]
 E --> F[Evidence]
 F --> G[Property 360]
 G --> H[Share preview]
 H --> I{Authorized approval}
 I -->|Yes| J[Published snapshot]
 I -->|No| H
 J --> K[PDF and QR]
 J --> L[Revoke online access]
```
Every mutation has pending, success, validation, permission and network states; success only after server acknowledgment. Never replay non-idempotent commands blindly. Use request ID for support and preserve only authorized non-sensitive draft fields.
