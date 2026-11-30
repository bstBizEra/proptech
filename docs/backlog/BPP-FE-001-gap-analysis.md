# Gap analysis: BPP-FE-001 v1.0.0-rc.4 against the web and mobile apps

**Compared:** [BPP-FE-001 v1.0.0-rc.4](../spec/BPP-FE-001/README.md) (BizProp+ frontend implementation architecture, 1 December 2026, "Candidate frontend implementation architecture") against the repository at `main`: the web app (`apps/web`), the typed client (`packages/api-client`), the catalogs (`packages/i18n`), the mobile app (`apps/mobile`), `DESIGN.md` and the ADRs.

**Purpose:** show which parts of the proposed frontend architecture the apps already have (BUILT), partly have (PARTLY), lack (MISSING), or contradict a recorded decision or a deliberate built pattern (CONFLICTS), and which decisions that leaves for the operator.

**Status of this document:** advisory. It proposes; it authorizes nothing. The package is a proposal (AGENTS.md §3, level 11) and does not override `DESIGN.md`, ADR-0001, ADR-0002, the PRD or the technology freeze. It builds on the [UX gap analysis](BPP-UX-001-gap-analysis.md), which already rated the package's palette and screens, and reuses its decisions (U-1 to U-11) and those of the [SDD](BPP-SDD-001-gap-analysis.md) (D-1 to D-13).

**How it was made:** two read-only agents compared eight documents each, plus the registries, with the apps. These claims were re-checked by hand:

- The proposed `assets/openapi.json` has 64 paths and the repository contract has 73, with **none in common**.
- `apps/web/app` has no `error.tsx`, `loading.tsx` or `not-found.tsx`.
- The BFF route forwards any path to `/api/v1/…` (`apps/web/app/bff/[...path]/route.ts`).
- `packages/api-client/src/money.ts` formats money through `Number()`.
- The documents panel lets an uploader open their own PENDING file (`apps/web/components/DocumentsPanel.tsx`).
- The package's task registry is byte-identical to the ENG package's.

Nothing was run. A row without a repository path is UNVERIFIED, not BUILT. Abbreviations: **W** = `apps/web/`, **C** = `packages/api-client/src/`.

Provenance: source — the FE package (hash-checked, see its README) and the repository above. Timestamp — 2026-12-01. Agent — Claude (Motor Agent), WP-0087.

---

## 1. Summary

The package designs a frontend for the multi-tenant product the SDD described: every signed-in route sits under `/w/{workspace}`, every request carries `X-Workspace-ID`, and its API mapping is keyed to a proposed contract that shares no path with the real one.

- **Already built, matching the package's intent:**
  - Next.js App Router with TypeScript.
  - Tokens kept on the server.
  - OIDC authorization code with PKCE, state and nonce.
  - Sealed, HttpOnly, SameSite=Lax cookies.
  - Refresh with rotation, and an exact Origin check.
  - A typed client generated from OpenAPI.
  - Bounded retry for GETs only, never for writes.
  - Error codes mapped to Lao and English text instead of raw API text.
  - `If-Match` on edits.
  - A lazily loaded MapLibre map with consent-based geolocation.
  - Lao and English catalogs with a native-review package.
  - Reduced motion.
  - Five CI jobs covering unit, contract, end-to-end and Android tests.
- **Contradicts recorded decisions or deliberate built patterns (§4):**
  - Workspaces everywhere (ADR-0002).
  - The palette, radii, breakpoints and Latin typeface: the package copies the UX-001 tokens unchanged, already rated CONFLICTS against `DESIGN.md`.
  - A server session store, where ADR-0001 records sealed cookies.
  - An operation allowlist in the BFF, where the BFF is a catch-all proxy and the API enforces the permission matrix.
  - Capability-based UI gating, where the apps gate by role.
  - Server components for private data, where pages fetch through the BFF from the client.
  - A responsive-web field survey, where TCP-0001 chose a native app.
  - The package's API mapping, permissions and endpoint-to-UI matrix are keyed to a contract the apps do not use.
- **Missing:**
  - Route-level error, loading and not-found pages.
  - A dialog and table primitive.
  - Component tests and accessibility checks (axe) on the web.
  - Client-side schema validation.
  - A precision-safe money formatter.
  - Idempotency keys and `Retry-After` handling.
  - Feature flags.
  - Polygon and POI editing, tax, sharing, exports, governance and audit screens.

## 2. Architecture, routing, authentication, API client

