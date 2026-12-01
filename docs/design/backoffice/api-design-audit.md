# Back-office API design audit (advisory)

Status: advisory only. Nothing here is approved or implemented. Every proposed endpoint, index and migration
is a **candidate that requires operator approval** and its own Work Package.

- Branch / worktree: `claude/bprop-wp0114-backoffice-shape` @ `672df33`
- Date: 2026-12-01. Agent: Claude (backend reviewer, worker role; not an approver).
- `authority_status` of every item below: `advisory_only`.

## 1. Scope and method

**Skills run:** `backend-design:audit` (classification: HTTP endpoints, FastAPI, raw SQL via SQLAlchemy `text()`),
then `backend-design:design` (6-step workflow, section 5). The design skill's hand-off to the `component-architect`
agent and its "ask the user" steps were not run: this was a delegated read-only review, so the blueprint is inline
and every open decision is listed in section 7 for the operator.

**Files read (code):** `identity/access.py`, `staff/router.py`, `asset/admin.py`, `asset/router.py` (lines 37-114,
230-371, 540-609), `company/router.py` (220-349), `contact/router.py` (140-175), `evidence/router.py` (280-349),
`valuation/router.py` (425-463), `valuation/review.py` and `valuation/market.py` (refusal lines only),
`reference/admin.py` (316-337), `shared_kernel/idempotency.py`, `observability/request_log.py`; route inventory by
grep over `apps/api/src/proptech_api`.
**Migrations:** `database/migrations/versions/0003`, `0004`, `0007`, `0008`, `0009`, `0013`, `0017` (table and
index definitions). **Web:** `apps/web/app/admin/page.tsx` (1-111), `apps/web/components/bff.ts`,
`apps/web/app/bff/[...path]/route.ts` (1-60). **Docs:** `docs/api/error-codes.md` (header).

Not read: valuation engine internals, notifications dispatch, OCR, the `/valuer` web pages, tests. Claims are limited
to what was read.

## 2. Current API map for the back-office

All staff routes resolve the caller through `caller()` (`identity/access.py:44-57`) and gate with
`_require_admin` (`access.py:77-79`, role `platform_admin`) or `_require_valuer` (`access.py:82-85`,
role `valuation_officer`). All list endpoints return a bare JSON array with no total, no cursor, no page.

