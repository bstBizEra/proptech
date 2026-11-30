# User Profile and Property & Asset — UX and data flow (WP-0067)

Status: describes the code on `main` @ `c2dd030` (2026-11-30). Read from the code, not run. Each step lists what the user sees, the API calls in order, the tables written, the audit actions and the notifications.
Companion to [three-areas-flow-map.md](three-areas-flow-map.md), which shows where each area's code lives.

Short forms: **API** = `apps/api/src/proptech_api`, **W** = `apps/web`, **M** = `apps/mobile`, **AC** = `packages/api-client/src/client.ts`.
Web calls go through the BFF (`W/app/bff/[...path]/route.ts`: `/bff/<path>` → `/api/v1/<path>` with the session token, `X-Correlation-Id`, `If-Match` passed through). Mobile calls the API directly with a bearer token.

---

## Part A — User Profile module

### A0. Overview

```mermaid
flowchart LR
  S[Sign in<br/>Keycloak PKCE] --> ME["GET /me<br/>sync_account"]
  ME --> ACC["/account<br/>status, roles, language"]
  ME --> PRO["/profile"]
  PRO --> C["Accept TERMS + PRIVACY<br/>POST /consents"]
  C --> P["Save profile<br/>PUT /profile"]
  P --> READY([Ready to register assets<br/>or a company])
  ACC --> L["PATCH /me<br/>language"]
  ACC --> O[Sign out]
```

Gates that every later step depends on: **account ACTIVE** (contact verified at the identity provider), **consents accepted** (`identity/access.py` `CURRENT_DOCUMENTS`, else 428 `CONSENT_REQUIRED`), **personal profile exists** (else 409 "create your personal profile first").

### A1. First sign-in

| # | User sees | Call | Data written | Audit |
|---|---|---|---|---|
| 1 | "Sign in" in the header | Web `GET /auth/login` (PKCE S256, `ui_locales=<lang>`); mobile system browser (`ui_locales "lo en"`) | sealed `pt_tx` cookie (web) | — |
| 2 | Keycloak sign-in page | `GET /auth/callback` → token exchange; failure → `/?auth_error=expired\|denied\|failed` (one generic banner) | `pt_at`, `pt_rt` cookies (web); refresh token in SecureStore (mobile) | — |
| 3 | Header tabs appear | `GET /me` → `sync_account` | `identity_projection.account` INSERT: `ACTIVE` if contact verified, else `PENDING_VERIFICATION` | `ACCOUNT_PROVISIONED` |
| 4 | Later sign-ins | `GET /me` | `last_seen_at`; `PENDING_VERIFICATION → ACTIVE` once verified | `ACCOUNT_STATUS_CHANGED` |

`/account` shows status, account reference, roles and language buttons; a PENDING account sees "Please verify your email or phone number before registering assets."

### A2. Accept consents → A3. Create / edit profile

```mermaid
sequenceDiagram
  actor U as Person
  participant UI as /profile (web) · ProfileScreen (mobile)
  participant API
  participant DB as customer.*
  UI->>API: GET /consents + GET /profile (404 = no profile yet)
  API-->>UI: [{document, version, accepted}]
  U->>UI: tick TERMS, PRIVACY (optimistic, reverted on error)
  UI->>API: POST /consents {document, version}
  API->>DB: INSERT consent ON CONFLICT DO NOTHING · audit CONSENT_ACCEPTED
  Note over UI: name fields unlock only when all consents are accepted
  U->>UI: name_lo*, name_en, phone, occupation → Save
  UI->>API: PUT /profile
  API->>DB: lock account row · consent gate (428)
  alt no profile
    API->>DB: INSERT party(PERSON) + person · audit PERSON_PROFILE_CREATED
  else profile exists
    API->>DB: UPDATE person (all 9 fields) + party.record_version+1 · audit PERSON_PROFILE_UPDATED
  end
  API-->>UI: Person → "saved"
```

States: web shows LoadFailed + Retry and blocks Save when the load fails; mobile shows a notice only and does not block Save. A 422 shows "Please check the highlighted fields" but no field is highlighted.

