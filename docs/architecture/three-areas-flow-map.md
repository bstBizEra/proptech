# User Profile / Company Profile / Property & Asset — flow map and code boundary (WP-0065)

Status: Option 1 approved by the operator on 2026-11-30 and implemented in WP-0065. Sections 2–5 describe the code as it was on `main` @ `586474d`; section 7 lists where each piece lives now.

---

## 1. The three areas

| Area | Who | What it owns |
|---|---|---|
| **A. User Profile** | every signed-in person | sign-in identity (Keycloak account, language), personal profile (person party), home address, consents |
| **B. Company Profile** | owners / representatives; platform admin | organizations (org party), registered address, representative mandates, invitations, verification level and decisions |
| **C. Property & Asset** | holders (a person *or* a company); valuer; admin | assets, land titles / deeds, buildings, site facts, documents, asset-link requests, valuations and review |

The **party** (`customer.party`) is the join point: a person and a company are both parties, and assets are held by parties (`asset.party_relationship`). That is correct and stays.

---

## 2. Flow A — User Profile

```mermaid
flowchart LR
  U[Person] -->|sign in| KC[Keycloak]
  KC --> ME["GET/PATCH /api/v1/me<br/>identity/router.py"]
  U --> P1["Web /account · Mobile account.tsx<br/>(language, sign-out)"] --> ME
  U --> P2["Web /profile · Mobile profile.tsx"]
  P2 --> E1["GET/PUT /api/v1/profile<br/>GET/PUT /api/v1/profile/address<br/>GET/POST /api/v1/consents<br/>customer/router.py"]
  ME --> T1[(identity_projection.account<br/>audit.audit_event)]
  E1 --> T2[(customer.party · customer.person<br/>customer.address · customer.consent)]
```

## 3. Flow B — Company Profile

```mermaid
flowchart LR
  O[Owner / representative] --> W1["Web /organizations, /organizations/[id]<br/>Mobile organizations/*"]
  W1 --> E2["POST/GET /organizations · GET/PATCH /organizations/{id}<br/>PUT /organizations/{id}/registered-address<br/>GET /organizations/{id}/representatives<br/>customer/router.py"]
  W1 --> E3["GET/POST /organizations/{id}/invitations<br/>POST …/invitations/{id}/revoke<br/>customer/invitations.py"]
  I[Invited person] --> W2["Web /invitations/accept · Mobile invitations/accept"] --> E4["POST /invitations/accept<br/>customer/invitations.py"]
  AD[Platform admin] --> W3["Web /admin (mandates + org review)"] --> E5["GET /admin/mandates · /admin/organizations · /admin/decisions<br/>POST /admin/mandates/{id}/decision<br/>POST /admin/parties/{id}/verification-level<br/>customer/router.py"]
  E2 & E3 & E4 & E5 --> T3[(customer.party · customer.organization · customer.address<br/>customer.representative_mandate · customer.representative_invitation<br/>customer.verification_decision · customer.verification_decision_document)]
```

## 4. Flow C — Property & Asset

```mermaid
flowchart LR
  H[Holder: person or company] --> W4["Web /assets, /assets/new, /assets/[id], /assets/requests, /valuations/[id]<br/>Mobile assets/*, valuations/[id]"]
  W4 --> E6["/assets · /assets/{id} (+archive, restore, site-facts, title) · buildings<br/>asset/router.py, asset/buildings.py"]
  W4 --> E7["/asset-claims (+withdraw)<br/>asset/requests.py"]
  W4 --> E8["/documents (+url) · /ocr/deed<br/>evidence/router.py, ocr/router.py"]
  W4 --> E9["/assets/{id}/valuation-eligibility · /assets/{id}/valuations · /valuations/{id}<br/>valuation/router.py"]
  V[Valuer] --> W5["Web /valuer, /valuer/cases/[id], /valuer/market"] --> E10["/admin/valuations/* · /admin/price-observations · /admin/market/zone<br/>valuation/review.py, market.py"]
  AD2[Admin] --> W6["Web /admin (asset claims, documents)"] --> E11["/admin/asset-claims · /admin/titles/{id} · /admin/documents<br/>asset/admin.py, evidence/router.py"]
  E6 & E7 & E11 --> T4[(asset.asset · asset.asset_parcel · asset.party_relationship · asset.building<br/>registry.land_parcel · land_title · title_party · land_right · title_field_verification · title_duplicate_flag)]
  E8 --> T5[(evidence.document · evidence.document_link)]
  E9 & E10 --> T6[(valuation.evaluation · price_observation · market_dataset · review_proposal · review_decision)]
```

