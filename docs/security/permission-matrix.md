# Permission matrix (WP-0080)

Status: describes the gates **as built** at the WP-0080 base (`8f278f8`). It changes no gate.
Closes the "authz PLANNED" part of NFR-SEC-02 (`docs/prd/rtm.md`, first NFR-SEC-02 row) by writing down,
for every API operation, who may call it, and by enforcing that record in CI.

- **Source of truth:** [`permission-matrix.yaml`](permission-matrix.yaml), one row per operation in
  `contracts/openapi/openapi.json` (90 rows: 89 `/api/v1` operations and `/health`).
- **Test:** `apps/api/tests/test_permission_matrix.py`, in the API test job (`uv run pytest`), no database.
- **Gates read:** `identity/access.py` (`caller`, `_require_consents`, `_require_admin`, `_require_valuer`),
  `identity/router.py` (`require_principal`), and the per-record checks in each router
  (`_require_asset` / `related_asset_ids`, `_require_member`, `_require_verified_member`, `_require_subject`,
  `_readable`, `my_parties`, `account_id = caller`).

## Columns

| Column | Who |
|---|---|
| `anonymous` | No bearer token. |
| `customer` | Signed in, consents accepted, no staff role, and **not** linked to the record in the path. |
| `owner` | A signed-in caller linked to the record in the path: a party on the asset, a representative with a live mandate on the organization, the uploader or subject of the document, the account a notification belongs to. For routes with no record in the path it equals `customer`. |
| `valuation_officer` | The PropTech-granted staff role (WP-0031), with no link to the record. |
| `platform_admin` | The platform staff role, with no link to the record. |

Staff columns describe what the role adds. A staff member who is also an owner gets the `owner` cell too.

## Values

| Value | Meaning |
|---|---|
| `allow` | The gate lets this caller through (the request can still fail validation, state or version checks). |
| `deny` | The gate rejects: 401 without a token, 403 for a missing role, 404 for a record the caller is not linked to (records are never confirmed to outsiders). |
| `scoped` | Allowed, but narrower than the whole route: a list returns only the caller's own rows, or the role reaches only part of the route's subjects (for example `valuation_officer` uploads only to `PRICE_OBSERVATION` and `EVALUATION`; archive and restore need an ownership role, not any related party). The row's `gate` says which part. |

Other columns: `sdd_action` names the nearest action in the SDD seed-role table
(`docs/spec/BPP-SDD-001/docs/PERMISSION_MATRIX.md`), or `none` where the SDD has no such action
(valuation, reference data, profile, notifications, contact). The mapping is descriptive only: the SDD is a
proposal (multi-tenant, ten roles) and does not override ADR-0001, ADR-0002 or the PRD. `gate` names the code
check, so a reviewer can find it.

## Shape of the build (90 rows)

| Pattern (anonymous, customer, owner, valuer, admin) | Rows | Examples |
|---|---|---|
| deny, deny, deny, deny, allow | 23 | `/admin/*` for claims, deeds, mandates, organizations, staff roles, reference data, contact |
| deny, deny, allow, deny, deny | 21 | `/assets/{id}/**`, `/organizations/{id}/**`, valuations of an asset, one notification |
| deny, allow, allow, allow, allow | 15 | `/me`, `/profile`, `/consents`, `POST /assets`, `POST /asset-claims`, `/ocr/deed` |
| allow, allow, allow, allow, allow | 10 | public reference data, `/health`, `POST /contact` |
| deny, deny, deny, allow, deny | 9 | market prices, valuation review desk, `/admin/valuations` |
| deny, scoped, scoped, scoped, scoped | 6 | `GET /assets`, `GET /organizations`, `GET /asset-claims`, notifications |
| other mixes with `scoped` | 6 | documents (upload, list, signed URL, admin list), archive and restore |

Staff have no route into a customer's asset other than the review desks (`/admin/titles/{id}`,
`/admin/asset-claims`, `/admin/valuations/**`): every `/assets/{id}` cell for both staff roles is `deny`.

## What the test enforces

1. Every FastAPI route has a row, and every row is a live route (a removed row fails
   `test_every_app_route_has_a_matrix_row`; a deleted route fails `test_every_matrix_row_is_a_live_route`).
2. The rows equal the operations in the committed OpenAPI contract.
3. Every cell is `allow`, `deny` or `scoped`; every `sdd_action` is an SDD action or `none`; every row names its gate.
4. `anonymous: allow` rows have no dependency on `require_principal`; `anonymous: deny` rows have one and
   answer **401** without a token (80 requests, database replaced by a mock).
5. Each role-gated staff row answers **403** to a signed-in caller with no staff role and to the other staff
   role (64 direct endpoint calls; a direct call because request validation would answer 422 before the gate).

Not exercised here, because they need rows in PostgreSQL: `owner` versus `customer` (404 on someone else's
record) and every `scoped` cell. Those are covered by the `*_db.py` suites, for example
`test_assets_db.py`, `test_profiles_db.py`, `test_evidence_db.py`, `test_staff_roles_db.py`,
`test_notifications_db.py` and `test_valuation_review_db.py`.

Negative controls run for this Work Package (evidence in the PR):
- deleting the `GET /api/v1/admin/contact` row fails two tests;
- replacing `_require_admin(c)` in `list_enquiries` with `pass` fails the two role tests for that route.

## Changing a gate

Change the code, then the row, in the same commit. The test fails until both agree on route existence and on
the cells it can exercise. Regenerate the narrative table above only when the patterns change.

## Follow-up candidates (recorded, not fixed)

| # | Route | Observation | Suggested next step |
|---|---|---|---|
| F1 | `GET /reference/maps-link` | Depends on `require_principal`, not `caller`: no account sync and no `SUSPENDED` / `LOCKED` / `CLOSED` check, and no per-account rate limit, although the server follows short links over the network (host allowlist in `maps_link.py`). | Switch to `caller`, or add a rate limit; decide in a security WP. |
| F2 | `GET`, `PATCH /me` | Also `require_principal` only, so a suspended account can still change its preferred language. Possibly intended (the app must read the status). | Confirm the intent and record it in the threat model (WP-0079). |
| F3 | `POST /ocr/deed` | Checks an `ACTIVE` account but not consents (428) and has no upload-rate limit, unlike `POST /documents` (`UPLOADS_PER_HOUR`). The image carries personal data. | Add `_require_consents` and the upload rate limit, or record why not. |
| F4 | `POST /documents/{id}/url`, `GET /admin/documents` | `platform_admin` reads any non-valuation original, including `PERSONAL_ID` (`RESTRICTED`), with no per-case assignment. The SDD marks `document.original.read` as a separately approved grant (G). | Operator decision: keep role-wide access for the pilot, or add case assignment. |
| F5 | all | No route checks a tenant: single-tenant pilot per ADR-0002, so the SDD's workspace scope has no counterpart. | None until an ADR supersedes ADR-0002. |