### A4. Home address

API only: `PUT /profile/address` (409 without a profile, 422 for village/point mismatches, closes the previous row and inserts `customer.address` RESIDENTIAL, audit `ADDRESS_SET`), `GET /profile/address`. **No web or mobile screen uses it**, and it has no consent gate.

### A5. Language and sign-out

- **Account language:** `PATCH /me {preferred_language}` → `account` update, audit `ACCOUNT_PREFERENCE_CHANGED` (only on change); 403 for SUSPENDED/LOCKED/CLOSED. Mobile uses it for the UI language. Web keeps a separate UI language in `localStorage pt_lang` (header button); the two never sync.
- **Sign-out:** web `POST /auth/logout` revokes the refresh token, clears cookies, goes to Keycloak end-session. Mobile unregisters push, revokes, clears storage. No API call, no audit.

### A6. Account status

```mermaid
stateDiagram-v2
  [*] --> PENDING_VERIFICATION: first sign-in, contact not verified
  [*] --> ACTIVE: first sign-in, contact verified
  PENDING_VERIFICATION --> ACTIVE: contact verified (sync_account)
  ACTIVE --> SUSPENDED: (no code path yet)
  ACTIVE --> LOCKED: (no code path yet)
  ACTIVE --> CLOSED: (no code path yet)
```

For SUSPENDED/LOCKED/CLOSED: `GET /me` still answers; every other endpoint answers 403 "account suspended", which the clients show as "Verify your email or phone first."; LOCKED and CLOSED display as "Suspended".

---

## Part B — Property & Asset module

### B0. Who can see and do what

- **My parties** = my person party + companies where my mandate is **VERIFIED**.
- **I can see an asset** when one of my parties has a CLAIMED or VERIFIED relationship to it; otherwise 404.
- **Owner actions** (archive/restore) need OWNER, CO_OWNER or BENEFICIAL_OWNER.
- **Admin** (`platform_admin`) decides claims and verifies deeds; never on an asset they or their company relate to.
- **Valuer** (`valuation_officer`) reviews valuations; maker ≠ checker.

```mermaid
flowchart TD
  N["Register asset<br/>/assets/new"] -->|deed number new| A[(Asset ACTIVE<br/>relationship CLAIMED)]
  N -->|deed already registered: 409| R["Request link<br/>POST /asset-claims"]
  R --> Q[(Relationship REQUESTED)]
  Q -->|admin VERIFY| V[(Relationship VERIFIED)]
  A -->|admin VERIFY claim| V
  A --> D["Admin verifies deed domains<br/>TITLE_IDENTITY, LOCATION, PARCEL_REGISTRY"]
  V & D --> E{Eligible?}
  E -->|yes| VAL["Request valuation<br/>POST /assets/{id}/valuations"]
  VAL -->|ISSUED| RES[Indicative range]
  VAL -->|REVIEW_REQUIRED| REV["Valuer review<br/>/valuer"] --> RES
  A --> X["Details · site facts · buildings · documents"]
  A <-->|owner, with reason| AR[(ARCHIVED)]
```

### B1. List my assets

`GET /assets[?status=ARCHIVED]` → newest first: code or nickname, type, deed number or "No deed yet", area, village/district/province, my role and status. Web: empty and failure states, no loading indicator, archive toggle. Mobile: no archived list (client has no `status` parameter), no retry.

### B2. Register a new asset

