# Gap analysis: BPP-UI-001 v1.0.0-rc.7 against the current build

**Compared:** BPP-UI-001 v1.0.0-rc.7 (BizProp+ detailed UI design and screen specifications, 1 December 2026, "Proposed, not approved"), held outside the repository at `BizProp_BPP-UI-001_v1.0.0-rc.7/BPP-UI-001/` (its `MANIFEST.json` has SHA-256 `ca6a8c808df7e9923d216ef9afac71823295525bc4d38a3c999f6f985a72579e`), against the repository at `main` `5199fb4`: the web app (`apps/web`), the mobile app (`apps/mobile`), `contracts/openapi/openapi.json` v0.11.0, `packages/i18n`, `docs/api/error-codes.md` and `DESIGN.md`.

**Purpose:** show, screen view by screen view and operation by operation, what the UI package specifies that the apps already do (BUILT), partly do (PARTLY or PANEL), do not do (MISSING), or do under a different model (CONFLICTS), and which decisions that leaves for the operator.

**Status of this document:** advisory. It proposes; it authorizes nothing. The UI package is a proposal (AGENTS.md §3, level 11): it does not override `DESIGN.md` and `PRODUCT.md`, the PRD, ADR-0001, ADR-0002 or the technology freeze. It builds on the [BPP-SDD-001](BPP-SDD-001-gap-analysis.md) (D-1 to D-13) and [BPP-UX-001](BPP-UX-001-gap-analysis.md) (U-1 to U-11) gap analyses, and cites the BPP-FE-001 gap analysis decisions F-1 to F-18 by ID; that analysis is in PR #45 (WP-0087), not yet on `main`.

**How it was made:** rc.7 is itself a repository reconciliation of rc.6. Its build script (`tools/build_from_rc6.py` in the package) checked that every repository operation, route file and decision it cites exists on `5199fb4` and that only one operation matches mechanically. Pairing the other operations is a judgement recorded in that script. This document re-reads those results against the repository and adds the parts rc.7 does not cover (tokens, components, states, errors, localization). The claims it leans on were re-checked by hand: no `/w/` route under `apps/web/app`; 25 page and route files; 90 operations in the contract; `--pt-brand: #0b3d91` in `apps/web/app/globals.css`; 55 codes in `docs/api/error-codes.md`; `Lang = "lo" | "en"` in `packages/i18n/src/index.ts`. Nothing was run. A row without a repository path is UNVERIFIED, not BUILT. **W** = `apps/web/`, **M** = `apps/mobile/`.

Provenance: source — the UI package (manifest hash above) and the repository above. Timestamp — 2026-12-01. Agent — Claude (Motor Agent), WP-0091.

Imported copy: the package is now in the repository at [`docs/spec/BPP-UI-001/`](../spec/BPP-UI-001/README.md) (WP-0092, candidate C-UI-1), with the same manifest hash.

Update: the copy is now rc.8 (WP-0096, manifest `5d44c546…ed1fc7`). rc.8 adds as-built specifications UI-21 to UI-28 for the 8 pages listed in §5 (candidate C-UI-2); this analysis still compares rc.7 and its findings stand.

---

## 1. Summary

The UI package details 17 screens from BPP-UX-001 as 20 documents. It adds wireframes, component contracts and a screen-to-operation mapping keyed to BPP-CONTRACT-001 rc.3. Like the packages it builds on, it assumes workspaces (`/w/{w}/…`) and a "property" object with tax, sharing, price and governance tabs.

