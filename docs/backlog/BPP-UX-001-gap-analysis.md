# Gap analysis: BPP-UX-001 v0.3.0-draft against the current build

**Compared:** [BPP-UX-001 v0.3.0-draft](../spec/BPP-UX-001/README.md) (BizProp+ UX/UI architecture package, 1 December 2026, "Draft only; no UI implementation or testing") against the repository at `main` `8f278f8`: the web app (`apps/web`), the mobile app (`apps/mobile`), the shared catalogs (`packages/i18n`), `DESIGN.md` and `PRODUCT.md`.

**Purpose:** show, screen by screen and token by token, what the UX package describes that the apps already do (BUILT), partly do (PARTLY), do not do (MISSING), or contradict a recorded decision (CONFLICTS), and which decisions that leaves for the operator.

**Status of this document:** advisory. It proposes; it authorizes nothing. The UX package is a proposal (AGENTS.md §3, level 11): it does not override `DESIGN.md` and `PRODUCT.md` (the approved brand), the PRD, ADR-0002 or the technology freeze. It builds on the [BPP-SDD-001 gap analysis](BPP-SDD-001-gap-analysis.md) (WP-0077), whose decisions D-1 to D-13 it reuses.

**How it was made:** two read-only agents compared seven UX documents each with the web and mobile code, the e2e specs and the brand documents; the claims this document leans on were re-checked by hand (`--pt-brand: #0b3d91` and `--pt-bg: #f4f6f8` in `apps/web/app/globals.css`, Montserrat with Noto Sans Lao in `apps/web/app/layout.tsx`, `Lang = "lo" | "en"` in `packages/i18n/src/index.ts`, no `/w/` route in `apps/web/app`, 17 screen IDs in the registry). Nothing was run. A row without a repository path is UNVERIFIED, not BUILT. Abbreviations: **W** = `apps/web/`, **M** = `apps/mobile/`.

Provenance: source — the UX package (hash-checked, see its README) and the repository above. Timestamp — 2026-12-01. Agent — Claude (Motor Agent), WP-0078.

---

## 1. Summary

The UX package was written without this repository, on top of the SDD's multi-tenant model. Every signed-in screen sits under `/w/{workspace}/`, and the package treats "property" as one object with tabs for tax, sharing, prices and history.

- **Already built, matching the package's intent:** the public site, OIDC sign-in, the property list and creation wizard (as `/assets`), a property page with details, site facts, buildings, deed, documents, valuation and archive, a map location picker with GPS and manual entry on web and mobile, scan-gated documents, Lao and English catalogs with a native-review process, light and dark modes, reduced motion.
- **Contradicts recorded decisions (§4):**
  - The palette, the Latin typeface and the radii conflict with `DESIGN.md`. The package names its tokens "not an approved brand".
  - Every workspace route, the workspace switcher, onboarding and the members screen conflict with ADR-0002.
  - The package calls the valuer a "future" persona, but the valuer desk and indicative valuation are shipped.
  - It proposes a responsive-web field survey, but TCP-0001 already chose a native app.
- **Not built:** dashboard, polygon GIS editor, tax ledger, share builder and public profile, PDF and QR exports, audit view, government-office directory, Thai.
- **Built but not in the package:** the deed (title) section with per-section verification, valuation results, the valuer desk, link requests, notifications and organisations. The package needs these added before it can describe the product.

## 2. Screens (SCREEN_REGISTRY.md, `assets/screen-registry.json`)