| # | User sees (web one page; mobile three steps) | Call | Data written | Audit |
|---|---|---|---|---|
| 1 | Holder (me or a company with VERIFIED mandate), role, type, nickname | `GET /profile` + `GET /organizations` (`useHolders`) | — | — |
| 2 | Source URL and note (web only) | — | — | — |
| 3 | Location: province → district → village, map, GPS or Google Maps link | `/api/v1/reference/*`, `GET /reference/maps-link` | — | — |
| 4 | Deed now or later; optional scan → fields filled with HIGH/LOW marks | `POST /ocr/deed` (stateless, nothing stored) | — | — |
| 5 | Submit | `POST /assets` | `asset.asset` (code `PT-XXXXXXXX`), with deed: `registry.land_parcel`, `land_title`, `title_party`, `land_right`, 9 × `title_field_verification` (UNVERIFIED; TITLE_IDENTITY REVIEW_REQUIRED when the deed number disagrees with the place), `title_duplicate_flag`, `asset.asset_parcel`; `asset.party_relationship` CLAIMED / REGISTRATION | `ASSET_CREATED`, `ASSET_RELATIONSHIP_CLAIMED`, `TITLE_CAPTURED`, (`TITLE_DUPLICATE_FLAGGED`) |
| 6 | Deed file attached | `POST /documents?subject_type=TITLE…` (result ignored) | `evidence.document`, `document_link` | `DOCUMENT_UPLOADED` |
| 7 | Asset page opens | `GET /assets/{id}` | — | — |

Refusals in order: 403 not ACTIVE → 422 INVALID_LTD → 428 consents → 409 no profile / 404 company not mine / 403 company mandate only CLAIMED → 422 location → **409 TITLE_ALREADY_REGISTERED** (audit `TITLE_DUPLICATE_ATTEMPT`). No notification.

### B3. Deed already registered → link request

```mermaid
sequenceDiagram
  actor U as Person
  participant UI as /assets/new → /assets/requests
  participant API
  participant Admin as /admin
  U->>UI: Submit deed number already on file
  API-->>UI: 409 TITLE_ALREADY_REGISTERED → "Request link"
  UI->>API: POST /asset-claims {ltd_number, holder, role}
  Note over API: 403 · 422 · 428 · holder check · 429 (5/hour) · audit ASSET_LINK_REQUESTED<br/>404 NO_SUCH_TITLE (only ACTIVE assets match) · 409 ALREADY_LINKED
  API-->>UI: relationship REQUESTED / CLAIM_EXISTING (no access to the asset yet)
  U->>UI: attach evidence (deed, ID, authorization letter) or Withdraw
  Admin->>API: POST /admin/asset-claims/{id}/decision VERIFY|REJECT (+ evidence, reason)
  API-->>U: notification ASSET_REQUEST_DECIDED
  API-->>U: other holders get ASSET_PARTY_ADDED (on VERIFY)
```

Relationship states:

```mermaid
stateDiagram-v2
  [*] --> CLAIMED: registered the asset
  [*] --> REQUESTED: link request
  REQUESTED --> VERIFIED: admin
  REQUESTED --> REJECTED: admin
  REQUESTED --> ENDED: requester withdraws
  CLAIMED --> VERIFIED: admin
  CLAIMED --> REJECTED: admin
  CLAIMED --> ENDED: admin
  VERIFIED --> ENDED: admin (no button in the UI)
```

Admin decision rules: separation of duties (403), ownership roles need a cited CLEAN document (422 OWNERSHIP_NEEDS_DOCUMENTS), no VERIFY on an archived asset (409). Writes `party_relationship`, `customer.verification_decision`, citations; audit `ASSET_CLAIM_DECIDED`; notification `ASSET_CLAIM_DECIDED` or `ASSET_REQUEST_DECIDED`.

### B4. Deed verification (admin)

`GET /admin/titles/{id}` (title + duplicate matches) → `POST /admin/titles/{id}/verification {domain, status, evidence, reason}` → `title_field_verification`, `verification_decision`, audit `TITLE_FIELD_VERIFIED`. Any status can be set (VERIFIED, REVIEW_REQUIRED, REJECTED); no notification to the owner. Once any domain is VERIFIED the owner's deed edit is refused (409 TITLE_LOCKED) and the Edit button hides.

### B5. Asset page work (web unless noted)