| Item | Status | Evidence | Gap / note |
|---|---|---|---|
| Next.js App Router, TypeScript | BUILT | W `package.json` (Next 16.4.6, TypeScript 5.9.3) | |
| Server components render private data | CONFLICTS (pattern) | 15 of 21 W `page.tsx` are client components fetching through `W components/bff.ts` | §4, F-5 |
| BFF limited to an operation allowlist | CONFLICTS (pattern) | `W app/bff/[...path]/route.ts` forwards any path to `/api/v1/…` (path-traversal, same-origin and 10 MiB guards) | Authorization is the API's, enforced by `docs/security/permission-matrix.yaml`; §4, F-3 |
| Tokens only on the server | BUILT | `W lib/auth/session.ts`; bearer added in the BFF route | |
| Feature flags, live capabilities off by default | MISSING | — | |
| Route groups and `/w/[w]` | CONFLICTS | Flat `W app/*`; ADR-0002 | |
| `app/auth/callback` | BUILT | `W app/auth/callback/route.ts`, `login/`, `logout/` | |
| `features/*`, `lib/server`, `lib/client`, `packages/contracts`, `locales/` | BUILT (different layout) | `W components/`, `W lib/auth`, `W lib/bff`, `packages/api-client`, `packages/i18n` | No reason to restructure |
| Import boundary between server and client code | PARTLY | `W lib/bff/route-guard.test.ts` | No general guard |
| Layouts authorize before fetching | MISSING | Root layout only; pages call `useMe` | |
| Error, loading and not-found boundaries | MISSING | No `error.tsx`, `loading.tsx` or `not-found.tsx` under `W app/` | |
| `no-store`, `noindex`, `no-referrer` | PARTLY | `no-store` on BFF responses (`W lib/bff/upstream.ts`) | No `noindex` or Referrer-Policy found |
| Same-origin return paths | BUILT | `W lib/auth/returnTo.ts` | |
| Authorization code with PKCE S256, state, nonce | BUILT | `W app/auth/login/route.ts`, `W app/auth/callback/route.ts` | |
| Opaque session id with a server store | CONFLICTS | Two sealed cookies (`W lib/auth/session.ts`, `seal.ts`); ADR-0001 | §4, F-4 |
| HttpOnly, SameSite=Lax, Secure | BUILT | `W lib/auth/session.ts` | |
| Refresh with rotation | BUILT | `W lib/auth/session.ts` | Single-flight across parallel requests UNVERIFIED |
| CSRF protection | BUILT (Origin check) | `W lib/auth/http.ts`; BFF route | No CSRF token |
| Logout | BUILT | `W app/auth/logout/route.ts` | Provider session end UNVERIFIED |
| Capabilities from the server | CONFLICTS (pattern) | Role flags in `W components/useMe.ts` | §4, F-6 |
| Permission vocabulary (78 operations) | CONFLICTS | `docs/security/permission-matrix.yaml` (90 real operations) | |
| Typed client from OpenAPI | BUILT | `C schema.d.ts`, openapi-fetch in `C client.ts` | |
| GET retry bounded to transient errors; no write retries | BUILT | `retryingFetch` in `C client.ts` (WP-0066) | No `Retry-After` |
| No raw API error text | BUILT | `errorKey` in `C client.ts`; `docs/api/error-codes.md` (WP-0081) | |
| `If-Match` from the resource version | BUILT | `createPropertyApi` in `C client.ts` | |
| Idempotency key per command | MISSING | Not in the client or the contract | Backend first (D-8) |
| Runtime response validation | MISSING | Types only | §4, F-7 |
| `X-Workspace-ID` | CONFLICTS | ADR-0002 | |
| Contract and API mapping | CONFLICTS | Package: 64 paths, `/v1/properties…`; repository: 73 paths, `/api/v1/assets…`; none in common | §4, F-2 |
| Workspace context document | CONFLICTS | ADR-0002 | The whole document |
| TanStack Query | MISSING | Hooks with `bff()` | A technology-freeze question |
| No optimistic updates; keep the draft on conflict | PARTLY | `If-Match` on writes | Draft keeping per form UNVERIFIED |
| `config/web.env.example` | CONFLICTS (names) | The web app reads `SESSION_SECRET`, `OIDC_*`, `APP_BASE_URL`, `API_ORIGIN` (`W lib/auth/config.ts`) | Package names differ; its flags do not exist |
| `config/tsconfig.proposed.json` | PARTLY | `W tsconfig.json` has `strict`, `isolatedModules` | `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` would need a refactor |

**Routes (`assets/route-registry.json`, 17 screens):**