| ID | Name | Web route / mobile screen | Status | Note |
|---|---|---|---|---|
| UX01 | Sign in / onboarding | W `app/auth/login/route.ts`, `app/profile/page.tsx`; M `app/profile.tsx` | CONFLICTS | Sign-in and profile are built; the workspace chooser conflicts with ADR-0002 |
| UX02 | Dashboard | — (W `app/page.tsx` is the public landing) | MISSING | No signed-in dashboard |
| UX03 | Property list / map | W `app/assets/page.tsx`; M `app/assets/index.tsx` | PARTLY | List with archived filter; no search, sort, filters, paging or map view |
| UX04 | Create property | W `app/assets/new/page.tsx`; M `app/assets/new.tsx` | PARTLY | Holder, source, location, deed with OCR; no polygon or buildings step, no saved draft |
| UX05 | Property 360 | W `app/assets/[id]/page.tsx`; M `app/assets/[id].tsx` | PARTLY | One page of panels, not tabs; no tax, sharing or history; mobile has fewer edit panels |
| UX06 | Document center | W `components/DocumentsPanel.tsx`; M `src/property/DocumentsList.tsx`; W `e2e/documents.spec.ts` | PARTLY | Inside the property page; no versions |
| UX07 | GIS editor | W `components/LocationPicker.tsx`, `app/locate/page.tsx`; M `src/LocationPickerScreen.tsx` | PARTLY | Point only |
| UX08 | Tax ledger | — | MISSING | |
| UX09 | Share builder | — | MISSING | |
| UX10 | Public property | — | MISSING | No `/p/{token}` |
| UX11 | Members and roles | W `app/organizations/[id]/page.tsx`, `components/AdminStaffRoles.tsx`; W `e2e/admin-invitations.spec.ts`, `e2e/staff-roles.spec.ts` | CONFLICTS | Company representatives and staff-role grants, not workspace members |
| UX12 | Governance and audit | — | MISSING | Audit is written on the server; no screen reads it |
| UX13 | Public landing | W `app/page.tsx`, `app/services`, `app/about`, `app/projects`, `app/contact`; W `e2e/public-pages.spec.ts` | BUILT | |
| UX14 | Administrative directory | W `components/AdminReferenceData.tsx` in `app/admin/page.tsx` | PARTLY | Admin units, admin only; no government offices |
| UX15 | Mobile survey | M `src/property/NewAssetScreen.tsx`, `src/devicePosition.ts`, `src/property/DocumentsList.tsx` | PARTLY | Native app; GPS pin, camera, deed scan; no assignment, geometry or condition |
| UX16 | Export jobs | — | MISSING | PDF report is Release 2 in the PRD (SPK-1) |
| UX17 | Price observations | W `app/valuer/market/page.tsx`; W `e2e/valuation.spec.ts` | CONFLICTS | Built as district market evidence entered by a valuer and checked by a second (FR-MKT-01); the package wants an owner's estimate |

Built screens the registry does not list: valuation result (W `app/valuations/[id]/page.tsx`, M `app/valuations/[id].tsx`), valuer desk (W `app/valuer/`), link requests (W `app/assets/requests/page.tsx`, M `app/assets/requests.tsx`), notifications, organisations, account.

## 3. Document by document

### 3.1 DESIGN_SYSTEM.md and `assets/design-tokens.json`

| UX item | Status | Evidence | Gap / note |
|---|---|---|---|
| Deep evergreen identity | CONFLICTS | `DESIGN.md`; W `app/globals.css` | The approved brand is BizBlue, PropGreen, BizGold, Stone, Slate |
| Noto Sans Lao + Noto Sans for Latin | CONFLICTS (Latin) | W `app/layout.tsx` | Montserrat is the brand Latin face; Noto Sans Lao matches |
| Thai font | MISSING | `packages/i18n/src/index.ts` `Lang = "lo" \| "en"` | |
| Light and dark modes | BUILT | W `app/globals.css` `prefers-color-scheme` | Different values (§3.2) |
| Not by colour alone | BUILT | `DESIGN.md` (notices carry text and `role="alert"`) | |
| App shell with capability-gated navigation | PARTLY | W `components/AuthStatus.tsx` | Top bar with role links; no sidebar |
| Workspace switcher | CONFLICTS | ADR-0002 | |
| Form field with inline errors | PARTLY | W `components/Field.tsx`; `aria-invalid`, `aria-describedby` in `components/LocationPicker.tsx` | Draft keeping UNVERIFIED |
| Money field (decimal, explicit currency) | PARTLY | W `components/property/money.ts` via `@proptech/api-client` | |
| Map canvas with keyboard alternatives | PARTLY | W `components/LocationPicker.tsx`, `LocationMap.tsx` | Lists, GPS and coordinates as alternatives; no polygons or layers |
| Evidence card states | PARTLY | W `components/DocumentsPanel.tsx` | States do not map one to one |
| Status label, error panel | PARTLY | W `components/LoadFailed.tsx`, `AuthErrorBanner.tsx` | Request ID display UNVERIFIED |
| Data table, confirm dialog | UNVERIFIED | — | No shared component found |
| Disclosure builder, job status | MISSING | — | No sharing or exports |
| 248 px sidebar, 320 px inspector | MISSING | Top-navigation layout | §4, U-8 |
| Reduced motion | BUILT | W `app/globals.css` `prefers-reduced-motion` | |

### 3.2 Tokens

