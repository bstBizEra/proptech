# PropTech by BST — Product Requirements Document

**Version:** 1.1.0 · **Status:** BASELINED (BALLOT-0004) + amendment A-1 (operator MVP directive 2026-10-28, BALLOT-0007) · **Date:** 2026-10-28 · **WP:** WP-0004, WP-0007
**Sources:** [charter](../discovery/product-charter.md) · [flow design](../asset-evaluation-flow.md) · [land-title DB design](../land-title-database-design.md) · [TF-001](../technology-freeze.md) · [glossary](../discovery/glossary.md) (binding vocabulary) · [RN-0001 title & price sources](../research/lao-title-and-price-sources.md)
**Threshold tags:** `[SET]` engineering-standard, autonomously set · `[RATIFIED 2026-08-19]` operator-ratified via structured decision (C-5 closed) · `[PROPOSED]` methodology parameter awaiting operator ratification (condition C-6) · targets never silently change — amendments create a new PRD version.

### Change log

| Version | Change | Authority |
| --- | --- | --- |
| 1.0.0 | Baseline | BALLOT-0004 |
| 1.1.0 (A-1) | Operator MVP directive: organization profile promoted to P1. New FR-MKT: multi-source price evidence covering appraisal firms, transactions, portals, social media (Facebook/TikTok) and user-reported prices. Adjustment criteria (road access, land level, flood, shape, utilities, POI proximity), building depreciation and value range + confidence moved from R2/R3 into MVP as FR-VAL-07..09. New AB-09/AB-10, EF-09/EF-10, condition C-6 | Operator directive (product owner, scope authority) + BALLOT-0007 |

## 1. Personas

| Persona | Summary |
| --- | --- |
| Noy — individual owner | Owns titled land + house near Vientiane; smartphone user; Lao-first, minimal English; wants a value estimate and a tidy digital record for a possible loan |
| Somchai — organization representative | Manages several company-owned parcels; needs multi-asset portfolio and representative access |
| Valuation officer (R2+) | Reviews and dispositions evaluations; needs full input transparency |
| Credit officer (R2+, EF-04) | Consumes asset dossiers for collateral decisions |
| Platform admin (BST) | Manages reference data, valuation rules, and operations under audit |

## 2. Capability map and release boundary

**MVP (Release 1)** `[DESIGN-DOC MVP-R1]` + A-1: registration/auth · individual **and organization** profile · create/claim asset · title-deed reference/link (Sections 01–08 capture) · land + location data entry · evidence upload · **multi-source price evidence → versioned zone reference price (A-1)** · **adjustment criteria + building depreciation (A-1)** · price-per-m² indicative valuation **with range and confidence class (A-1)** · portfolio · full audit trail.
**Release 2:** comparables selection, ownership verification, inspection-verified criteria, OSM POI extract (EF-10), barcode/QR deed intake, PDF report (SPK-1), dispute workflow, appraisal-firm partner portal.
**Release 3:** GIS/parcel maps, AVM (ML), institutional workflows/APIs, fraud detection, monitoring/revaluation.
**Out of scope (binding, Mandate §4.2):** certified valuation; ownership proof; registry integration/mutation (EF-05 assumed absent); legal advice; credit decisions; ML valuation in R1 (TF-001 §7).

## 3. Functional requirements — Release 1

Priorities: P1 = release-blocking, P2 = release-target, P3 = deferred-tolerant. All FRs are R1 (reversible implementation) unless marked.

### FR-REG — Registration and authentication

| ID | Requirement (unambiguous statement) | Pri | Acceptance criterion (testable) |
| --- | --- | --- | --- |
| FR-REG-01 | A visitor can create an account with username + mobile number (+ optional email) + password, accepting terms/privacy, choosing Lao or English | P1 | E2E: account created; status PENDING_VERIFICATION; consent record persisted with timestamp + document version |
| FR-REG-02 | Contact verification (OTP or equivalent) transitions the account PENDING_VERIFICATION → ACTIVE | P1 | E2E: unverified account cannot create assets; verified account can |
| FR-REG-03 | Account states PENDING_VERIFICATION / ACTIVE / SUSPENDED / LOCKED / CLOSED with defined transitions; every transition audited | P1 | State-machine test: illegal transitions rejected; audit event per transition |
| FR-REG-04 | Repeated failed logins trigger lockout (5 failures / 15 min `[SET]`); lockout and unlock audited | P1 | Negative test: 6th attempt locked out |