| Endpoint | Method | Purpose | Role | Pagination | Notes | file:line |
|---|---|---|---|---|---|---|
| `/api/v1/admin/mandates?status=` | GET | Company representative mandates queue | admin | none, `LIMIT 200` | oldest first | `company/router.py:225-242` |
| `/api/v1/admin/mandates/{id}/decision` | POST | Verify / reject / revoke mandate | admin | - | evidence-linked, self-decision blocked | `company/router.py:282-317` |
| `/api/v1/admin/organizations?level=` | GET | Organizations at a verification level | admin | none, `LIMIT 200` | aggregates mandate counts | `company/router.py:245-260` |
| `/api/v1/admin/parties/{id}/verification-level` | POST | Set party verification level | admin | - | 204, no body | `company/router.py:320-349` |
| `/api/v1/admin/decisions?subject_id=` | GET | Decision history of a subject | admin | none, unbounded | by `subject_id` only | `company/router.py:263-275` |
| `/api/v1/admin/asset-claims?status=` | GET | Asset claims / link requests queue | admin | none, `LIMIT 200` | 2 correlated subqueries per row | `asset/admin.py:63-86` |
| `/api/v1/admin/asset-claims/{id}/decision` | POST | Verify / reject / end claim | admin | - | conflict-of-interest check | `asset/admin.py:89-139` |
| `/api/v1/admin/titles/{id}` | GET | Deed + duplicate flags | admin | - | N+1 over flags | `asset/admin.py:150-166` |
| `/api/v1/admin/titles/{id}/verification` | POST | Verify one deed domain (Sec. 01-08 group) | admin | - | no version check | `asset/admin.py:169-196` |
| `/api/v1/admin/staff-roles?status=` | GET | Staff role grants | admin | none, `LIMIT 200` | | `staff/router.py:108-118` |
| `/api/v1/admin/staff-roles` | POST | Propose valuer grant | admin | - | | `staff/router.py:121-157` |
| `/api/v1/admin/staff-roles/{id}/decision` | POST | Approve / reject (maker-checker) | admin | - | `MAKER_CHECKER` | `staff/router.py:160-185` |
| `/api/v1/admin/staff-roles/{id}/revoke` | POST | Revoke | admin | - | single actor by design | `staff/router.py:188-203` |
| `/api/v1/admin/contact?status=` | GET | Contact enquiries | admin | none, `LIMIT 200` | runs a purge write inside GET | `contact/router.py:147-157` |
| `/api/v1/admin/contact/{id}/handled` | POST | Mark handled | admin | - | | `contact/router.py:160-174` |
| `/api/v1/admin/documents?subject_type=&subject_id=` | GET | Case-file documents | admin or valuer by subject | none | | `evidence/router.py:341-348` |
| `/api/v1/documents/{id}/url` | POST | Presigned download URL | any reader | - | audited `DOCUMENT_URL_ISSUED` | `evidence/router.py:313-327` |
| `/api/v1/admin/valuations?outcome=&open_only=` | GET | Valuation review cases | valuer | none, `LIMIT 100` | | `valuation/router.py:446-453`, `:349-357` |
| `/api/v1/admin/valuations/{id}` | GET | Valuation detail | valuer | - | | `valuation/router.py:456-462` |
| `/api/v1/admin/valuations/{id}/review`, `/proposals`, `/valuation-proposals/{id}/decision` | GET/POST | Professional review, maker-checker | valuer | - | `MAKER_CHECKER` at `review.py:251-252` | `valuation/review.py:177-321` |
| `/api/v1/admin/price-observations` (+ `/{id}/decision`), `/admin/market/zone` | GET/POST | Market evidence | valuer | `LIMIT 200` | `MAKER_CHECKER` at `market.py:235` | `valuation/market.py:191-264` |
| `/api/v1/admin/reference/...` (8 routes) | GET/PATCH/POST | Reference geography admin | admin | `LIMIT 50`/`1000` | `MAKER_CHECKER` at `reference/admin.py:322-324` | `reference/admin.py:126-337` |

**Missing for the redesign:** no staff asset register, no staff asset record view (`GET /assets/{id}` is limited to
related parties, `asset/router.py:111-113`), no title review queue (titles are reachable only via a claim row),
no KPI / aggregate endpoint, no unified inbox. The web `/admin` page issues one call per queue
(`apps/web/app/admin/page.tsx:39-46`).

## 3. Audit findings

Common fields: `authority_status: advisory_only` for every finding.

### BA-01 (high) Queues truncate silently at 200 and the console shows the truncated count
- Evidence: `LIMIT 200` with no total in `company/router.py:240`, `:258`, `asset/admin.py:83`,
  `staff/router.py:116`, `contact/router.py:156`; `LIMIT 100` in `valuation/router.py:357`. The page header shows
  `mandates.length` as the queue size (`apps/web/app/admin/page.tsx:80`, same for orgs at `:111`).
- Risk: the dashboard "awaiting review" KPI and queue badges under-report once a queue passes 200; items past the
  cut-off (oldest-first lists cut the newest, newest-first lists cut the oldest) are invisible to staff. Operational
  harm, not data loss.
- Recommendation: one list envelope `{items, next_cursor, total?}` with keyset cursor on `(sort_key, id)`; KPI counts
  from a dedicated count query, never from `items.length`.
- truth_status: verified_true; implementation_status: missing; risk_class: medium.

### BA-02 (high) No server-side asset register for staff; existing asset listing is N+1
- Evidence: the only asset list is the caller's own (`asset/router.py:357-362`): it loads related ids, then calls
  `_summary` per asset (`:585-594`), which runs `_summary_row` (`:560-578`) plus `_relationships` (`:548-557`) and
  `my_parties` per row. No admin route lists assets (route inventory, section 2).
- Risk: the "Asset register" screen cannot be built without a new endpoint; copying this pattern for a staff list
  would be 3+ queries per row.
- Recommendation: `GET /admin/assets` as one set-based query (section 4.2).
- truth_status: verified_true; implementation_status: missing; risk_class: medium.

