# Repository reconciliation

> BPP-UI-001 | v1.0.0-rc.7 | Proposed, not approved. Compared with `bstBizEra/proptech` at `5199fb4` (2026-12-01). Nothing was run.

## Why
rc.6 designs 17 screens on `/w/{w}/...` routes and maps 78 operations from BPP-CONTRACT-001 rc.3 (`/v1/properties...`). The repository is a single-tenant pilot (ADR-0002) with flat routes and its own contract, `contracts/openapi/openapi.json` v0.11.0 (90 operations under `/api/v1`). This release records, for every screen and operation, what main already has. It changes no layout, control or wireframe.

## Screens
Status comes from BPP-FE-001 rc.5 and was re-checked on `5199fb4`: BUILT (own page), PARTLY (page covers part), PANEL (a component inside another page), CONFLICTS (main does it differently), MISSING.

| Screen | Status | Routes on main | Decisions |
| --- | --- | --- | --- |
| UX01 | PARTLY | `/auth/login`, `/profile` | F-1 |
| UX02 | MISSING | — | U-11 |
| UX03 | PARTLY | `/assets` | F-11 |
| UX04 | PARTLY | `/assets/new` | F-11 |
| UX05 | PARTLY | `/assets/{id}` | F-11 |
| UX06 | PANEL | `/assets/{id}` | D-5 |
| UX07 | PANEL | `/locate` | U-11 |
| UX08 | MISSING | — | U-11 |
| UX09 | MISSING | — | U-11, FE-D06 |
| UX10 | MISSING | — | FE-D06 |
| UX11 | CONFLICTS | `/organizations/{id}` | F-1, F-6 |
| UX12 | MISSING | — | U-11 |
| UX13 | BUILT | `/`, `/services`, `/about`, `/projects`, `/contact` | — |
| UX14 | PANEL | `/admin` | U-11 |
| UX15 | CONFLICTS | — | U-10 |
| UX16 | MISSING | — | FE-D16, U-11 |
| UX17 | CONFLICTS | `/valuer/market` | F-18 |

Built pages no screen names: `/account`, `/assets/requests`, `/invitations/accept`, `/notifications`, `/organizations`, `/valuations/{id}`, `/valuer`, `/valuer/cases/{id}`.

## Operations
| Relation | Count | Operations |
| --- | --- | --- |
| EXACT | 1 | GAP_02 |
| RENAMED | 14 | SDD_03, SDD_04, SDD_05, SDD_06, SDD_07, SDD_08, SDD_09, GAP_18, SDD_11, SDD_15, GAP_16, SDD_17, GAP_19, GAP_20 |
| PARTIAL | 9 | SDD_01, SDD_13, SDD_34, GAP_01, GAP_03, GAP_11, GAP_12, GAP_13, GAP_24 |
| CONFLICTS | 7 | SDD_02, SDD_18, SDD_29, GAP_34, GAP_08, GAP_09, GAP_35 |
| MISSING | 47 | SDD_10, GAP_21, SDD_12, SDD_14, SDD_16, SDD_19, SDD_20, SDD_21, GAP_26, SDD_22, SDD_23, GAP_30, SDD_24, SDD_25, SDD_26, SDD_27, SDD_28, SDD_30, GAP_36, SDD_31, SDD_32, GAP_37, SDD_33, GAP_04, GAP_05, GAP_06, GAP_07, GAP_10, GAP_14, GAP_15, GAP_17, GAP_22, GAP_23, GAP_25, GAP_27, GAP_28, GAP_29, GAP_31, GAP_32, GAP_33, GAP_38, GAP_39, GAP_40, GAP_41, GAP_42, GAP_43, GAP_44 |

EXACT: same method and path once `/api` and parameter names are removed (checked mechanically). RENAMED: same intent, different resource or path, fields not compared. PARTIAL: main covers part. CONFLICTS: main does it under another model or authority. MISSING: nothing on main.

58 repository operations pair with no UI operation (valuations, notifications, profile, consents, OCR, contact, admin review queues and more); they are listed in `assets/repo-reconciliation.json` and are the built behaviour a future UI release would have to design for.

## Decisions cited
| Decision | Where it lives |
| --- | --- |
| D-5 | docs/backlog/BPP-SDD-001-gap-analysis.md on bprop 5199fb4 |
| F-1 | BPP-FE-001 v1.0.0-rc.5 OPEN_DECISIONS.md |
| F-11 | BPP-FE-001 v1.0.0-rc.5 OPEN_DECISIONS.md |
| F-18 | BPP-FE-001 v1.0.0-rc.5 OPEN_DECISIONS.md |
| F-2 | BPP-FE-001 v1.0.0-rc.5 OPEN_DECISIONS.md |
| F-6 | BPP-FE-001 v1.0.0-rc.5 OPEN_DECISIONS.md |
| F-7 | BPP-FE-001 v1.0.0-rc.5 OPEN_DECISIONS.md |
| FE-D06 | BPP-FE-001 v1.0.0-rc.5 OPEN_DECISIONS.md |
| FE-D16 | BPP-FE-001 v1.0.0-rc.5 OPEN_DECISIONS.md |
| U-10 | docs/backlog/BPP-UX-001-gap-analysis.md on bprop 5199fb4 |
| U-11 | docs/backlog/BPP-UX-001-gap-analysis.md on bprop 5199fb4 |
| UI-D11 | OPEN_DECISIONS.md (this package) |

## Limits
Pairing is a judgement made in `tools/build_from_rc6.py`; the script checks that every cited repository operation, file and decision exists and that EXACT holds mechanically. Fields, permissions and error codes were not compared. No application, browser, accessibility or API run.

## v1.0.0-rc.8 — built pages specified
The 8 built pages listed above now have as-built documents: `/account` (UI-21), `/notifications` (UI-22), `/assets/requests` (UI-23), `/invitations/accept` (UI-24), `/organizations` (UI-25), `/valuations/{id}` (UI-26), `/valuer` (UI-27), `/valuer/cases/{id}` (UI-28). They describe what bprop `58a0e3d` does, including its gaps, and add no screen ID. 15 repository operations that no rc.3 operation pairs with are now specified (`specified_in` in `assets/repo-reconciliation.json`).