### FR-PRO — Profiles

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-PRO-01 | Individual profile: names (Lao required, English optional), DOB, nationality, ID/passport ref, occupation, contacts, structured address (province/district/village) | P1 | Create/read/update round-trips; Lao text preserved byte-exact; address FK-validated against reference data |
| FR-PRO-02 | Organization profile: legal name (Lao required, English optional), enterprise reg no, tax id, organization type, one or more authorized representatives (each a verified individual profile with an evidence-linked mandate), registered address | **P1 (A-1)** | Same round-trip test for organization; a representative without a mandate record cannot act for the organization |
| FR-PRO-03 | Verification levels BASIC / IDENTITY_VERIFIED / OWNERSHIP_VERIFIED / ENHANCED_DUE_DILIGENCE; level changes only via evidence-linked decision, audited | P1 | Level cannot be self-escalated by profile edit; test proves decision + evidence required |

### FR-AST — Assets and portfolio

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-AST-01 | An ACTIVE user can create an asset; asset–user linkage is only via typed relationship records (OWNER, CO_OWNER, SPOUSE, AUTHORIZED_REPRESENTATIVE, BENEFICIAL_OWNER, BORROWER, VALUATION_REQUESTER, PROPERTY_MANAGER), never a bare user_id on the asset | P1 | Schema test: asset table has no direct owner column; relationship rows carry role + effective dates |
| FR-AST-02 | Asset onboarding paths: manual entry; enter land-title ID; claim existing asset record (barcode/QR and registry search are R2/R3) | P1 | Each path produces an asset with source recorded |
| FR-AST-03 | Ownership claims start PENDING and change state only through evidence-linked verification decisions | P1 | Claim without evidence stays PENDING; state change requires decision record |
| FR-AST-04 | Portfolio view lists the user's assets through active authorized relationships only | P1 | AuthZ test: knowing an asset_id grants nothing (TF-001 §9) |

### FR-TTL — Land-title capture (Sections 01–08)

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-TTL-01 | Title record captures the LTD identifier (canonical 15-char storage, spaced display) as UNIQUE business id, never the PK | P1 | Duplicate LTD id rejected; PK is surrogate |
| FR-TTL-02 | Sections 01–08 capture per the DB design mapping: location/administrative, issue/authority, titleholder, spouse/co-owner, acquisition/rights, parcel registry, survey/boundaries, certification/evidence | P1 | Field inventory test against the §32 mapping; Lao source text never overwritten by transliteration |
| FR-TTL-03 | Parcel ≠ Title ≠ Asset: separate records; superseding a title never deletes parcel or asset | P1 | INV-LTD-03 test |
| FR-TTL-04 | SPOUSE ≠ CO_OWNER: spousal record confers no ownership share | P1 | INV-LTD-05 test |
| FR-TTL-05 | Ownership shares: total ≤ 100%; unknown = NULL, never invented equal split | P1 | INV-LTD-10 property test |
| FR-TTL-06 | Duplicate-deed fingerprint (barcode+cadastral+issue+plot+area+holder) flags EXACT/PROBABLE/POSSIBLE matches; never auto-merges | P1 | Golden duplicate fixtures; merge API absent |
| FR-TTL-07 | Field-level verification states (UNVERIFIED → EXTRACTED → REVIEW_REQUIRED → VERIFIED / REJECTED / SUPERSEDED); customer-entered data never silently becomes VERIFIED | P1 | State test per field domain |

### FR-DOC — Documents and evidence

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-DOC-01 | Upload deed images, photos, ownership documents to object storage: private bucket, sha256 digest, size/type limits, per-record metadata (TF-001 §10 field list) | P1 | Upload round-trip verifies digest; public-URL access test fails |
| FR-DOC-02 | Access to stored objects only via short-lived signed URLs issued by the API to authorized relationships | P1 | Expired/foreign-user URL tests fail closed |
| FR-DOC-03 | Malware-scan status tracked per object; unscanned/infected objects are never served to other users | P2 | Status gate test |