### BA-03 (high) No indexes back the register, title-queue or KPI filters
- Evidence: `asset.asset` (`0007_assets_and_land_titles.py:156-170`) has only PK and `asset_code` UNIQUE; no index on
  `province_id`, `district_id`, `status`, `asset_type`, `created_at`, and no GIST on `location` (GIST exists only on
  reference tables, `0002_reference_geography.py:145`). `registry.title_field_verification` has PK `(title_id, domain)`
  only (`0007:131-141`), so "titles with any domain in REVIEW_REQUIRED/UNVERIFIED" scans. `registry.title_duplicate_flag`
  (`0007:144-147`) has no index on `title_id` or `matched_title_id`, yet `list_claims` probes it per row with an `OR`
  (`asset/admin.py:73-76`). `customer.verification_decision` (`0004_customer_profiles.py:139-149`) has no index on
  `subject_id`, yet `/admin/decisions` filters on it (`company/router.py:273`). `representative_mandate` has only
  `mandate_person` (`0004:126`), no status index for the queue (`company/router.py:240`).
- Risk: sequential scans grow with data; the dashboard and register will be the slowest pages.
- Recommendation: indexes in section 4.6, built `CONCURRENTLY`.
- truth_status: verified_true (absence checked by grep of all `CREATE INDEX` in `database/migrations/versions`);
  implementation_status: missing; risk_class: medium.

### BA-04 (medium) Title-domain and party-level decisions have no version check (lost update)
- Evidence: `verify_field` locks the row and compares only `current == body.status` (`asset/admin.py:174-182`), then
  overwrites any prior reviewer's status (`:184-186`). `admin_set_verification_level` does the same
  (`company/router.py:325-336`). Claim and mandate decisions are protected by their transition tables
  (`asset/admin.py:102-104`, `company/router.py:296-298`); asset writes already use `If-Match`
  (`asset/router.py:63-70`, `:365-371`).
- Risk: two staff in parallel tabs: B flips A's `VERIFIED` to `REJECTED` (or back) without seeing A's decision.
  Both are recorded in `verification_decision`, but the screen B acted on was stale. On a title record this is a
  legal-record-protection concern (AGENTS.md invariant 12).
- Recommendation: require `If-Match` with the domain's (or party's) version on these two POSTs, returning the existing
  412/428 codes; or reject when `from_value` differs from a client-sent `expected_status`. Needs a
  `record_version` on `title_field_verification` (additive column, section 4.6).
- truth_status: verified_true; implementation_status: missing; risk_class: medium.

### BA-05 (medium) Maker-checker is applied unevenly across staff decisions
- Evidence: second-person approval exists for staff grants (`staff/router.py:166-168`), valuation proposals
  (`valuation/review.py:251-252`), price observations (`valuation/market.py:235`) and reference data
  (`reference/admin.py:322-324`). Asset ownership claims (`asset/admin.py:89-139`), title-domain verification
  (`:169-196`), mandates (`company/router.py:282-317`) and party verification level (`:320-349`) are decided by
  one admin. Customer data is the "maker" and a related admin is blocked (`asset/admin.py:99-101`, `:179-180`);
  the DB enforces a reviewer on VERIFIED/REJECTED (`0007:140`); a customer edit resets verification
  (`asset/router.py:256-261`).
- Risk: one admin can make a party an OWNER of record. AGENTS.md Stage 6 asks for maker-checker *or* independent
  control on high-risk title workflows; the admin is an independent control, so this is a policy gap, not a defect.
- Recommendation: operator decision (section 7, Q1). If adopted, a two-step `PROPOSED -> decided` like staff grants,
  scoped first to ownership-role VERIFY and title `TITLE_IDENTITY`/ownership domains.
- truth_status: partially_supported; implementation_status: partial; risk_class: high.

### BA-06 (medium) Authorization is role-global; reads of personal data are not audited
- Evidence: `_require_admin` is a role check only (`access.py:77-79`); any admin reads any non-valuation document
  (`evidence/router.py:306-307`) and every queue. Conflict of interest is enforced on writes only
  (`asset/admin.py:99`, `:179`; `company/router.py:330-332`). Reads audited today: presigned URLs only
  (`evidence/router.py:325`).
- Risk: a register that lists all assets with party names widens exposure from "queue items" to "every customer".
  Not an IDOR (the role is required), but a BOLA-by-design surface once the register exists.