| Token | UX-001 | Built (W `app/globals.css`, `DESIGN.md`) | Status |
|---|---|---|---|
| canvas | #F5F7F8 | `--pt-bg` #f4f6f8 (Stone) | CONFLICTS (near; brand wins) |
| surface | #FFFFFF | `--pt-surface` #ffffff | BUILT |
| text | #172B32 | `--pt-ink` #1f2a36 | CONFLICTS |
| muted | #50636B | `--pt-muted` #56636f | CONFLICTS |
| primary | #146B60 (teal) | `--pt-brand` #0b3d91 (BizBlue) | CONFLICTS |
| on-primary | #FFFFFF | `--pt-brand-ink` #ffffff | BUILT |
| border | #CBD5D8 | `--pt-line` #dde3ea (decorative), `--pt-control` #8a96a3 (3:1 control edge) | CONFLICTS (built splits the two) |
| danger | #A62236 | none: errors use `--pt-warn-bg` with text, by design | MISSING (§4, U-2) |
| warning | #805511 (text) | `--pt-warn-bg` #fff4dc (background) | PARTLY |
| success, accent | — | `--pt-green` #1b8f5a, `--pt-accent` #d4af37 (decoration only) | Not in the package |
| dark canvas / surface / text / muted | #121C22 / #1C2A32 / #F2F6F5 / #B4C4C9 | #0d1520 / #152030 / #e7ecf2 / #a3b0be | CONFLICTS |
| dark primary / on-primary | #78D5BE / #102C26 | #8eb1ee / #0a1730 | CONFLICTS |
| spacing | 4 8 12 16 24 32 48 | `DESIGN.md` 4 8 12 16 24, Tailwind 4 px scale | PARTLY |
| radius | 6 10 16 | `DESIGN.md` 4 6 8 full | CONFLICTS |
| body type | 16 / 1.6 | 1 rem / 1.6 | BUILT |
| small, title, page heading | 14 / 24 / 32 | label 0.875 rem, headline 1.5 rem, no 32 | PARTLY |
| breakpoints | 480 768 1200 | Tailwind defaults (no override found in `globals.css`; UNVERIFIED elsewhere) | CONFLICTS |
| minimum target | 44 px | buttons `padding: 6px 12px` in `DESIGN.md` | MISSING (§4, U-3) |
| mobile palette | as web | M `src/ui.tsx` `colors` (brand #0b3d91, bg #f4f6f8) | Mobile follows `DESIGN.md` |

### 3.3 LOCALIZATION.md

| UX item | Status | Evidence | Gap / note |
|---|---|---|---|
| Lao and English catalogs by key | BUILT | `packages/i18n/src/index.ts` (shared by web and mobile) | |
| Thai | MISSING | `Lang = "lo" \| "en"` | §4, U-7 |
| Native Lao review | BUILT | `docs/l10n/lao-review/SUMMARY.md`; `.github/scripts/build_lao_review.py` | |
| Glossary: property ຊັບສິນ, deed ໃບຕາດິນ, save ບັນທຶກ, location ທີ່ຕັ້ງ | BUILT | `packages/i18n/src/index.ts` | English says "Assets", not "Property" (§4, U-5) |
| Land tax ອາກອນທີ່ດິນ | MISSING | — | No tax module |
| Local names with fallback | BUILT | `displayName` in `packages/i18n/src/index.ts` | |
| Asia/Vientiane display, UTC storage | UNVERIFIED | — | |
| m² as the stored unit | BUILT | catalogs and API | |
| "Not recorded" for unknown values | MISSING | — | |
| Typed API adapter, BFF | BUILT | `packages/api-client`, W `app/bff/[...path]/route.ts` | |
| Workspace-scoped cache keys | CONFLICTS | ADR-0002 | |

### 3.4 INFORMATION_ARCHITECTURE.md, PUBLIC_PORTAL.md, WORKSPACE_ONBOARDING.md, WORKSPACE_DASHBOARD.md

| UX item | Status | Evidence | Gap / note |
|---|---|---|---|
| `/`, `/services` | BUILT | W `app/page.tsx`, `app/services/page.tsx` | Also `/about`, `/projects`, `/contact` |
| `/sign-in` | PARTLY | W `app/auth/login/route.ts` | Keycloak OIDC (ADR-0001); path differs |
| `/onboarding`, `/w/{id}/…`, workspace switch, membership cards | CONFLICTS | ADR-0002 | `/profile`, `/account`, `/organizations` instead |
| Properties list, new, detail | BUILT / PARTLY | W `app/assets/…` | §2, UX03–UX05 |
| Geometry, tax, sharing, audit, `/p/{token}` | MISSING | — | |
| Scoped map | PARTLY | W `app/locate/page.tsx` | Picker, not a portfolio map |
| Directory | PARTLY | W `components/AdminReferenceData.tsx` | Admin only |
| Settings: members, governance | CONFLICTS / PARTLY | W `app/organizations/[id]`, `components/AdminStaffRoles.tsx`, `app/valuer` | |
| Valuation "absent until entitlements" | CONFLICTS | W `app/valuations/[id]`, `app/valuer`; `PRODUCT.md` | Valuation is shipped (§4, U-6) |
| Public header, language switch, sign in | BUILT | W `components/AuthStatus.tsx` | |
| Hero copy | CONFLICTS | `PRODUCT.md` tagline; W `components/Landing.tsx` | Brand copy is fixed |
| No registry or AI-valuation claims | BUILT | `registryDisclaimer` in W `components/Site.tsx`; `PRODUCT.md` | |
| Skip link | UNVERIFIED | — | |
| Dashboard KPIs, list/map toggle | MISSING | — | Needs aggregate APIs |
| Tasks and recent activity | PARTLY | W `app/notifications`, `components/NotificationsBell.tsx` | |

### 3.5 USER_JOURNEYS.md and USER_PERSONAS.md

| UX item | Status | Evidence | Gap / note |
|---|---|---|---|
| J01 sign in, choose workspace | CONFLICTS | W `e2e/auth.spec.ts`, `app/profile/page.tsx` | Workspace step (ADR-0002) |
| J02 create to Property 360 | PARTLY | W `e2e/assets.spec.ts` | No draft or polygon; buildings added after creation |
| J03 surveyor pin, polygon, POI | PARTLY | W `e2e/location-picker.spec.ts` | Pin only; no surveyor role |
| J04 upload, quarantine, review | PARTLY | W `e2e/documents.spec.ts`, `/admin/documents` | No versions |
| J05 tax, J06 publish, J07 public view, J09 governance, J10 auditor | MISSING | — | |
| J08 admin invite and grants | CONFLICTS | W `e2e/admin-invitations.spec.ts`, `e2e/staff-roles.spec.ts` | Company and staff model |
| Version conflict and validation states | PARTLY | If-Match on asset, site facts, buildings and deed (WP-0062, WP-0068); W `e2e/load-errors.spec.ts` | No compare view |
| Individual owner | BUILT | W `app/assets/…` | |
| Enterprise, freelance | PARTLY | W `app/organizations/…` | No client switching |
| Document officer, reviewer | PARTLY | Admin review; second-valuer and market-checker steps | Done by admin and valuer roles |
| Surveyor, tax officer, publisher, data steward, auditor | MISSING | — | §4, U-9 |
| Visitor | PARTLY | W `e2e/public-pages.spec.ts` | Marketing pages only |
| Professional valuer as "future" | CONFLICTS | W `app/valuer`, `e2e/valuation-review.spec.ts` | Shipped |

### 3.6 PROPERTY_360_UX.md, GIS_MAP_UX.md, MOBILE_FIELD_SURVEY.md

| UX item | Status | Evidence | Gap / note |
|---|---|---|---|
| List search, filters, sort, paging, map toggle | MISSING | W `app/assets/page.tsx` | Archived filter only |
| Overview, buildings | BUILT | W `components/property/AssetDetailsPanel.tsx`, `components/property/BuildingsPanel.tsx` | Buildings web only |
| Location | PARTLY | W `components/property/AssetLocation.tsx` | Point only |
| Evidence | PARTLY | W `components/DocumentsPanel.tsx` | |
| Tax, sharing, history tabs | MISSING | — | |
| Prices tab (owner estimate) | CONFLICTS | W `components/property/ValuationPanel.tsx`, `app/valuer/market` | Indicative valuation and market evidence instead |
| Deed and title section | Not in the package | W `components/property/DeedForm.tsx`; FR-TTL-07 verification | The package has no title object (§4, U-4) |
| Archive explains what is kept | BUILT | W `components/property/AssetLifecycle.tsx`; mobile archive and restore (WP-0075) | |
| MapLibre with explicit location permission, manual pin and coordinates | BUILT | W `components/LocationMap.tsx`, `e2e/location-picker.spec.ts`; M `src/LocationPickerScreen.tsx` | |
| Polygon drawing, vertex cap, computed area, parcel layer | MISSING | — | `docs/land-title-database-design.md` §16 |
| POI and office layers and editor | MISSING | `/reference/poi-proximity` serves valuation only | |
| Tile failure fallback | PARTLY | W `components/LocationMap.tsx` | |
| Responsive web survey first | CONFLICTS | M (Expo); `docs/architecture/TCP-0001-client-platforms.md` | Native app chosen |
| Assigned property, confirm workspace | CONFLICTS | — | ADR-0002; no assignment |
| GPS pin, camera evidence, EXIF/GPS removal, pending until scanned | BUILT | M `src/devicePosition.ts`, `src/property/DocumentsList.tsx`; server strips image location data | |
| Geometry, dimensions, condition on mobile | MISSING | — | Mobile has no site facts or buildings |
| Offline and interrupted uploads | MISSING | — | |

### 3.7 PUBLIC_PROPERTY_PROFILE.md and PDF_REPORT_DESIGN.md

Everything here is MISSING: share builder, frozen snapshot, revocation, public token page, independent publish approval, export jobs, templates, QR, embedded Lao font. Sharing is outside the PRD's Release 1, and the PDF report is Release 2 (SPK-1); its likely first use is a valuation report rather than an advert. The SDD gap analysis already notes that sharing needs a threat model first (WP-0079).

## 4. Decisions for the operator

These add to D-1 to D-13 in the [SDD gap analysis](BPP-SDD-001-gap-analysis.md). D-1 (tenancy) and D-7 (property model) settle most of the CONFLICTS rows here.

| ID | Decision | Options |
|---|---|---|
| U-1 | **Brand.** The package's palette, Noto Sans Latin and radii versus `DESIGN.md` | Keep `DESIGN.md` and map the package's semantic token names (canvas, primary…) onto the `--pt-*` variables (recommended), or change the brand |
| U-2 | **Danger colour.** `DESIGN.md` has no red on purpose; errors are a warning wash with text | Keep the rule, or add a danger token |
| U-3 | **Touch target and breakpoints.** A 44 px minimum target (built buttons are smaller) and 480/768/1200 versus Tailwind defaults | Adopt 44 px (WCAG 2.2 target size suggests it), keep or change breakpoints |
| U-4 | **Object model in the UX.** "Property" as one object versus asset, deed, parcel and buildings with deed verification | Follows D-7; the package must add the deed section either way |
| U-5 | **Naming.** "Assets" (`/assets`, English copy) versus "Properties" | Pick one; Lao ຊັບສິນ fits both |
| U-6 | **Valuation and valuer.** The package defers them; they are shipped | Add them to the IA, personas and journeys |
| U-7 | **Thai.** | Out of scope until a review process like the Lao one exists, or plan it |
| U-8 | **Shell.** Top navigation (built) versus a 248 px sidebar | Keep, or move when the dashboard arrives |
| U-9 | **New roles.** Surveyor, tax officer, publisher, data steward, auditor | Follows D-2; each would be a staff grant like `valuation_officer` |
| U-10 | **Field survey platform.** Responsive web (package) versus the native app (TCP-0001) | Keep TCP-0001 and finish mobile parity first |
| U-11 | **Scope.** Dashboard, tax, sharing and public profile, PDF and QR, audit view, offices | Order them against the PRD releases; sharing needs WP-0079 first |

## 5. Candidate Work Packages

Each is a candidate until the operator opens it.

| # | Candidate | Depends on |
|---|---|---|
| 1 | Token mapping: one table in `DESIGN.md` mapping the package's semantic names to `--pt-*` variables, with no colour change | U-1 |
| 2 | 44 px touch targets across web and mobile controls, with an e2e size check | U-3 |
| 3 | Property list search, filter and sort (UX03) | — |
| 4 | Audit history view on the property page (UX05 history tab, J10) | Permission matrix (WP-0080) |
| 5 | Signed-in dashboard (UX02) | U-8, aggregate API |
| 6 | Mobile parity: site facts and buildings on mobile | U-10 |
| 7 | An addendum to the package adding the deed section, valuation, valuer desk, link requests and notifications | U-4, U-6 |

## 6. Not checked

- Whether unknown area is stored as null; the request ID on error panels; a shared data table and confirm dialog; the skip link; Tailwind breakpoint overrides outside `globals.css`; time-zone handling; offline behaviour on mobile.
- Mobile screens beyond their files and the screens the e2e specs cover. Nothing was run.
