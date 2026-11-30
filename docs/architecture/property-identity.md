# Property identity and duplicate detection

Work Package WP-0083. Describes the code at `8f278f8` (migrations up to 0022). It decides nothing: the BPID protocol in
`docs/spec/BPP-SDD-001/docs/PROPERTY_IDENTITY.md` is a proposed target and does not override ADR-0001, ADR-0002
(single-tenant pilot), the technology freeze or the PRD. That file and `docs/backlog/BPP-SDD-001-gap-analysis.md`
arrive with PR #31 (WP-0077).

Short paths: `asset/` = `apps/api/src/proptech_api/asset/`, `M/` = `database/migrations/versions/`,
`T/` = `apps/api/tests/`. "Not tested" means no test was found for that rule.
In section 1, a test named without a file is in `T/test_assets_db.py`.

## 1. Today

bProp+ has no property-level identifier. A deed is identified by its number; parcels, titles and assets are
identified by their own UUIDs.

### 1.1 Identifiers

| Rule | Code | Test |
|---|---|---|
| A land-title deed number is exactly 15 ASCII digits. Spaces, `-`, `.` and `/` are stripped | `canonical_ltd` in `asset/domain.py` | `test_ltd_numbers_canonicalize_to_15_digits`, `test_anything_else_is_not_an_ltd_number`, `test_lao_digits_and_fullwidth_digits_are_refused_not_silently_converted` in `T/test_land_title_domain.py`; `test_malformed_deed_numbers_are_refused` in `T/test_assets_db.py` |
| It is unique across all titles, whatever their status, and never the primary key (`id` is a UUID) | `registry.land_title.ltd_number CHAR(15) NOT NULL UNIQUE` in `M/0007_assets_and_land_titles.py`; `_ltd_taken` in `asset/router.py` | `test_the_same_deed_number_twice_is_refused_without_revealing_the_first` and `test_a_correction_cannot_take_another_deeds_number` in `T/test_assets_db.py` |
| Province, district and village segments that disagree with the chosen location raise a warning, not a refusal | `consistency_warnings` in `asset/domain.py` | `test_number_segments_are_compared_only_where_reference_codes_exist` in `T/test_land_title_domain.py`; `test_a_number_that_disagrees_with_the_location_is_kept_but_sent_for_review` in `T/test_assets_db.py` |
| `asset_code` is `PT-` plus 8 random Crockford base32 characters, unique per asset record. It identifies the record, not the land | `_new_asset_code` in `asset/router.py`; `asset.asset` check and unique constraint in `M/0007`; `shared_kernel/codes.py` | `test_registering_with_a_deed_keeps_parcel_title_and_asset_separate` (prefix only; format and collision retry not tested) |

### 1.2 Parcel, title and asset are separate records (INV-LTD-03)

- `registry.land_parcel`, `registry.land_title` and `asset.asset` are separate tables; `asset.asset_parcel` links an
  asset to a parcel, with at most one open primary parcel per asset (`asset_one_primary_parcel`, `M/0007`). Test:
  `test_registering_with_a_deed_keeps_parcel_title_and_asset_separate`.
- A parcel has at most one `CURRENT` title (`land_title_current_per_parcel`, `M/0007`). Not tested.
- Titles and parcels cannot be deleted (`*_no_delete` triggers, `M/0007`). Test:
  `test_titles_and_parcels_are_never_deleted`.
- An asset may exist without a deed (manual onboarding). Test: `test_manual_asset_gets_its_deed_later`.
- Every new deed creates a new parcel row (`_write_title` in `asset/router.py`). Nothing links two rows that
  describe the same land.

### 1.3 Title supersession

The schema supports it: `record_status` is `CURRENT` or `SUPERSEDED`, and a superseded row must name
`superseded_by` (`M/0007`). Readers filter on `CURRENT`. **No application code sets `SUPERSEDED`**, and no test
covers it. A correction instead rewrites the same title and parcel rows, including the deed number; the earlier
values remain only in the `TITLE_CORRECTED` audit event (`put_title`). Corrections are refused once any part of the
deed is verified (`test_deed_corrections_are_allowed_until_a_reviewer_verifies_part_of_it`).

### 1.4 Same deed number: refusal, then a link request

1. Registering or correcting to a number already on file returns 409 `TITLE_ALREADY_REGISTERED`, creates nothing and
   records `TITLE_DUPLICATE_ATTEMPT` (`create_asset`, `put_title`). The answer names no asset or person; it tells
   the user to contact support. Test: `test_the_same_deed_number_twice_is_refused_without_revealing_the_first`
   (registration path; the audit on the correction path is not tested).
2. The web and mobile new-asset screens react to that error (`errTitleTaken`), and the user can then send
   `POST /api/v1/asset-claims`. The API does not turn the refusal into a request by itself.
3. The request creates a `REQUESTED` party relationship and returns no asset id, code, title id or owner name; it
   grants no access until an admin approves it (`request_link` in `asset/requests.py`). Tests in
   `T/test_asset_requests_db.py`: `test_a_request_reveals_nothing_about_the_asset_or_its_owner`,
   `test_the_owner_does_not_see_a_pending_request`, `test_a_verified_request_links_the_requester`.