- Recommendation: register rows carry no person names or LTD numbers by default (asset code, location, type,
  status only); the record view writes an `ASSET_RECORD_VIEWED` audit event; conflicted assets are flagged in
  responses (`conflicted: true`) so the UI disables decisions rather than hiding them.
- truth_status: verified_true; implementation_status: partial; risk_class: medium.

### BA-07 (medium) Error bodies are inconsistent; 81 refusals carry no `code`
- Evidence: `docs/api/error-codes.md:10` ("81 refusals without a code"). Back-office examples: role gates return a
  bare string (`access.py:79`, `:85`); `asset/admin.py:97`, `:104`, `:180`; `company/router.py:293`, `:295`, `:298`,
  `:332`; `valuation/market.py:238`; `contact/router.py:170`. Others return `{code, detail}` (e.g.
  `staff/router.py:167-170`).
- Risk: the console cannot map these to i18n keys or tell "stale queue" (409) from "not allowed" (403) reliably.
- Recommendation: give each back-office refusal a code (`STAFF_ROLE_REQUIRED`, `NOT_FOUND`, `INVALID_TRANSITION`,
  `RELATED_TO_ASSET` for `:180`, `RELATED_TO_PARTY`) and regenerate the catalog; new endpoints use codes only.
- truth_status: verified_true; implementation_status: partial; risk_class: low.

### BA-08 (medium) N+1 and per-row subqueries in existing admin reads
- Evidence: `admin_title` runs two queries per duplicate flag (`asset/admin.py:160-164`); `list_claims` runs two
  correlated subqueries per row (`:71-76`) against an unindexed table (BA-03); `_conflicted_assets` is called per
  decision (`:50-60`), fine at one call.
- Recommendation: join `land_title` and an aggregated `_title_assets` in one query; `LATERAL` for the worst duplicate
  with the BA-03 indexes.
- truth_status: verified_true; implementation_status: existing; risk_class: low.

### BA-09 (low) Decision POSTs are retry-safe but not replay-friendly
- Evidence: `Idempotency-Key` exists for creates only (`shared_kernel/idempotency.py:1-8`, used at
  `asset/router.py:296`). A retried decision after a lost response returns 409 (`asset/admin.py:104`,
  `company/router.py:298`) or 204 for same status (`asset/admin.py:181-182`). No duplicate rows are written.
- Risk: the UI shows "already decided" for the user's own successful decision after a network blip.
- Recommendation: accept `Idempotency-Key` on decision POSTs using the same table (replay returns the decision);
  low priority.
- truth_status: verified_true; implementation_status: partial; risk_class: low.

### BA-10 (low) GET with a side effect
- Evidence: `list_enquiries` runs `purge_expired` inside a write transaction (`contact/router.py:151-152`).
- Risk: an inbox poll every N seconds becomes a write path; a unified inbox would trigger it on every refresh.
- Recommendation: move purge to the worker (a `contact/purge.py` already exists); keep the `expires_at` filter in the
  query (`:155`).
- truth_status: verified_true; implementation_status: existing; risk_class: low.

### BA-11 (low) No request metrics for staff endpoints
- Evidence: request logging is opt-in and logs method/path only (`observability/request_log.py:1-8`).
- Recommendation: for the new aggregate endpoints, log duration and row counts; KPI queries are the first slow-query
  candidates.
- truth_status: verified_true; implementation_status: partial; risk_class: low.

## 4. Proposed API shape for the redesign (all: candidate, requires operator approval)

Conventions for every new list: `GET`, query params validated by Pydantic `Literal`s; response
`{"items": [...], "next_cursor": "opaque|null", "total": int|null}`; keyset cursor on `(sort_value, id)`;
`limit` 1-100 default 50; `total` only when `count=true` (exact count is a second query). Existing bare-array
endpoints stay as they are (no breaking change) until the web console moves over.

### 4.1 `GET /api/v1/admin/inbox` - unified work queue (role-aware)
Returns counts plus the oldest items per queue the caller's roles may act on. Read-only union; decisions stay on
the existing POST routes.
```
?queues=mandates,organizations,asset_claims,link_requests,titles,contact,staff_roles,valuations&limit_per_queue=5
-> {"queues": [{"queue": "asset_claims", "count": 213, "oldest_at": "...",
                "items": [{"id", "subject_type", "subject_id", "summary_code", "created_at", "conflicted": false}]}]}
```
- `valuations` only for `valuation_officer`; the rest only for `platform_admin`. Unknown or not-permitted queue:
  omitted, not 403, so one call serves both roles.