- 4 have their own route, once the `/w/{w}` prefix is dropped: UX03 `W app/assets`, UX04 `W app/assets/new`, UX05 `W app/assets/[id]`, UX13 `W app/page.tsx`.
- 6 exist as a panel or part of another page: documents, location, members, governance, directory, prices.
- 7 have no route: onboarding, workspace home, tax, sharing, public token page, survey, exports.

Twelve built routes are not in the registry: about, contact, account, profile, projects, notifications, invitations, organizations, link requests, valuation results, valuer desk, valuer cases. The [UX gap analysis](BPP-UX-001-gap-analysis.md) §2 maps each screen in detail.

## 3. Components, tokens, forms, uploads, GIS, localization, tests

**Components (`assets/component-registry.json`, 26 entries):** 2 BUILT, 9 PARTLY, 9 MISSING, 6 CONFLICTS.

| Status | Components |
|---|---|
| BUILT | BuildingEditor (`W components/property/BuildingsPanel.tsx`, mobile `src/property/BuildingsPanel.tsx`), MarketingLanding (`W components/Landing.tsx`) |
| PARTLY | CapabilityGate (role flags in `W components/useMe.ts`), PropertyTable, PropertyWizard, PropertyTabs, InterestEditor, DocumentCenter, ParcelMap (points only), DirectoryLookup, ErrorBoundary (no `error.tsx`) |
| MISSING | DashboardMetrics, GeometryEditor, POIEditor, TaxLedger, ShareBuilder, PublicProjection, ExportStatus, GovernancePanel, AuditTable |
| CONFLICTS | WorkspaceShell, WorkspaceSwitcher, OnboardingForm, MemberRoleEditor (ADR-0002); FieldSurvey (TCP-0001); PriceObservationForm (valuer market evidence, UX17) |