| Action | Call | Version check | Writes / audit | Mobile |
|---|---|---|---|---|
| Edit details | `PATCH /assets/{id}` | `If-Match` (428/412) | `asset.asset` · `ASSET_UPDATED`; 409 ASSET_HAS_BUILDINGS when changing to LAND | no |
| Site facts | `PUT /assets/{id}/site-facts` | `If-Match` | 9 columns · `ASSET_SITE_FACTS_UPDATED` | no |
| Buildings (LAND_AND_BUILDING, CONDO) | `GET/POST /assets/{id}/buildings`, `PUT …/{bid}`, `POST …/{bid}/remove` | `If-Match` on the building | `asset.building` · `BUILDING_ADDED/UPDATED/REMOVED` | no |
| Add / edit deed | `PUT /assets/{id}/title` | **none** | rewrites title; deletes and re-inserts parties, rights and **all 9 verification rows as UNVERIFIED** · `TITLE_CAPTURED/CORRECTED` | yes |
| Documents (TITLE: deed/other; ASSET: site photo/other) | `POST /documents`, `POST /documents/{id}/url` (60 s link) | — | `evidence.document` (GPS stripped, scanned; PENDING until clean) · `DOCUMENT_UPLOADED`, `DOCUMENT_URL_ISSUED`; 422 MALWARE_DETECTED | yes (camera/library) |
| Archive / restore (owners, with reason) | `POST /assets/{id}/archive\|restore` | `If-Match` | status · `ASSET_ARCHIVED/RESTORED`; 409 ASSET_HAS_OPEN_VALUATION | no |

An archived asset stays readable but refuses every edit, new documents, new valuations, claim VERIFY, and link-request matching.

### B6. Indicative valuation

| # | User sees | Call | Data written | Audit / notification |
|---|---|---|---|---|
| 1 | Valuation panel: eligible, or a list of what is missing (`NO_DEED`, `DEED_*_NOT_VERIFIED`, `RELATIONSHIP_NOT_VERIFIED`) | `GET /assets/{id}/valuation-eligibility` + `GET /assets/{id}/valuations` | — | — |
| 2 | Party (if several) + 6 criteria | `POST /assets/{id}/valuations` | immutable `valuation.evaluation` with frozen snapshot, market dataset, result or review reason; supersedes my previous open one | `VALUATION_REQUESTED` |
| 3 | Result page `/valuations/{id}`: range + disclaimer, or "under review" with the reason; limitations; versions and digests | `GET /valuations/{id}` | — | — |
| 4 | (valuer) `/valuer` queue → case → propose ISSUE/DECLINE with worksheet → second valuer APPROVE/RETURN | `/admin/valuations/*`, `/admin/valuation-proposals/{id}/decision` | `review_proposal`, `review_decision`, new evaluation on approval | `VALUATION_REVIEW_PROPOSED/DECIDED`; notification **`VALUATION_REVIEWED`** to the requester on approval |

Eligible = relationship VERIFIED **and** deed domains TITLE_IDENTITY, LOCATION, PARCEL_REGISTRY VERIFIED. Outcome REVIEW_REQUIRED when the asset is not LAND, market evidence is insufficient, or adjustments leave the guard band. Refusals: 403, 422 criteria, 428, 409 archived / NOT_ELIGIBLE, 429 (10/day).

```mermaid
stateDiagram-v2
  [*] --> ISSUED: engine result in guard band
  [*] --> REVIEW_REQUIRED: not LAND, thin market, or out of band
  REVIEW_REQUIRED --> ISSUED: valuer proposes, second valuer approves (new evaluation)
  REVIEW_REQUIRED --> DECLINED: valuer proposes, second valuer approves (new evaluation)
  ISSUED --> SUPERSEDED: same party requests again
```

### B7. Web and mobile coverage

| Feature | Web | Mobile |
|---|---|---|
| List assets / archived list | yes / yes | yes / yes (WP-0075) |
| Register (holder, location, deed, OCR) | yes | yes |
| Source URL and note | yes | **no** |
| Edit details, site facts, buildings | yes | yes (WP-0084) |
| Edit deed | yes | yes |
| Documents (open my own pending file) | yes (yes) | yes (**no**) |
| Archive / restore; read-only when archived | yes | yes (WP-0075) |
| Link requests and evidence | yes | yes |
| Valuation request and result | yes | yes (panel only when a deed exists) |
| Admin and valuer desks | yes | no (by design) |

---

## Part C — Gaps found, ranked