- **Already built, matching the intent:** the public site (UX13), OIDC sign-in and profile, the asset list, create wizard and asset page (as `/assets`), buildings, documents inside the asset page, the point location picker, and administrative units in the admin page.
- **Under a different model (CONFLICTS):** members and roles (organisation representatives and staff grants with maker-checker, not workspace roles), price observations (valuer market evidence, not owner observations), and the field survey (native app, TCP-0001, not responsive web).
- **Not built:** dashboard, tax ledger, share builder, public profile, PDF exports, governance and audit view, polygon editor, POIs, offices, document versions, custom roles.
- **API:** 1 of 78 operations has the same method and path. 14 more are the same intent under another name, 9 are partly covered, 7 are done another way, and 47 have nothing on `main`.
- **Built but not designed:** 58 of the 90 repository operations and 8 web pages have no UI specification. They cover valuation, the valuer desk, the deed (title) and site-facts forms, OCR, notifications, consents, link requests and organisations. These are the product's core flows; the package cannot serve as the UI specification until it covers them.
- **Brand:** the package inherits BPP-UX-001's teal palette and Noto Sans Latin face. Both conflict with `DESIGN.md` (decision U-1).

## 2. Screen views (`docs/*.md`, `assets/ui-screen-contracts.json`)

Status is the one rc.7 records, taken from BPP-FE-001 rc.5. "Backed" counts the view's operations that are EXACT, RENAMED or PARTIAL on `main`.

| Document | Screen | Repository files | Status | Backed | Note |
|---|---|---|---|---|---|
| UI-02 Public homepage | UX13 | W `app/page.tsx`, `app/services/page.tsx`, `app/about/page.tsx`, `app/projects/page.tsx`, `app/contact/page.tsx` | BUILT | 0/0 | |
| UI-03 Login and registration | UX01 | W `app/auth/login/route.ts`, `app/profile/page.tsx` | PARTLY | 0/0 | Sign-in is a redirect to the identity provider; no in-app registration form (ADR-0001) |
| UI-04 Workspace onboarding | UX01 | as above | CONFLICTS | 2/3 | Workspace creation conflicts with ADR-0002; the UX gap analysis rates UX01 CONFLICTS |
| UI-05 Workspace dashboard | UX02 | — | MISSING | 1/3 | |
| UI-06 Property list and map | UX03 | W `app/assets/page.tsx` | PARTLY | 1/1 | List only; no map view, search or paging |
| UI-07 Property create wizard | UX04 | W `app/assets/new/page.tsx` | PARTLY | 3/5 | No draft state, no polygon step |
| UI-08 Property 360 | UX05 | W `app/assets/[id]/page.tsx` | PARTLY | 5/7 | Panels, not tabs; no activate, no geometry |
| UI-09 Land title document center | UX06 | W `components/DocumentsPanel.tsx` in `app/assets/[id]/page.tsx` | PANEL | 3/7 | No versions; single-request upload |
| UI-10 GIS property editor | UX07 | W `app/locate/page.tsx`, `components/LocationPicker.tsx` | PANEL | 2/8 | Point only; no polygons or POIs |
| UI-11 Building management | UX05 | W `components/property/BuildingsPanel.tsx` | PARTLY | 4/4 | Remove with a reason instead of archive; PUT, not PATCH |
| UI-12 Land tax ledger | UX08 | — | MISSING | 0/7 | |
| UI-13 Property share builder | UX09 | — | MISSING | 0/8 | Needs WP-0079 first (U-11) |
| UI-14 Public property profile | UX10 | — | MISSING | 0/1 | |
| UI-15 Administrative directory | UX14 | W `components/AdminReferenceData.tsx` in `app/admin/page.tsx` | PANEL | 1/2 | Admin only; no offices |
| UI-16 Mobile field survey | UX15 | M `src/property/NewAssetScreen.tsx` | CONFLICTS | 4/11 | Native app (TCP-0001, U-10) |
| UI-17 Members, roles and authority | UX11 | W `app/organizations/[id]/page.tsx`, `components/AdminStaffRoles.tsx` | CONFLICTS | 2/9 | Fixed roles; staff grants with maker-checker |
| UI-18 Governance and audit | UX12 | — | MISSING | 1/9 | Audit events are written (`audit.audit_event`, `apps/api/src/proptech_api/identity/accounts.py` `write_audit`) but no API reads them; the one PARTIAL is a party's verification decisions |
| UI-19 PDF export center | UX16 | — | MISSING | 0/3 | PDF report is Release 2 in the PRD |
| UI-20 Price observation | UX17 | W `app/valuer/market/page.tsx` | CONFLICTS | 0/3 | Valuer market evidence (FR-MKT-01), F-18 |