---

## 5. Where the code mixes the areas today

| # | Where | Mix | Weight |
|---|---|---|---|
| M1 | `apps/api/.../customer/router.py` | One router (tag `profiles`) serves **A** (`/profile`, `/consents`) **and B** (`/organizations`, admin mandates, org review, party verification). | High |
| M2 | same file | It is also the **shared access kernel**: `Caller`, `caller`, `transaction`, `_require_admin`, `_require_valuer`, `_require_consents`, `_person_party_id`. 10 modules import it (`asset/*`, `evidence`, `contact`, `notifications`, `ocr`, `reference/admin`, `staff`). So Property code depends on the Profile/Company module. | High |
| M3 | `customer/schemas.py` | Profile, company and shared types (`Strict`, `AddressIn`) in one file; `asset/schemas.py` imports `AddressIn`. | Medium |
| M4 | `asset/router.py` | Imports `ALPHABET` from `customer/invitations.py` (code generator borrowed from Company). | Low |
| M5 | `packages/api-client` `createCustomerApi` | One client for all three areas (profile, orgs, invitations, assets, documents, OCR, valuations, notifications, push). | High |
| M6 | Web nav `components/AuthStatus.tsx` | Flat tabs: Assets · Organizations · Profile · Account. No grouping; "Profile" and "Account" are both User Profile. | Medium |
| M7 | Web `components/` and mobile `src/` | Flat folders; area is only visible by file name. `orgTypes.ts` holds admin review types. | Low |
| M8 | Web `/admin` | One page holds Company review (mandates, org verification) and Property review (asset claims) and platform admin (staff, reference, contact). | Medium |
| M9 | Mobile `useCustomer` | One hook returns the all-in-one client to every screen. | Low |

Not a mix (keep): `customer.party` as the shared parent of person and company; `useHolders` reading `/profile` + `/organizations` to offer "hold as me or as my company" — that is Property *using* A and B through their public reads, which is the right direction.