Status of each: `truth_status: verified_true` where a lead checked the code directly (marked ✔), otherwise read by the tracing agent from the cited code. Nothing here is changed by WP-0067. **Fixed since:** G1 and G2 by WP-0068 (PR #14, merged as `e1dc08c`); G3 by WP-0069 (PR #17, merged as `de622a7`): an archived deed now ends at support; G5 by WP-0070 (PR #19, merged as `e3ea2a0`): each API refusal has its own code and message; G6 by WP-0072 (PR #22, merged as `f340579`): the home address is on the profile page, web and mobile; the first half of G7 by WP-0075 (PR #28, merged as `1d73a0a`): on mobile an archived asset is read-only, owners archive and restore, and archived assets can be listed. The rest of G7 by WP-0084 (PR #40, merged as `a0ad59e`): details with the source link and note, site facts and buildings on mobile, with the form rules shared with web. Still open from the coverage table: the source link and note on the mobile registration form, and opening my own pending document on mobile.

| # | Gap | Effect | Severity | Suggested fix |
|---|---|---|---|---|
| G1 ✔ fixed (WP-0068) | `PUT /profile` writes all 9 person fields; clients send 4, so every save empties date of birth, nationality, ID type and number, and email (`profile/router.py`, `profile/schemas.py`) | Silent data loss once any client or admin sets those fields | **High** | Make the update partial (`exclude_unset`) or have clients send the full record |
| G2 ✔ fixed (WP-0068) | Deed `PUT /assets/{id}/title` has no version check and resets all 9 verification domains to UNVERIFIED, dropping REJECTED / REVIEW_REQUIRED | Lost review state; two editors overwrite each other | **High** | Require `If-Match`; keep domain statuses whose fields did not change |
| G3 fixed (WP-0069) | Archived deed: link request answers NO_SUCH_TITLE ("register instead"), register answers TITLE_ALREADY_REGISTERED ("request link") | User loops with no way out | Medium | Let link requests match archived assets, or show a "contact support" end state |
| G4 | No way to ask for a deed correction once a domain is VERIFIED; location can never change after creation | Dead end for real errors | Medium | A "request correction" action creating a review item |
| G5 fixed (WP-0070) | Wrong messages: CLAIMED-mandate company holder sees "Only a verified representative can invite others"; suspended account sees "Verify your email or phone first"; several 409s show "network error"; MAKER_CHECKER text is about prices | Confusing, wrong next step | Medium | Map the API codes to their own messages (Lao and English) |
| G6 fixed (WP-0072) | Home address: API exists, no web or mobile screen | Feature unreachable | Medium | Add the address step to `/profile` (reuse `LocationPicker`) |
| G7 fixed (WP-0075, WP-0084) | Mobile lacks details, site facts, buildings, archive/restore and archived list; offers edits on archived assets | Phone users blocked or refused | Medium | Read-only handling for archived first; then the missing panels |
| G8 | Two language settings on web (localStorage vs account) | Language "resets" between devices | Low | Initialise `useLang` from `me.preferred_language` and save both |
| G9 | Valuation asks road access and utilities again and ignores site facts and buildings | Duplicate entry; non-LAND always goes to review | Low | Prefill criteria from site facts |
| G10 | Silent failures and missing states: deed file upload after registration ignored; web language save; mobile profile load does not block Save; no loading on web asset list; "404" shown for any error on mobile asset/valuation | Users miss failures | Low | Show errors; add loading and retry states |
| G11 | No owner notification for deed verification; admin UI has no END action or VERIFIED queue | Owners poll; admins cannot end a link | Low | Notify on `TITLE_FIELD_VERIFIED`; add the END action |
| G12 | Nothing sets SUSPENDED/LOCKED/CLOSED; OCR rate limit is in process memory and OCR calls are not audited | Unreachable states; weak limit | Low | Admin account-status action; shared rate limit |

Not read in full by the trace: `DeedForm`, `SourceFields`, the end of `LocationPicker`, `valuation/market.py`, engine internals, `evidence/rescan.py`, the notifications UI.