- Each count is `SELECT count(*)` on a partial index (4.6). Items carry codes, not personal names.

### 4.2 `GET /api/v1/admin/assets` - asset register
```
?province_id=&district_id=&asset_type=LAND|LAND_AND_BUILDING|CONDO&status=ACTIVE|ARCHIVED
 &title_verification=NONE|PENDING|REVIEW_REQUIRED|VERIFIED|REJECTED
 &sort=created_at|-created_at|asset_code|province|district&cursor=&limit=50&count=true
-> {"items": [{"id","asset_code","asset_type","status","province":{id,name_lo,name_en},
               "district":{...},"title_verification":"PENDING","has_ltd":true,"created_at",
               "conflicted":false}], "next_cursor", "total"}
```
- `title_verification` is derived: NONE (no current title), else worst domain status
  (REJECTED > REVIEW_REQUIRED > UNVERIFIED/EXTRACTED=PENDING > VERIFIED). One query: `asset.asset` join province,
  district, `LEFT JOIN LATERAL` over the primary parcel's current title and its domain statuses.
- No party names, LTD number or coordinates in rows (BA-06). "New asset" stays on the existing customer
  `POST /assets` (`asset/router.py:287`); a staff-side create is out of scope until Q4 is answered.

### 4.3 `GET /api/v1/admin/assets/{id}` - record view
Facts (summary fields as `_summary_row`, `asset/router.py:560-578`), relationships with status, title via
`load_title` (`:597-`) plus duplicate flags, document list via `scoped_documents` (`evidence/router.py:348`),
latest valuation summary, and decision history (reuse the query of `company/router.py:263-275`).
- Writes audit `ASSET_RECORD_VIEWED` (BA-06). Response `ETag` = asset `record_version` (as `asset/router.py:370`).
- Deed file preview: reuse `POST /documents/{id}/url` (already audited, scan-gated, `evidence/router.py:313-327`);
  no new download path.

### 4.4 `GET /api/v1/admin/titles` - title review queue
```
?domain_status=REVIEW_REQUIRED|UNVERIFIED|EXTRACTED&domain=TITLE_IDENTITY|...&province_id=&district_id=
 &duplicate=any|EXACT_MATCH|PROBABLE_DUPLICATE|POSSIBLE_DUPLICATE&sort=updated_at&cursor=&limit=
-> {"items": [{"title_id","ltd_display","asset_codes":[...],"pending_domains":["TITLE_IDENTITY"],
               "worst_duplicate":"PROBABLE_DUPLICATE","consistency_warnings":[...],"waiting_since","conflicted"}]}
```
- Reads only; decisions stay on `POST /admin/titles/{id}/verification` with `If-Match` added (BA-04).
- No automated status change, ever: the queue never writes `title_field_verification` (AGENTS.md invariant 12).

### 4.5 `GET /api/v1/admin/stats/areas` - dashboard KPIs and map
```
?level=province|district&province_id=(required for district)
-> {"as_of": "...", "areas": [{"area_id","name_lo","name_en","assets":412,"titles_pending_review":37,
     "valued_assets":120,"valuation_coverage":0.29,"median_value_per_sqm_lak":null|int,"value_rank":3}],
    "totals": {...}, "suppressed_below": 5}
```
- Map geometry comes from the existing `GET /reference/boundaries` (`reference/router.py:191`); this endpoint
  returns numbers only, joined on `area_id`.
- "Price ranks" use ISSUED evaluations only, never REVIEW_REQUIRED or DECLINED (`valuation/router.py:447`);
  areas with fewer than `suppressed_below` valued assets return `null` for price fields (small-cell suppression,
  Q3).
- Start as a live `GROUP BY` behind the 4.6 indexes; move to a materialized view refreshed by the worker only if
  measured latency needs it (boring first).