Real cross-area rules to keep: asset creation and link requests require consents (`_require_consents`, A → C); a company asset is held through the company party (B → C); company verification evidence uses `evidence.document` (C's document store, used by B).

---

## 6. What "separate" can mean — options

| Option | What changes | Cost | Risk | Gives |
|---|---|---|---|---|
| **1. Modules + navigation in the same apps (recommended)** | Backend: split `customer/` into `profile/` and `company/`; move the access kernel to `identity/access.py`; leave `asset/`, `evidence/`, `valuation/` as the Property area. API client: `createProfileApi`, `createCompanyApi`, `createPropertyApi`. Web + mobile: group nav into three sections; group components/screens into three folders. **URLs, tables and DB schemas unchanged.** | ~1 PR, mostly moves | Low (R2): no API contract or data change; tests and OpenAPI paths prove it | Clean code boundary and clear user sections |
| 2. Navigation only | Group the tabs/menu into Me · Company · Property. No code moves. | Small | Very low | Users see the split; code still mixed (M1–M5 stay) |
| 3. Separate services / apps | Three FastAPI services (and maybe three web apps), own deploy and CI each. | Large: auth kernel ×3, cross-service calls for consents and holder checks, 3 deploys | High: asset creation checks consents and the holder party in one DB transaction today; splitting needs distributed calls or event sync | Independent deploys — not needed at MVP |

### Recommendation: Option 1, in this order

1. **Backend access kernel** — move `Caller`, `caller`, `transaction`, `_require_*`, `_person_party_id`, `_missing_consents` from `customer/router.py` to `identity/access.py`; move `Strict`/`AddressIn` to `shared_kernel/`; move `ALPHABET` to `shared_kernel/`. Update the 10 importers. Removes M2–M4.
2. **Backend split** — `customer/router.py` → `profile/router.py` (`/profile`, `/profile/address`, `/consents`) and `company/router.py` (`/organizations*`, `/admin/mandates*`, `/admin/organizations`, `/admin/decisions`, `/admin/parties/*`); `customer/invitations.py` → `company/invitations.py`. OpenAPI tags `profile` and `company`. Same paths. Removes M1.
3. **API client** — split `createCustomerApi` into three factories; keep `createCustomerApi` as a one-line merge of the three for one release so nothing breaks, then remove it. Removes M5, M9.
4. **Web** — nav groups: **Me** (Profile, Account) · **Company** (Organizations) · **Property** (Assets, Requests). Components into `components/profile`, `components/company`, `components/property` (shared ones stay at top level). `/admin` gets three headed sections. New nav labels need Lao text → regenerate the Lao review package. Removes M6–M8.
5. **Mobile** — same three groups on the home screen; `src/profile`, `src/company`, `src/property` folders.

Kept as is: DB schema `customer` holds person and company tables (renaming schemas is a migration with no user value). Optional later: a `company` schema.

### Checks (acceptance criteria)

- OpenAPI path list identical before and after (diff of `export_openapi.py` output, tags only differ).
- `customer` package gone; `grep "proptech_api.customer"` returns nothing; no module in `asset/`, `evidence/`, `valuation/` imports `profile/` or `company/`.
- All CI jobs green: API tests, database tests, clients, web E2E, Android emulator; WP admission check passes; Lao review package regenerated and fresh.
- Web nav shows three groups in Lao and English; mobile home shows three groups.

### Dependencies and sequencing

- **PR #10 (WP-0064)** edits the company Edit form and touches the organization code; start step 2–4 after it merges, or rebase on it.
- **PR #9 (WP-0063)** owns the sign-in page; step 4 edits `AuthStatus.tsx` (header nav) — check for overlap at rebase.
- Known gaps, not in this WP: mobile has no company Edit screen; a verified company's legal name can be edited with no re-review.

---

## 7. Where the code lives after WP-0065

| Area | Backend (`apps/api/src/proptech_api/`) | API client (`packages/api-client`) | Web (`apps/web/`) | Mobile (`apps/mobile/src/`) |
|---|---|---|---|---|
| Shared | `identity/access.py` (caller, transaction, role and consent gates), `shared_kernel/` (`schemas.py`, `addresses.py`, `codes.py`) | `createAccountApi`, `createNotificationsApi` | `components/` top level | top level |
| User Profile | `profile/` (`/profile`, `/profile/address`, `/consents`; tag `profile`) | `createProfileApi` | `app/profile`, `app/account`; nav group "My account" | `profile/` |
| Company Profile | `company/` (`/organizations*`, `/invitations/accept`, `/admin/mandates*`, `/admin/organizations`, `/admin/decisions`, `/admin/parties/*`; tags `company`, `invitations`) | `createCompanyApi` | `app/organizations`, `app/invitations`, `components/company/`; nav group "Company profile" | `company/` |
| Property & Asset | `asset/`, `evidence/`, `valuation/`, `ocr/` (unchanged) | `createPropertyApi` | `app/assets`, `app/valuations`, `app/valuer`, `components/property/`; nav group "Property and assets" | `property/` |

`createCustomerApi` still returns all areas in one object so existing screens keep working (marked as a shortcut in the code).
`/admin` shows three headed sections: Company profile, Property and assets, Platform.
`apps/api/tests/test_area_boundaries.py` fails if property or shared code imports `profile` or `company`, or if `customer` comes back.

Step-by-step UX and data flow for the User Profile and Property & Asset modules: [profile-and-property-flows.md](profile-and-property-flows.md) (WP-0067).
