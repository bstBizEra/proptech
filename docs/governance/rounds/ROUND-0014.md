# Round 14 — Asset Registration with the Land Title Deed (2026-10-28)

**Verdict: ADVANCED** · WP-0017 · VS-1 domain core + customer surfaces · S-E4-01..04, S-E5-01..05 DONE (two admin UIs next)

## Delivered

| Layer | What |
| --- | --- |
| DB (migration 0007) | `registry.land_parcel` (Sections 01/06/07; the deed, survey and GIS areas are kept separately), `registry.land_title` (Sections 01/02/08; **LTD number UNIQUE but never the PK**), `registry.title_party` (names as printed; TITLEHOLDER / CO_OWNER / SPOUSE), `registry.land_right` (Section 05), `registry.title_field_verification` (9 domains), `registry.title_duplicate_flag`; `asset.asset` (**no owner column**), `asset.asset_parcel`, `asset.party_relationship` (8 roles; CLAIMED → VERIFIED / REJECTED / ENDED). **Enforced by the database:** no DELETE on titles or parcels; spouse has no share; one titleholder per deed; stated shares ≤ 100 % (trigger); VERIFIED / REJECTED requires a reviewer; the province ⊃ district ⊃ village chain via composite FKs |
| Domain | `canonical_ltd` / `display_ltd` (15 ASCII digits; Lao and full-width digits are refused, not converted), `consistency_warnings`, and `classify` (EXACT / PROBABLE / POSSIBLE, with the matched fields) |
| API | `POST /assets` (one transaction: asset + parcel + title + parties + rights + domain states + duplicate flags + CLAIMED relationship), `GET /assets`, `GET /assets/{id}`, `PUT /assets/{id}/title` (create or correct; locked once any domain is VERIFIED). Admin: `GET /admin/asset-claims`, `POST /admin/asset-claims/{id}/decision`, `GET /admin/titles/{id}` (with duplicates), `POST /admin/titles/{id}/verification`. Evidence: deed images on TITLE and site photos on ASSET; case files for TITLE and ASSET_RELATIONSHIP |
| Web | `/assets` portfolio; `/assets/new`: who/what → location picker → deed **Sections 01–08** (a spouse gets no share field; shares are left blank when unstated; "add the deed later" path); `/assets/[id]`: parties with claim status, the deed, **review status per domain**, location-mismatch warning, correction, deed images and site photos. Header link "ຊັບສິນ". 132 Lao/English strings |

## Rules enforced (and how they are proven)

**Mutation testing.** Each control was removed in turn. **13/13 mutants killed.** One mutant (#3) survived at first: no test covered CLAIMED representatives seeing company assets. A test was added and now kills it.

| # | Control removed | Killed by |
| --- | --- | --- |
| 1 | Company asset needs a VERIFIED mandate | `test_company_assets_need_a_verified_representative` |
| 2 | Only live relationships grant access | `test_a_rejected_claim_removes_access` |
| 3 | CLAIMED representatives don't see company assets | `test_company_assets_are_visible_only_to_verified_representatives` (added) |
| 4 | Duplicate deed-number pre-check and audit | `test_the_same_deed_number_twice_is_refused_without_revealing_the_first` |
| 5 | Ownership claims need a cited document | `test_an_ownership_claim_needs_a_cited_stored_document` |
| 6 | Deed locked once any domain is VERIFIED | `test_deed_corrections_are_allowed_until_a_reviewer_verifies_part_of_it` |
| 7 | Separation of duties on claims | `test_admins_cannot_review_their_own_assets` |
| 8 | Separation of duties on deed fields | `test_admins_cannot_review_their_own_assets` |
| 9 | Location mismatch → REVIEW_REQUIRED | `test_a_number_that_disagrees_with_the_location_is_kept_but_sent_for_review` |
| 10 | Deed documents only for related parties | `test_deed_documents_follow_the_asset` |
| 11 | A correction cannot take another deed's number | `test_a_correction_cannot_take_another_deeds_number` |
| 12 | Duplicate fingerprint flags | `test_near_duplicates_are_flagged_for_reviewers_never_merged_or_shown` |
| 13 | Knowing an asset id grants nothing | `test_knowing_an_asset_id_grants_nothing` (+1) |

**Golden duplicate fixtures (FR-TTL-06):** 12 cases, covering each class, the strongest-wins rule, and the near-misses that must **not** match:

- same issue number with a different date;
- the same cadastral ref in another district;
- the same plot with 5 % area difference;
- the same plot in another village;
- the same holder with 10 % area difference (their second plot);
- missing values on both sides.

## Verification evidence

| Check | Result |
| --- | --- |
| API pytest with PostgreSQL + SeaweedFS + ClamAV | **270 passed**: +32 domain, +30 asset DB |
| API pytest without infrastructure | 141 passed, 48 skipped |
| Migration 0007 | Upgrade, downgrade to 0006 (all 9 tables removed), re-upgrade; offline SQL render |
| Playwright (real Keycloak + API + PostGIS + S3 + ClamAV) | **32/32**, including 4 asset tests: register with deed (spouse without share field), claim status, domain states, deed image scanned clean, correction saved, stranger 404, the same deed typed without spaces refused with no leak, province-digit mismatch flagged |
| Client tests | api-client 45 (+3 error mappings), i18n 3 (+ catalog completeness), mobile 21, web 14 |

### Defects found in-round

1. **`load_title` passed `consistency_warnings` twice.** Fixed before the first run.
2. **The share-total trigger was deferred to commit.** That made it untestable inside rolled-back test transactions, and it would have turned a violation into a 500 at commit. It is now immediate; parties are inserted one by one, so this is equivalent.
3. **Two document-type labels were missing** (`doc_LAND_TITLE_DEED`, `doc_SITE_PHOTO`). A `MessageKey` cast hid this from the typecheck. They are added, with a catalog-completeness test.
4. **Mutant #3 survived** (above). Test added.

A screenshot script "lost" its submit click after taking a full-page screenshot. An A/B check isolated this to the screenshot step in headless Chromium, not the app; the real user path is covered by E2E.

## Decisions

- **Registry boundary (PRD §4.2):** PropTech stores what a customer's deed says, labelled as such on every asset page. A title here is evidence, not a registry record (`data_source = CUSTOMER_ENTRY`).
- **Deed corrections before review are edits in place, with the full before/after in the audit log.** After any domain is VERIFIED, the deed is locked (INV-LTD-06 applies to reviewed data). Legal re-issue (a new LTD number) will use `superseded_by`.
- **The duplicate deed number gets a 409 that reveals nothing.** The claim-existing path (support-mediated linking) is next.
- **LTD segment checks are warnings,** because the PP/DDD/VVVV coding is not confirmed against the NGD codes (EF-16). District codes are absent from the reference data (0/148), so only the province can be checked today.
- **Customers never see near-duplicate signals.** That would be an oracle for someone else's deed.

## Open items (new)

- **EF-16 (external fact):** the official meaning and coding of the LTD segments PP/DDD/VVVV, and whether they equal NGD province/district/village codes.
- **TCP-C3 extended:** native-speaker and legal review of the Lao right-type, acquisition-method and deed-section terms.

## Next action

1. **Admin web UI** for asset claims and per-domain deed review (the API exists; reuse the case file and citations).
2. **Claim-an-existing-asset path** for co-owners and lenders whose deed is already registered.
3. **Mobile asset screens**, then **VS-2 valuation** on registered assets (criteria, POI, comparables).