### 4.6 Schema and index changes (migration safety)
All additive; each `CREATE INDEX CONCURRENTLY` in its own non-transactional Alembic step
(`autocommit_block`), no table rewrite, reversible by `DROP INDEX CONCURRENTLY`.
- `asset.asset (province_id, district_id, status)`, `asset.asset (created_at DESC, id)`.
- `registry.title_field_verification (status, updated_at) WHERE status IN ('UNVERIFIED','EXTRACTED','REVIEW_REQUIRED')`.
- `registry.title_duplicate_flag (title_id)`, `(matched_title_id)`.
- `customer.verification_decision (subject_id, decided_at)`.
- `customer.representative_mandate (status, granted_at)`.
- `valuation.evaluation (asset_id) WHERE outcome = 'ISSUED'` for coverage (existing indexes `0009:166-167` cover
  `(asset_id, requesting_party_id, created_at)` and review only).
- For BA-04: `ALTER TABLE registry.title_field_verification ADD COLUMN record_version int NOT NULL DEFAULT 1`
  (metadata-only default on PostgreSQL 11+), incremented by the verification UPDATE and the customer re-entry
  UPSERT (`asset/router.py:258-261`).

## 5. Design workflow (backend-design:design, 6 steps)

1. **Context:** synchronous HTTP read endpoints for a browser UI via the BFF (`app/bff/[...path]/route.ts`); the UI
   re-fetches after a 409 (`apps/web/app/admin/page.tsx` `after()`), it does not retry blindly.
2. **Data:** reads over existing tables; derived state only (`title_verification`, coverage). Invariants kept in the
   DB: reviewer required on VERIFIED/REJECTED (`0007:140`), append-only decisions and audit
   (`0004` trigger, `0003:55-68`). No new state machine.
3. **Failure modes:** slow aggregates (mitigate: indexes, `statement_timeout` on stats, as_of stamp); stale cursor
   after a decision (keyset tolerates inserts/removals); filter by retired district (validate against reference,
   422 `INVALID_AREA`); count query cost (opt-in `count=true`).
4. **Authorization:** principal from `caller()`; scope by role per queue; no tenant model exists, so admin scope is
   global by policy; conflict flag computed per row from `_conflicted_assets` (`asset/admin.py:50-60`); record view
   audited; enforcement in the app layer, same as today.
5. **Idempotence/concurrency:** reads are safe; decisions gain `If-Match` (BA-04) and optional `Idempotency-Key`
   (BA-09). Cursor is opaque, signed or at least validated, so a forged cursor cannot bypass filters.
6. **Observability:** structured duration + row-count log per new endpoint, correlation id already on `Caller`
   (`access.py:31-35`); no new healthcheck needed.

## 6. Sequencing (smallest safe slices)

1. Error codes on back-office refusals (BA-07) and purge-out-of-GET (BA-10). No schema change.
2. Index migration (4.6, indexes only). Verify with `EXPLAIN` on the existing list queries.
3. `GET /admin/inbox` counts-only (no items) - fixes the badge/KPI truncation (BA-01) without touching queues.
4. `GET /admin/titles` read queue + `title_field_verification.record_version` + `If-Match` on title and party
   decisions (BA-04). Web change ships with it (the client must send `If-Match`).
5. `GET /admin/assets` register, then `GET /admin/assets/{id}` record view with read audit.
6. `GET /admin/stats/areas` once Q3 (suppression) is decided.
7. Cursor envelope on the old queues; then retire bare-array use in the web console.
8. Maker-checker for ownership/title decisions only if Q1 is answered yes (own WP, R3).

## 7. Open questions for the operator

1. **Maker-checker (BA-05):** should VERIFY of an ownership role and of title identity domains require a second
   admin, as staff grants do? This changes workload and needs a Work Package at R3.
2. **Register visibility (BA-06):** may the staff register show party names or LTD numbers in rows, or only on the
   audited record view?
3. **Dashboard price ranks:** which value is ranked (median ISSUED value per m2?), and what small-cell threshold
   applies before a district's figure is shown?
4. **"New asset" in the register:** is staff-side asset creation in scope? Today only a customer creates an asset,
   tied to their own party (`asset/router.py:287-354`); staff creation would need a defined holder and audit basis.
5. **Valuer console:** should `/valuer` use the same inbox endpoint (queues filtered by role) or keep its own?

```yaml
self_certification:
  agent_id: claude-backend-reviewer
  peer_agent_id: none
  certification_scope: advisory_only
  execution_authority: false
  approval_authority: false
  ready_for_operator_review: true
```
