# Requirements Traceability Matrix — initial (v1.0.0, WP-0004)

Status vocabulary: **VERIFIED** (evidence exists at exact revision) · PLANNED
(design source exists, no implementation) · DESIGNED (design doc covers it).
This RTM is extended every implementation round; requirements never disappear —
they are superseded with trace.

| Requirement | Design source | Implementation | Verification | Status |
| --- | --- | --- | --- | --- |
| FR-VAL-01 calculation | flow §6, TF-001 §7 | `apps/api/.../valuation_engine/engine.py` | golden vectors GV-001..004; 30-test suite; CI run 32215867787 | **VERIFIED** |
| FR-VAL-02 version+digest binding | TF-001 §7.2 | engine `evaluate()` binds model/ruleset/dataset + input/result digests | `test_valuation_golden_vectors.py` digest assertions | **VERIFIED** (engine level; persistence PLANNED) |
| FR-VAL-03 immutability | flow §6; mandate inv. 11 | engine has no mutation path; DB persistence pending | timestamp-vs-digest test | PARTIAL-VERIFIED |
| FR-VAL-05 reference-price versioning | DB design §valuation | — | — | PLANNED |
| FR-MKT-03..05 multi-source reference price (A-1) | RN-0001 §2; PRD v1.1 | `valuation_engine/market_evidence.py` | `market-evidence-vectors-v1.json` (hand-derived); `test_market_evidence_and_criteria.py` | **VERIFIED** (engine level; persistence PLANNED S-E7-06) |
| FR-MKT-01/02/06 observation capture, no-scraping, contributions (A-1) | RN-0001 | domain type `PriceObservation` only | field validation tests | PARTIAL (API/persistence PLANNED) |
| FR-VAL-07..09 criteria, POI, building (A-1) | flow §6; RN-0001 §4 | `valuation_engine/criteria.py` | catalog/guard/POI/depreciation tests | **VERIFIED** (engine level) |
| FR-VAL-10 range + confidence (A-1) | PRD v1.1 | market range × engine | `test_end_to_end_indicative_value_and_range` | **VERIFIED** (engine level; UI PLANNED VS-5) |
| FR-PRO-02 organization profile (A-1 → P1) | flow §Stage 2 | see FR-PRO-01..03 row | — | SUPERSEDED by the FR-PRO-01..03 row (Round 10) |
| FR-TTL-01..07 title capture + invariants | DB design §5, §7, §12, §32–35 | migration 0007 (`registry.land_parcel/land_title/title_party/land_right/title_field_verification/title_duplicate_flag`); `asset/domain.py`, `asset/router.py`, `asset/admin.py`; web /assets/new deed form (Sections 01–08) | `test_land_title_domain.py` (32, golden duplicate fixtures), `test_assets_db.py` (30, mutation-tested), `e2e/assets.spec.ts` (4) | **VERIFIED (web + API)**: 01 unique 15-digit LTD, never PK; 02 Sections 01–08; 03 parcel≠title≠asset, no deletes; 04 spouse≠co-owner (API + DB); 05 shares ≤100 / NULL (API + DB trigger); 06 EXACT/PROBABLE/POSSIBLE flags, no merge; 07 nine field domains, admin-only VERIFIED; admin web review per section with cited documents (WP-0018, `e2e/admin-assets.spec.ts`) |
| FR-REG-01..04 registration/auth | flow §Stage 1; ADR-0001 | Keycloak realm (registration, lockout 5/15, password policy); API `/me` + `identity_projection.account`; web BFF; mobile PKCE | token + identity-DB tests; Playwright identity journeys incl. lockout; IdP admin readout | **PARTIAL-VERIFIED**: FR-REG-02 (PENDING→ACTIVE on IdP-verified contact) and FR-REG-04 VERIFIED; FR-REG-01 fields/consent and FR-REG-03 SUSPENDED/LOCKED admin transitions PLANNED (C-8, VS-3) |
| FR-AUD-01 audit spine | DB design §36; ADR-0001 §3 | `audit.audit_event` append-only (trigger), `write_audit()` | append-only test (UPDATE/DELETE/TRUNCATE rejected); account events audited | **PARTIAL-VERIFIED**: wired for account events; every later mutation must call it |
| FR-PRO-01..03 profiles | flow §Stage 2; RN-0003 | migrations 0004–0005; `customer/router.py`, `customer/invitations.py`; web /profile, /organizations, /admin, /invitations/accept | `test_profiles_db.py` (24), `test_invitations_db.py` (16; both mutation-tested); `e2e/organizations.spec.ts`, `e2e/admin-invitations.spec.ts` | **VERIFIED (web + API)**: FR-PRO-01 individual (reference side + residential address), FR-PRO-02 organization + mandates + invitation codes (WP-0014), FR-PRO-03 evidence-linked decisions + admin console + history (WP-0014); mobile screens **VERIFIED at screen-test + live-API level** (WP-0015; `apps/mobile/__tests__/customer.test.tsx`), device run open (TCP-C1) |
| FR-REG-01 consent record | ADR-0001 open item | `customer.consent` + `/consents` | DB test; E2E | **VERIFIED** (legal texts EF-13) |
| FR-AST-01..04 assets/portfolio | flow §Stage 4; DB design §23 | migration 0007 (`asset.asset` with no owner column, `asset_parcel`, `party_relationship` with CLAIMED→VERIFIED status); web /assets, /assets/[id] | `test_assets_db.py`, `e2e/assets.spec.ts` | **VERIFIED (web + API)**: 01 typed relationships only; 02 MANUAL and LTD_ID paths, and CLAIM_EXISTING requests (WP-0019, migration 0008, `test_asset_requests_db.py` 12, `e2e/asset-requests.spec.ts` 5: REQUESTED grants no access, hidden from the owner, every attempt rate-limited, reviewer decides from the shared queue); 03 claims CLAIMED until an evidence-linked decision, ownership roles need a cited document; 04 portfolio via live relationships, company assets only for VERIFIED representatives. Admin web queue for claims VERIFIED (WP-0018); mobile VERIFIED (WP-0020: portfolio, detail, registration, requests; `__tests__/assets.test.tsx` 11, live smoke 10/10; document upload on mobile PLANNED) |
| FR-DOC-01..03 documents | TF-001 §10; DB design §18–19 | migration 0006; `evidence/` (content, storage, scanner, router, citations, rescan, provision); web documents panels + admin case file | `test_evidence_db.py` (41, mutation-tested), `test_evidence_integration.py` (8, real SeaweedFS + ClamAV), `e2e/documents.spec.ts` (4) | **VERIFIED (web + API)**: FR-DOC-01 upload/digest/limits/private bucket, FR-DOC-02 60 s signed URLs bound to relationships, FR-DOC-03 scan gate; mobile upload PLANNED (S-E6-04); production encryption-at-rest OPEN (C-9) |
| FR-AUD-01 audit trail | DB design §36; TF-001 §15 | `audit` schema exists | — | SUPERSEDED by the "FR-AUD-01 audit spine" row (Round 9) |
| FR-AUD-02 reference admin | DB design §30; RN-0002 | schema renamed `reference` (migration 0002); effective-dated admin tables; admin write endpoints PLANNED (S-E3-03) | `test_reference_geo.py` history/uniqueness tests | PARTIAL-VERIFIED |
| EC-03 renamed/merged units | DB design §4; RN-0002 | `valid_from/valid_to` + one-current-version unique indexes | `test_renamed_unit_keeps_history`, duplicate-current test | **VERIFIED** |
| FR-PRO-01 address geo-FK (reference side) | RN-0002 §5 | cascading + locate API | `test_cascading_*`, `test_locate_*` | **VERIFIED** (reference side; profile PLANNED) |
| FR-VAL-08 POI proximity from data | RN-0002 | `/reference/poi-proximity` → `poi_proximity_level` | `test_poi_proximity_feeds_criteria_level` | **VERIFIED** (OSM data load pending) |
| NFR-REP-01 reproducibility | mandate inv. 11 | engine determinism | `test_determinism_same_inputs_same_digests` | **VERIFIED** |
| NFR-SEC-02 authz model | TF-001 §9; ADR-0001 | authentication layer done (bearer validation, BFF); resource-level authorization arrives with assets | adversarial token tests | PARTIAL (authn VERIFIED; authz PLANNED with E4) |
| NFR-I18-01 Lao rendering | DB design §31 | — | shaping verification at Stage 5/9 | PLANNED |
| Remaining NFRs | PRD §4 | — | measured at Stages 9/11/13 | PLANNED |
| Governance: no-ticket-no-work | mandate inv. 2 | CI admission gate | negative tests + live CI verdicts | **VERIFIED** |

**Trace-density note:** 4 requirements VERIFIED, 1 partial, 6 groups DESIGNED,
rest PLANNED. The ahead-of-stage engine work is now formally requirement-bound —
resolving the Round-1 observation that verified assets lacked traceability.