| Item | Status | Evidence | Gap / note |
|---|---|---|---|
| Primitives: button, input, dialog, table, alert, skeleton | PARTLY | `W components/Field.tsx`, `Site.tsx`; mobile `src/ui.tsx` | No dialog, table or skeleton; the technology freeze names shadcn/ui, which is not used (§4, F-9) |
| Async states: loading, empty, denied, conflict, failure | PARTLY | `W components/LoadFailed.tsx`, `AuthErrorBanner.tsx`; `W e2e/load-errors.spec.ts` | |
| Versioned saves | BUILT | `If-Match` in the property panels | No compare view |
| Modal focus trap; tables as cards on phones | MISSING | No dialog in `W` | |
| Tokens: palette, radii, breakpoints | CONFLICTS | `DESIGN.md`; `W app/globals.css` (`--pt-*`) | The package's tokens are the UX-001 values unchanged; [UX gap analysis](BPP-UX-001-gap-analysis.md) §3.2, U-1 |
| `--bpp-*` prefix, `data-theme` cookie, one border token | CONFLICTS | `--pt-*`, `prefers-color-scheme`, separate decorative and 3:1 control borders | |
| Noto Sans for Latin | CONFLICTS | `W app/layout.tsx` (Montserrat with Noto Sans Lao) | U-1 |
| Reduced motion, visible focus | BUILT | `W app/globals.css` | |
| 44 px targets, zoom tests, automated contrast | MISSING | No axe in `W` | U-3 |
| Upload through the BFF | BUILT (package's alternative) | `bffUpload` in `W components/DocumentsPanel.tsx` | |
| No preview until clean | CONFLICTS (pattern) | `W components/DocumentsPanel.tsx` opens CLEAN or the uploader's own PENDING file | D-5 |
| MIME allowlist; client checksum | PARTLY | `accept=` on the input | No client SHA-256 |
| OCR shown as suggestions | PARTLY | `W components/property/DeedScan.tsx` | Wording UNVERIFIED |
| Share PDF, exports, download broker | MISSING | — | |
| Client-side schema validation | MISSING | No zod or ajv | §4, F-7 |
| Money as decimal strings, never floats | PARTLY | `C money.ts` formats through `Number()` | §4, F-8 |
| 422 field mapping | PARTLY | `C client.ts`, `client.test.ts` | Focus on the first error UNVERIFIED |
| 409 and 428 handling | BUILT | Property panels; error catalog | |
| Date-only versus timestamp | BUILT | `C dates.ts`, `W components/DateInput.tsx` | |
| Lazy map | BUILT | `dynamic(..., { ssr: false })` in `W components/LocationPicker.tsx` | |
| Bundle budget | PARTLY | `pnpm bundle` in the CI Clients job | Its limit UNVERIFIED |
| No third-party analytics | BUILT (by absence) | — | |
| MapLibre, attribution, point picking, consent | BUILT | `W components/LocationMap.tsx`, `W e2e/location-picker.spec.ts`; mobile `src/devicePosition.ts` | Tile licensing open |
| Polygon editing, POI, directory search | MISSING | — | |
| Lao and English catalogs with key parity | BUILT | `packages/i18n/src/index.ts`, `index.test.ts` | The package's 10-key draft catalog uses dotted keys; the built catalog uses typed camelCase keys |
| Native Lao review | BUILT (package) | `docs/l10n/lao-review/` | Sign-off pending |
| Time zone, plurals, locale | PARTLY | `C dates.ts` | No plural rules; `money()` uses the en-US locale |
| Locale switching | PARTLY | `W components/useLang.ts` | `<html lang>` fixed to `lo` in the layout |
| Test tools: Vitest, Jest, Playwright | BUILT | `.github/workflows/ci.yml` five jobs; `W e2e` (15 specs) | |
| Testing Library, axe | MISSING | Not in `W` | §4, F-10 |
| Real API in end-to-end tests | BUILT | Web E2E job with evidence services | |
| Contract test of every operation | MISSING | Typed client only | |
| Error catalog (8 codes) | PARTLY | `docs/api/error-codes.md` (55 codes) | The package's list is smaller |
| State machines | PARTLY | Asset archive, scan status, buildings | Tax, share, policy, contribution, export, POI MISSING; membership CONFLICTS |
| Open decisions FE-D01 to FE-D03 (versions, BFF, OIDC) | BUILT (decided) | `W package.json`; ADR-0001 | Already settled here |

## 4. Decisions for the operator

These add to D-1 to D-13, U-1 to U-11, E-1 to E-10 and G-1 to G-7. Workspaces (D-1) and the brand (U-1) settle most CONFLICTS rows without a new decision.

| ID | Decision | Options |
|---|---|---|
| F-1 | **Workspaces in the frontend.** Drop `/w/{w}`, `X-Workspace-ID` and the workspace context from FE-001, or reopen ADR-0002 | Follows D-1 |
| F-2 | **Source contract.** Re-key the package's API mapping, permissions and endpoint-to-UI matrix to `contracts/openapi/openapi.json` and the permission matrix | Re-key, or keep the package as a target only |
| F-3 | **BFF style.** Catch-all proxy (built; the API enforces the matrix) or an operation allowlist (defence in depth) | Keep, or add an allowlist generated from the permission matrix |
| F-4 | **Session storage.** Sealed cookies (built, ADR-0001) or a server store with an opaque id; and whether to add a CSRF token to the Origin check | Keep ADR-0001, or supersede it |
| F-5 | **Server components or client fetching** for private data | Keep, or move page by page |
| F-6 | **Roles or capabilities** for UI gating | Follows D-2 |
| F-7 | **Validation and resilience.** Client-side schema validation, runtime response validation, idempotency keys, `Retry-After` | Each needs a library or backend change; a technology-freeze ruling for libraries |
| F-8 | **Money formatting.** Replace `Number()` in `C money.ts` with a precision-safe formatter | Small fix; candidate Work Package |
| F-9 | **shadcn/ui.** The technology freeze names it but the apps do not use it | Amend the freeze, or adopt it for the missing dialog and table |
| F-10 | **Web test gaps.** Testing Library and axe in CI | Candidate Work Package |
| F-11 | **Naming.** `assets` (built) or `properties` (package) | Follows U-5 |

## 5. Candidate Work Packages

Each is a candidate until the operator opens it.

| # | Candidate | Note |
|---|---|---|
| 1 | Route-level `error.tsx`, `loading.tsx` and `not-found.tsx` in the web app | Small; no decision needed |
| 2 | Precision-safe money formatting (F-8) | Small |
| 3 | axe accessibility checks in the Web E2E job (F-10) | Pairs with U-3 (44 px targets) |
| 4 | `noindex` and Referrer-Policy headers on signed-in pages | Small |
| 5 | Dialog and table primitives (F-9) | After the shadcn/ui decision |
| 6 | Import BPP-CONTRACT-001 (rc.3.1 in the operator's folder), the source of the package's proposed contract | Gives F-2 its input |

## 6. Not checked

- The admin and audit pages in detail; the cache headers of every BFF response; the limit `pnpm bundle` enforces; whether list endpoints page.
- The package's API mapping file in full (sampled).
- The mobile app beyond the files named above. Nothing was run.