### FR-VAL — Indicative valuation

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-VAL-01 | Deterministic R1 calculation: baseline = eligible area × reference price; adjusted = baseline × ∏(1+rᵢ); indicative = adjusted + building value; exact-decimal, HALF_UP 4dp | P1 | **VERIFIED** — golden vectors GV-001..004, 30-test suite |
| FR-VAL-02 | Every evaluation freezes an immutable asset snapshot; result binds model/ruleset/dataset versions + input/result digests (TF-001 §7.2 artifact list) | P1 | Engine binds versions+digests (**VERIFIED** at engine level); snapshot persistence test at implementation |
| FR-VAL-03 | Issued valuations are immutable; a new request supersedes, never overwrites | P1 | Update path absent; supersession chain test |
| FR-VAL-04 | Every result displays: inputs, adjustments applied, method version, limitations, and the §4.2 indicative-only disclaimer in Lao and English | P1 | UI/content test: disclaimer present on every result surface incl. any export |
| FR-VAL-05 | Reference prices are versioned records with provenance (source, effective dates); calculations bind the exact version used | P1 | Price-change test: old evaluations unaffected, re-evaluation uses new version |
| FR-VAL-07 (A-1) | Adjustment criteria from a versioned catalog (RS-MVP-1.0): ROAD_ACCESS, CORNER_PLOT, LAND_LEVEL (vs. road), FLOOD_EXPOSURE, PLOT_SHAPE, UTILITIES, POI_PROXIMITY. Each applied criterion records code:level, version and rate. Unknown codes/levels are rejected. A stacked factor outside [0.60, 1.30] `[PROPOSED]` routes to professional review instead of issuing a result | P1 | **VERIFIED (engine level)** — `test_market_evidence_and_criteria.py` |
| FR-VAL-08 (A-1) | POI proximity level is derived deterministically from nearest distances per category (market, school, hospital/clinic, main road, bank, government office) with per-category radii `[PROPOSED]` | P1 | **VERIFIED (engine level)** — POI level tests |
| FR-VAL-09 (A-1) | Building value = Σ floor area × replacement cost/m² × max(1 − age/useful life, 20% floor). Useful life by building type `[PROPOSED]`. Replacement cost/m² comes from a versioned, provenance-tagged cost table supplied by the operator, never hardcoded | P1 | **VERIFIED (engine level)** — depreciation test |
| FR-VAL-10 (A-1) | Every result shows an indicative **range** (computed with the zone P25/P75 reference prices) and a **confidence class** HIGH/MEDIUM/LOW. INSUFFICIENT evidence issues no automated value and routes to review | P1 | **VERIFIED (engine level)** — end-to-end range test; UI presentation at VS-5 |
| FR-VAL-06 | Evaluation request lifecycle per design: DRAFT→SUBMITTED→DATA_VALIDATION→(NEEDS_INFORMATION↔)→ELIGIBLE→CALCULATING→EVALUATED→ACCEPTED/DISPUTED…; transitions validated + audited | P2 | State-machine tests incl. illegal transitions |