rc.7 rates UX06, UX07 and UX14 PANEL, while the UX gap analysis rates them PARTLY. Both say the same thing: the behaviour lives inside another page.

UI-01 (visual design system) has no screen; see §4.1.

## 3. Operations (`assets/api-mapping.json`, `assets/operation-reconciliation.csv`)

| Relation | Count | Families |
|---|---|---|
| EXACT | 1 | `POST /invitations/accept` (fields not compared) |
| RENAMED | 14 | properties → `assets` (list, create, read, update, archive), buildings (list, add, update, remove), admin units → `reference/*`, property documents → `documents`, download → `documents/{id}/url`, workspace invitations → organisation invitations |
| PARTIAL | 9 | `me` (workspaces, capabilities), POIs → `reference/poi-proximity`, audit → one party's verification decisions (`admin/decisions`), members → organisation representatives, interests → `asset-claims`, registry match review → claim decisions, reference import → add one village |
| CONFLICTS | 7 | workspace creation → organisations; document field review → staff title verification; price observations → staff market evidence (3); role grants → staff roles (2) |
| MISSING | 47 | geometry (2), offices, POI edit (3), document versions (3), tax (7), sharing and public profile (8), exports (3), governance (7), audit detail, membership revoke, custom roles (3), activate, dashboard, entitlements, platform operations (4), reference-import approval |

Differences that touch even the RENAMED rows:
- **Concurrency:** `main` answers a stale `If-Match` with 412 `ASSET_VERSION_CONFLICT`; the package expects 409. 428 agrees.
- **Methods:** buildings use PUT and a remove action instead of PATCH and archive.
- **Lifecycle:** assets are created `ACTIVE` and can be restored. The package has a `draft` state and no restore.
- **Headers:** no `X-Workspace-ID` and no `Idempotency-Key` on `main`. Idempotency keys are WP-0090's subject.

## 4. Cross-cutting items

### 4.1 Visual design system (`docs/VISUAL_DESIGN_SYSTEM.md`, `assets/design-tokens.json`, `assets/visual-tokens.proposed.json`)

| UI item | Status | Evidence | Note |
|---|---|---|---|
| Teal primary `#146B60` / `#78D5BE`, canvas `#F5F7F8` | CONFLICTS | W `app/globals.css` `--pt-brand: #0b3d91`, `--pt-bg: #f4f6f8`; `DESIGN.md` | Same conflict as BPP-UX-001 (U-1) |
| Noto Sans Lao + Noto Sans | CONFLICTS (Latin) | `--pt-font` in W `app/globals.css` | Montserrat is the brand Latin face; Noto Sans Lao matches |
| Radii 6 / 10 / 16 | PARTLY | `DESIGN.md`: buttons and inputs 6px, cards 8px | 6 matches; 10 and 16 are not in the brand |
| Spacing 4–48, breakpoints 480/768/1200, 44px targets | UNVERIFIED | — | No spacing or breakpoint tokens in `globals.css` to compare |
| Shell: 248/72px rail, 64/56px header, 12/8/4-column grid | MISSING | W `components/Site.tsx` | The web app has a top header and no side rail; the rail exists for the workspace shell |
| Light and dark | BUILT | `prefers-color-scheme` block in W `app/globals.css` | Different values (brand) |
| Reduced motion | BUILT | `DESIGN.md`, WP-0063 | |

### 4.2 Components (`assets/component-registry.json`, `assets/ui-component-contracts.json`)

The package names 26 components. Where `main` has an equivalent, it lives under another name:

| UI component | On main | Status |
|---|---|---|
| MarketingLanding | W `components/Landing.tsx`, `components/PublicPages.tsx` | BUILT |
| PropertyTable | W `app/assets/page.tsx` | PARTLY |
| PropertyWizard | W `app/assets/new/page.tsx`, `components/property/DeedForm.tsx`, `DeedScan.tsx` | PARTLY |
| PropertyTabs | W `components/property/AssetDetailsPanel.tsx`, `SiteFactsPanel.tsx`, `AssetLifecycle.tsx` | PARTLY (panels) |
| BuildingEditor | W `components/property/BuildingsPanel.tsx` | BUILT |
| InterestEditor | W `components/property/AdminAssetClaims.tsx`, `app/assets/requests/page.tsx` | CONFLICTS (claims) |
| DocumentCenter | W `components/DocumentsPanel.tsx` | PARTLY |
| ParcelMap | W `components/LocationMap.tsx`, `LocationPicker.tsx` | PARTLY (point) |
| DirectoryLookup | W `components/AdminReferenceData.tsx` | PARTLY |
| MemberRoleEditor | W `components/AdminStaffRoles.tsx`, `components/company/InvitationsPanel.tsx` | CONFLICTS |
| PriceObservationForm | W `app/valuer/market/page.tsx` | CONFLICTS |
| ErrorBoundary | W `components/LoadFailed.tsx`, `AuthErrorBanner.tsx` | PARTLY (no route `error.tsx`, candidate C-1 in the FE analysis) |
| WorkspaceShell, WorkspaceSwitcher, OnboardingForm | — | CONFLICTS (ADR-0002, F-1) |
| CapabilityGate | W `components/useMe.ts` (role checks) | CONFLICTS (roles, not capabilities; F-6) |
| DashboardMetrics, GeometryEditor, POIEditor, TaxLedger, ShareBuilder, PublicProjection, ExportStatus, GovernancePanel, AuditTable | — | MISSING |
| FieldSurvey | M `src/property/NewAssetScreen.tsx` | CONFLICTS (native, U-10) |

Built components with no UI contract: `ValuationPanel`, `ValuationView`, `ReviewDesk`, `ReviewPanel`, `DeedForm`, `DeedScan`, `SiteFactsPanel`, `SourceFields`, `NotificationsBell`, `AddressCard`, `AdminContact`, `InvitationsPanel`.

### 4.3 States and state machines (`assets/state-machines.json`)

| UI machine | On main | Status |
|---|---|---|
| property draft → active → archived | asset `ACTIVE` ↔ `ARCHIVED` (archive and restore) | CONFLICTS: no draft, and the package has no restore |
| document_scan quarantine → clean / infected / failed | `PENDING` → `CLEAN` / `INFECTED` | PARTLY: names differ, no `failed`; fail-open deviation D-5 |
| tax_entry, share | — | MISSING |

The package's shared screen states are loading, empty, error, forbidden, conflict, offline, success and blocked. The apps show loading, load failure (W `components/LoadFailed.tsx`, W `e2e/load-errors.spec.ts`), empty lists and a conflict reload. Offline and blocked states were not checked (UNVERIFIED).

### 4.4 Errors (`assets/error-catalog.json`)

The package's 8 status-keyed codes (`AUTH_REQUIRED` … `UNAVAILABLE`) share no code with the 55 in `docs/api/error-codes.md`. The apps map each repository code to Lao and English text (WP-0070). Adopting the package's catalog would lose per-cause messages; same finding as the CONTRACT-001 and FE-001 analyses (F-2).

### 4.5 Localization (`assets/lo.draft.json`, `assets/en.draft.json`, `assets/terminology.csv`)

The 10 draft keys use the package's namespaces (`property.*`, `tax.*`, `share.*`). `packages/i18n/src/index.ts` already carries the built strings for land, deed, area, location and save, under its own keys and with a native-review process. Tax and sharing strings do not exist because the features do not. The Lao terms should be checked against the existing catalog before any import (decision UI-D02 in the package, FE-D09).

### 4.6 Authority, accessibility and runtime flags

