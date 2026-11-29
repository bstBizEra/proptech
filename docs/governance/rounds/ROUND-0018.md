# Round 18 — VS-2 Indicative Valuation on Verified Assets (2026-10-28)

**Verdict: ADVANCED** · WP-0021 · S-E7-01, 02, 03, 06 and 07 complete. VS-2 wires the already-verified engine to durable, immutable records.

## Delivered

| Part | What |
| --- | --- |
| Schema (migration 0009) | `valuation.price_observation`: analyst-entered. The **maker cannot be the checker** (database CHECK). A price is decided once, and its evidence can never be edited (trigger). A listing is verified only with a cited screenshot confirmed as redacted. `valuation.market_dataset` and `valuation.evaluation`: **no UPDATE, DELETE or TRUNCATE**. A review outcome can never carry a figure (CHECK). New evidence subject PRICE_OBSERVATION and document type MARKET_EVIDENCE. Downgrade tested |
| Market evidence API | Analysts record a price (zone, source, basis, price, date, contributor, reference). Another analyst verifies it on cited, scan-clean evidence attached to that price, or rejects it. Zone preview |
| Valuation API | **Eligibility**: the relationship must be VERIFIED, and the deed's TITLE_IDENTITY, LOCATION and PARCEL_REGISTRY must be VERIFIED. Otherwise 409 with the exact missing list. **Request**: six declared criteria; POI level derived from map data; village zone first, then the district. The engine runs at the reference price, P25 and P75. One immutable record is stored, with snapshot, criteria, limitations, all versions and digests. It supersedes the previous one. **Detail**: re-runs the engine on the stored inputs and reports whether the result is identical |
| Web | Asset page: what is missing, or the six questions, and the valuation history. Result page: bilingual notice, value, range, confidence, inputs, adjustments, limitations, versions and fingerprints, and the reproducibility check. `/admin/market` for makers and checkers. Review queue on `/admin` |

## Control design

| Risk | Control | Proof |
| --- | --- | --- |
| A value on unverified facts | Refused until relationship plus deed identity, location and area are verified | DB test, E2E, 2 mutants |
| Insider moves the reference price (AB-08) | Maker ≠ checker in the API **and** the database; decided once; cited evidence | DB tests, 3 mutants |
| Price poisoning (AB-09) | One normalised contributor = one vote. Unconfirmed social or portal posts never count | DB test, 2 mutants |
| Personal data in listing screenshots (FR-MKT-02) | Verifying a listing needs a URL, a cited screenshot and a redaction confirmation (DB-enforced) | DB test, mutant |
| Guessed figures | INSUFFICIENT evidence, guard band, or buildings without the EF-11 cost table → REVIEW_REQUIRED with **no figure** | DB tests (including a DB constraint test), mutant |
| Silent change of history (FR-VAL-03) | Immutable rows; supersession chain; the first figure is unchanged after the market moves | DB and E2E, mutant |
| Irreproducible results (FR-VAL-02) | Recompute = stored; tampering detected | DB test, mutant |
| Misrepresentation (AB-07) | Lao and English notice on every result and review page | E2E |
| Gaming by repetition (AB-03) | 10 per account per day, review outcomes included; every request audited | DB test, mutant |

## Verification evidence

| Check | Result |
| --- | --- |
| API (real PostGIS + S3 + ClamAV) | **306 passed**, 20 new in `test_valuation_db.py`. Hand-derived: 600.5 m² × 1.10M × 1.10 = 726,605,000; range 660.55M–792.66M; MEDIUM |
| Mutation testing | **15/15 killed**. A first pass left one survivor (citing another price's document); a test was added and it is now killed |
| Playwright | **48/48**, 6 new: missing list → reviewer verifies → maker records, uploads and cannot decide → checker verifies on the cited report → zone 1.10M (1.00–1.20M) → owner gets **1,089,000,000 LAK** (990M–1,188M, MEDIUM) with the notice in both languages → poor site answers go to review with no figure → the first value is unchanged and marked superseded → stranger gets 404 → reviewers see the case. **Two consecutive runs** give identical figures |
| Clients | Typecheck clean; api-client 65, i18n 3, web 14, mobile 32 |

## CI correction (same round)

The first CI run on `e8df289` failed **1 of 182** database tests. `test_a_price_is_verified_only_on_its_own_scan_clean_evidence` read the first row of a list ordered by `created_at`. Inside one test transaction, `now()` gives both rows the same timestamp, so the order was arbitrary; it passed locally and failed in CI.

Root cause and fix:

- `price_observation.created_at` now defaults to `clock_timestamp()` (true insertion order), as `evaluation.created_at` already did.
- Both list queries add `id` as a deterministic tie-break.
- The test asserts on the set of IDs, not on list position.

API suite: 307 passed locally after the fix.

Also observed: on the long-lived dev database, `downgrade 0009` is **refused** while MARKET_EVIDENCE documents exist. The document-type constraint cannot be narrowed under data that uses it. This is the intended data-preserving behaviour; the rollback proof stays the CI empty-database round-trip.

## Open items

| Item | Type | Release condition |
| --- | --- | --- |
| **C-6**: PROPOSED method parameters (criteria rates, guard band, POI radii, MKT weights and thresholds) | External authority (operator) | Operator ratifies or amends the values. Every result already carries the PROPOSED_METHOD_PARAMETERS limitation. Blocks Stage 9 valuation acceptance, not build |
| **EF-11**: building replacement-cost table | External fact | A provenance-tagged table per province and type. Until then, buildings → review |
| **EF-09**: legal position on social-media listing content | External authority | Gates production use of SOCIAL_LISTING evidence; build and test proceed |
| **TCP-C3**: Lao legal wording, now including the valuation notice | External review | Native-speaker and legal review |
| Professional review decision flow; mobile valuation screens; PDF export | Next WPs | — |

## Next action

1. **Professional review workflow** for REVIEW_REQUIRED evaluations: a reviewer issues or declines, maker-checker, building value entered per evaluation until EF-11.
2. **Mobile valuation screens**: eligibility, questions, result with the notice.
3. **Mobile deed capture**: camera and file upload.