### FR-MKT — Market price evidence (A-1)

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-MKT-01 | A price observation records zone, source class (APPRAISER_FIRM / RECORDED_TRANSACTION / PORTAL_LISTING / SOCIAL_LISTING / USER_REPORTED), price basis (APPRAISED / TRANSACTION / ASKING), unit price per m², currency, observed date, verification state, contributor and source reference (URL, report no. or evidence object) | P1 | Domain validation tests: non-positive or float prices are rejected; required ids are enforced |
| FR-MKT-02 | Social-media and portal observations are entered by a person (analyst or user). Each entry carries the post URL and a screenshot as evidence. **No automated scraping** of Facebook, TikTok or other platforms (RN-0001 §2, EF-09). Stored screenshots have seller personal identifiers redacted before reuse | P1 | No crawler component exists (architecture review). Submission API requires the evidence object. Redaction status field is gated before any non-owner display |
| FR-MKT-03 | Zone reference price = weighted median of basis-adjusted unit prices. Weights come from source class × verification state. Asking prices are discounted to transaction basis. Range = weighted P25..P75. Ruleset MKT-R1-1.0 `[PROPOSED]` | P1 | **VERIFIED (engine level)** — hand-derived vector `market-evidence-vectors-v1.json` |
| FR-MKT-04 | Eligibility: rejected, stale (> 730 days `[PROPOSED]`), future-dated, wrong-zone and wrong-currency observations are excluded, with a recorded reason. Each contributor counts once per zone (latest observation). Fewer than 3 eligible observations → INSUFFICIENT, no reference price | P1 | **VERIFIED (engine level)** — exclusion, flooding and insufficiency tests |
| FR-MKT-05 | Each aggregation is a versioned market dataset bound by a digest over its eligible evidence. Valuations bind that digest as `market_dataset_version` (FR-VAL-02/05) | P1 | **VERIFIED (engine level)** — order-independence + digest pin; persistence at VS-2 |
| FR-MKT-06 | Users may contribute a price (own sale, offer received, neighbour's sale) under consent. Contributions start UNVERIFIED and are verified only through an evidence-linked analyst decision | P2 | Contribution without evidence stays UNVERIFIED; state change requires decision record |

### FR-AUD — Audit and administration

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-AUD-01 | Append-only audit events (actor, role, action, resource, before/after, reason, correlation, timestamp) for all security- and business-relevant mutations | P1 | SI-7: 100% coverage of the enumerated action list; no update/delete on audit rows |
| FR-AUD-02 | Reference-data administration (provinces/districts/villages, land types, criteria) is role-gated, versioned (valid_from/to), audited | P1 | Non-admin mutation fails; history preserved |

## 4. Non-functional requirements — Release 1

| ID | Requirement | Threshold | Tag |
| --- | --- | --- | --- |
| NFR-AVL-01 | Service availability (pilot, monthly) | ≥ 99.5% | `[RATIFIED 2026-08-19]` |
| NFR-PRF-01 | API read latency | p95 < 500 ms | `[SET]` |
| NFR-PRF-02 | Valuation calculation server-side | p95 < 5 s | `[SET]` |
| NFR-PRF-03 | Concurrent active users (pilot capacity) | ≥ 100 without degradation beyond NFR-PRF-01 | `[RATIFIED 2026-08-19]` |
| NFR-REL-01 | API error rate (5xx) | < 1% of requests | `[SET]` |
| NFR-REC-01 | Recovery time objective | ≤ 4 h | `[RATIFIED 2026-08-19]` |
| NFR-REC-02 | Recovery point objective (backup cadence) | ≤ 24 h | `[RATIFIED 2026-08-19]` |
| NFR-SEC-01 | Security posture | OWASP ASVS Level 2 orientation; TF-001 §9/§15 controls mandatory; zero critical/high unresolved at release | `[SET]` |
| NFR-SEC-02 | AuthZ correctness | 100% of resource endpoints enforce relationship-based access; cross-user negative tests pass | `[SET]` |
| NFR-PRV-01 | Privacy | Data minimization per field justification table (Stage 6); consent recorded before processing; retention classes assigned | `[SET]` |
| NFR-I18-01 | Bilingual UI Lao/English; Lao script renders correctly (shaping-verified) on all screens and outputs | 100% of user-facing surfaces | `[SET]` |
| NFR-ACC-01 | Web accessibility | WCAG 2.1 AA on critical journeys | `[RATIFIED 2026-08-19]` |
| NFR-DQ-01 | Title-record field validity (SI-5) | ≥ 90% of VERIFIED-state fields pass validation rules | `[RATIFIED 2026-08-19]` |
| NFR-DQ-02 | Duplicate-flag precision (SI-6) | ≥ 80% on curated fixture set | `[RATIFIED 2026-08-19]` |
| NFR-REP-01 | Valuation reproducibility (SI-4) | 100% byte-identical recomputation | `[SET — mandate-fixed]` |

## 5. Abuse and edge cases (bind to adversarial tests)

| ID | Scenario | Countering requirements |
| --- | --- | --- |
| AB-01 | False ownership claim on someone else's asset | FR-AST-03, FR-PRO-03, FR-AUD-01 |
| AB-02 | Same deed registered twice (fraud or error) | FR-TTL-06 |
| AB-03 | Valuation gaming via manipulated inputs/repeated tweaking | FR-VAL-02/03/05 (immutable versions expose the trail), audit |
| AB-04 | Asset-id enumeration to view others' property | FR-AST-04, NFR-SEC-02 |
| AB-05 | Bot mass-registration | FR-REG-02/04 + rate limiting (TF-001 §15) |
| AB-06 | Document exfiltration via URL sharing | FR-DOC-02 short expiry |
| AB-07 | Misrepresenting output as official appraisal | FR-VAL-04 disclaimer; §4.2 binding copy |
| AB-08 | Admin insider silently editing reference prices | FR-AUD-02, FR-VAL-05 versioning |
| AB-09 (A-1) | Price poisoning: one actor floods a zone with fake high or low prices to move the reference | FR-MKT-04 (one contributor = one vote), FR-MKT-03 (low weight for unverified/social), FR-VAL-07 guard band |
| AB-10 (A-1) | Unlawful data acquisition: scraping social platforms against their terms, or storing sellers' personal data | FR-MKT-02 (manual entry, redaction), EF-09 |
| EC-01 | Deed without stated ownership percentages | FR-TTL-05 (NULL, no invention) |
| EC-02 | Parcel with deed/survey/GIS area disagreement | Three values stored + variance surfaced (DB design §6) |
| EC-03 | Administrative unit renamed/merged since issue | Effective-dated geo reference data |

## 6. Release hypothesis and KPI framework

**Hypothesis (R1):** verified Lao property owners will complete self-service asset registration and accept indicative valuations when the flow is bilingual, transparent, and free — measured against the targets below; falsified/confirmed via C-4 experiments (EF-01).

| KPI | Target | Tag |
| --- | --- | --- |
| SI-1 registration completion | ≥ 60% | `[RATIFIED 2026-08-19]` |
| SI-2 asset registration depth | ≥ 50% of assets with title link + ≥1 document | `[RATIFIED 2026-08-19]` |
| SI-3 self-evaluation completion | ≥ 70% | `[RATIFIED 2026-08-19]` |
| SI-4 reproducibility | 100% | fixed |
| SI-5 title-data validity | ≥ 90% | `[RATIFIED 2026-08-19]` (mirrors NFR-DQ-01) |
| SI-6 duplicate precision | ≥ 80% | `[RATIFIED 2026-08-19]` (mirrors NFR-DQ-02) |
| SI-7 audit completeness | 100% | fixed |

## 7. Dependencies, constraints, open facts

TF-001 frozen stack (modular monolith; identity decision C-2 open at Stage 4).
EF-01..07 register (charter) carries into this PRD unchanged; EF-02/EF-05
remain EXTERNAL_AUTHORITY_REQUIRED and gate launch decisions, not build.

**A-1 additions:**
- **EF-09** — legal position on using social-media listing content (Facebook/TikTok
  terms; Lao Law No. 25/NA on electronic data). Status: EXTERNAL_AUTHORITY_REQUIRED.
  It gates *production use* of SOCIAL_LISTING evidence; build and test proceed.
- **EF-10** — OSM ODbL compliance plan for a POI extract (R2). Status: UNVERIFIED.
- **EF-11** — building replacement-cost table per m² by type and province, with
  provenance. Owned by the operator or a partner appraisal firm. Until it exists,
  building value is entered per evaluation by a reviewer.
- **Condition C-6** — operator ratification of every `[PROPOSED]` methodology
  parameter: the MKT-R1-1.0 weights, asking discount, age limit and confidence
  thresholds, and the RS-MVP-1.0 rates, guard band, POI radii and useful lives.
  Required before Stage 9 valuation acceptance. Build proceeds against the
  versioned values.

## 8. Change note — no admin review for customer data (WP-0125, 2026-12-03)

- **Reason:** operator decision in session on 2026-12-03: "To add a property, admin do not need to review the data. To update profile or user data, admin do not need to review the data. Skip review function. Focus on Web App." The operator chose: remove the review gates and label customer data as self-declared, hide the claim and verification desks, and keep refusing a deed number that is already registered.
- **What changes:**
  - FR-VAL eligibility: a valuation runs on a claimed relationship and a deed that no reviewer rejected. Each result lists `UNVERIFIED_OWNERSHIP` and `UNVERIFIED_DEED` as limitations whenever those facts are unreviewed.
  - FR-PRO-02: a claimed (unverified) representative may register and see company assets and manage invitations.
  - Admin web: the dashboard of review queues and the Verification and Asset claims desks leave the staff sidebar. `/admin` opens the asset register.
  - Customers are no longer offered a link request for a deed that is already registered; the message points to support.
- **What stays:**
  - FR-AST-03, FR-PRO-03, FR-TTL-06 and FR-TTL-07 hold: nothing becomes VERIFIED without an evidence-linked decision. Customer-entered data is shown as entered and unchecked.
  - The review endpoints and the database rules are unchanged, so review can return without a migration.
- **Benefit of the old phase:** every valuation rested on reviewed facts, and AB-01 (a false ownership claim) was stopped before a value was issued.
- **Expected outcome:** customers add property, edit profiles and get indicative valuations with no admin wait. The labels and limitations say plainly what nobody checked.
- **Risk accepted by the operator:** AB-01 and threat D-5 (a false claim) are no longer blocked before valuation; they are disclosed on the result instead. A false company representative can act for the company until a mandate is revoked.