4. Unknown number: 404 `NO_SUCH_TITLE`. Archived record: 409 `TITLE_ARCHIVED`. Each account gets 5 attempts per
   hour, matched or not, because each answer reveals whether a deed is on file. Tests in
   `T/test_asset_requests_db.py`: `test_unknown_or_malformed_numbers`, `test_an_archived_deed_ends_at_support_instead_of_looping`,
   `test_every_attempt_counts_toward_the_limit`.

### 1.5 One live link per party per asset

A party has at most one `REQUESTED`, `CLAIMED` or `VERIFIED` relationship with an asset, whatever the role: index
`asset_relationship_live_once` on `(asset_id, party_id)` (`M/0022_one_live_link_per_party.py`), with a pre-check in
`request_link`. Tests: `test_one_live_request_per_party_and_asset` in `T/test_asset_requests_db.py`;
`test_a_company_cannot_keep_two_live_requests_for_one_asset` in `T/test_claim_archive_race_db.py`.

### 1.6 Three duplicate classes

After a deed is saved, `_flag_duplicates` (`asset/router.py`) compares it with other `CURRENT` titles **in the same
district or with an identical barcode**. `classify` (`asset/domain.py`) returns the first rule that matches. Text is
compared after Unicode normalisation, case folding and removal of spaces and punctuation (`norm_text`).

| Class | Matched on |
|---|---|
| `EXACT_MATCH` | barcode; or issue number + issue date + district |
| `PROBABLE_DUPLICATE` | cadastral reference + district; or plot number + village (district if either village is unknown) + deed area within 1 % |
| `POSSIBLE_DUPLICATE` | titleholder name + district + deed area within 2 % |

- Flags are stored in `registry.title_duplicate_flag` (`M/0007`) and audited as `TITLE_DUPLICATE_FLAGGED`. Nothing is
  merged or blocked, and the customer sees nothing.
- An admin sees the matches on `GET /api/v1/admin/titles/{id}` and the strongest class in the claim queue
  (`admin_title`, `list_claims` in `asset/admin.py`). A flag has no review state: it cannot be confirmed or dismissed.
- Tests: `test_duplicate_classification_golden_fixtures`, `test_the_strongest_class_wins`,
  `test_comparison_keys_ignore_spacing_case_and_punctuation_only` (`T/test_land_title_domain.py`);
  `test_near_duplicates_are_flagged_for_reviewers_never_merged_or_shown` (`T/test_assets_db.py`).
- Assets without a deed are never compared.

## 2. Gap to the target, and follow-up candidates

Each row is a candidate, not an approved Work Package. D-1 is the tenancy decision and D-7 the property-model
decision (and whether a BPID is wanted with one tenant) in section 3 of the SDD gap analysis. Both need an ADR or an
operator decision; this document takes neither. Sources: SDD `PROPERTY_IDENTITY.md`, gap analysis section 2.12, and
row PROP-04 of `docs/backlog/BPP-DEV-001-gap-analysis.md`.

| ID | Target | Today | Needs first |
|---|---|---|---|
| PI-1 | Opaque BPID in a restricted registry, not disclosed by default | No cross-record identity | D-7, D-1 |
| PI-2 | Deed matching on keyed hashes within a jurisdiction, keys held by a broker, raw numbers tenant-private | Plain-text, globally unique `ltd_number` (conflicts in shape) | D-1, D-7 |
| PI-3 | Tenant-safe matching: independent records per tenant, no hint of another tenant's record or count, equal responses and timing, rate limits | The 409 and the link request say the deed exists; acceptable only with one tenant | D-1 |
| PI-4 | Polygon overlap and pin distance bounded by accuracy as candidate signals; geometry history | One asset point, no parcel polygon (GIS-02) | D-7 |
| PI-5 | Split and merge as acyclic lineage edges with a reviewer reason; old identifiers kept | Supersession columns only, never written | D-7 |
| PI-6 | Candidates carry source, quality and reason; a reviewer confirms or unlinks, reversibly; independent review on conflicts; at most one confirmed link per record; withdrawn evidence triggers re-review | Flags with class and fields only, no decision | D-7 |
| PI-7 | Calibrated candidate scores and thresholds, with real evidence and legal approval; no automatic merge | Fixed rules; no automatic merge (already met) | D-7, legal approval |

## 3. Weaknesses in today's rules (found while reading, not fixed, not reproduced)

These do not depend on D-1 or D-7.

- **F-1, stale flags.** `_flag_duplicates` deletes only rows where the saved title is `title_id`. After a correction,
  a flag another title raised *against* it stays, although `admin_title` and `list_claims` read both directions.
- **F-2, correction race.** `create_asset` turns a lost race on the unique deed number into 409; `put_title` does not
  catch that `IntegrityError`, and no global handler was found, so the likely result is a 500. The caught race in
  `create_asset` also records no `TITLE_DUPLICATE_ATTEMPT`.
- **F-3, unlimited probing.** The 5-per-hour limit covers only `/asset-claims`. Registration and correction also
  reveal whether a deed is on file, with no rate limit found in the API (an upstream limit was not checked).
- **F-4, narrow candidate set.** The barcode pre-filter compares raw text, so a differently spaced barcode in another
  district is never classified. Issue number and date matches are limited to one district.
- **F-5, supersession unused.** A reissued deed has no path: decide whether it supersedes the old title or rewrites it.