- **Authority:** every UI contract gates on capabilities and workspace membership. `main` gates on fixed roles (`docs/security/permission-matrix.yaml`, enforced by `apps/api/tests/test_permission_matrix.py`) with per-record party scope (F-6, D-2).
- **Accessibility:** the package targets WCAG 2.2 AA and makes no compliance claim (UI-D12). `main` has Playwright e2e but no axe step (candidate C-3 in the FE analysis). UNVERIFIED either way.
- **Runtime flags:** the package keeps every `runtime_enabled` false. `main` has no feature-flag system (F-12); features ship when merged.

## 5. Built but not in the UI package

**Pages** (from rc.7 `main_unregistered`): `/account`, `/assets/requests`, `/invitations/accept`, `/notifications`, `/organizations`, `/valuations/{id}`, `/valuer`, `/valuer/cases/{id}`.

**Operations** (58 of 90, listed in rc.7 `assets/repo-reconciliation.json`), grouped:
- valuation: request, list, eligibility, result, staff list and case, review, proposals, proposal decisions (9);
- deed and site facts: `PUT /assets/{id}/title`, `PUT /assets/{id}/site-facts`, `POST /ocr/deed`, staff title read (4);
- asset restore and claim withdrawal (2);
- profile, address, consents, `PATCH /me`, push devices (9);
- notifications (3);
- organisations: list, read, update, address, invitations list and revoke (6);
- reference: boundaries, subdistricts, locate, maps link, admin corrections, revisions, verification, village retire (12);
- staff queues: claims, contact (list, handled), documents, mandates (list, decision), market zone, organisations, staff roles (list, decision), party verification level (11);
- contact form (1);
- `/health` (1).

## 6. Decisions for the operator

| ID | Decision | Options | Follows |
|---|---|---|---|
| I-1 | **Brand in UI-001.** Re-base the visual system on `DESIGN.md`, or keep it as a separate proposal | Re-base (recommended: the brand is approved) | U-1, package UI-D01 |
| I-2 | **Contract key.** Re-key the 19 screen contracts to `contracts/openapi/openapi.json` and `assets` naming, or keep rc.3 operation IDs as a target | Re-key, then drop the 47 MISSING rows to a backlog | F-2, F-11, package UI-D16 |
| I-3 | **Workspace routes.** Drop `/w/{w}` and the workspace shell from UI-001, or reopen ADR-0002 | Drop for the pilot | D-1, F-1, package UI-D17 |
| I-4 | **Scope of the six missing screens** (UX02, UX08, UX09, UX10, UX12, UX16) | Order against PRD releases; sharing needs WP-0079 | U-11, package UI-D18 |
| I-5 | **UX17 meaning.** Valuer market evidence (built) or owner price observations | Product decision | F-18 |
| I-6 | **Field survey platform.** Native (built) or responsive web (UI-16) | Keep TCP-0001 | U-10 |
| I-7 | **Designs for built flows.** Ask the package author to specify the 8 pages and the valuation, deed, OCR, notification and organisation flows, or let the apps stand as the specification | Specify; they are the core product | — |

## 7. Candidate Work Packages

Open until the operator opens them.
- **C-UI-1** Import BPP-UI-001 rc.7 into `docs/spec/BPP-UI-001/` byte for byte, after PR #45 lands its `.gitattributes` rule. It is not imported here, for that reason.
- **C-UI-2** Ask the package author for UI specs for the 8 built pages not in the package (I-7). Documentation only.
- **C-UI-3** A read-only, staff-only API over `audit.audit_event`, the prerequisite for any UX12 screen (after I-4).
- **C-UI-4** Compare the package's Lao draft terms with `packages/i18n` and record any term the native reviewer should settle (§4.5).

## 8. Not checked

- Field-level comparison of request and response bodies.
- Wireframes (`wireframes/*.txt`, `layouts.json`) against rendered pages; no browser run.
- The task registry (`assets/task-registry.*`, 85 tasks) against the repository's Work Packages.
- `assets/permissions.json` row by row against the permission matrix.
- Mobile screens beyond the field survey.
- Any accessibility, contrast or responsive measurement.
