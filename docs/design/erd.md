# PropTech ER Diagram (logical, MVP Release 1)

**WP-0009** · 2026-10-28 · Data Architect · Sources: [DB design](../land-title-database-design.md), [TF-001 §6](../technology-freeze.md), [PRD v1.1](../prd/prd.md), migration `0002`
**Status per entity:** `IMPLEMENTED` exists in a migration · `DESIGNED` specified, not yet migrated.

Conventions (TF-001 §6.2, binding): UUID primary keys. Business identifiers such as
the LTD title number are UNIQUE but never the PK. Tenant-scoped tables carry
`tenant_id`, audit columns and `record_version`. Reference rows are effective-dated
(`valid_from`/`valid_to`). Geometry is EPSG:4326. Names follow the TF-001 schemas
(`reference`, `customer`, `registry`, `asset`, `valuation`, `market`, `evidence`,
`audit`, …). Mermaid entity names use `schema_table`. Rendered PNGs (generated with
mermaid-cli 11.4.2 from the blocks below) are in [`erd/`](erd/).

## 1. Reference geography and location (IMPLEMENTED — migration 0002)

```mermaid
erDiagram
    reference_admin_province ||--o{ reference_admin_district : contains
    reference_admin_district ||--o{ reference_admin_subdistrict : "optionally groups"
    reference_admin_district ||--o{ reference_admin_village : contains
    reference_admin_subdistrict |o--o{ reference_admin_village : "optional tier"

    reference_admin_province {
        uuid id PK
        text iso_3166_2 "unique while current"
        char2 province_code "UNVERIFIED until EF-12"
        text name_lo
        text name_en
        multipolygon boundary "union of NGD districts"
        date valid_from
        date valid_to
        text source_id
        text verification_status
    }
    reference_admin_district {
        uuid id PK
        uuid province_id FK
        text district_code
        text name_lo "gap: EF-12"
        text name_en
        multipolygon boundary "NGD CC BY IGO"
        date valid_from
        date valid_to
    }
    reference_admin_subdistrict {
        uuid id PK
        uuid district_id FK
        text kind "TASSENG | VILLAGE_CLUSTER"
        text name_lo
        text name_en
    }
    reference_admin_village {
        uuid id PK
        uuid district_id FK
        uuid subdistrict_id FK "same district enforced"
        text village_code
        text name_lo
        text name_en
        point location
        multipolygon boundary
    }
    reference_poi {
        uuid id PK
        text category "MARKET SCHOOL HOSPITAL_OR_CLINIC BANK GOVERNMENT_OFFICE"
        point location
        text license "ODbL-1.0"
        text source_feature_id "osm type/id"
    }
    reference_main_road {
        uuid id PK
        text road_class "TRUNK PRIMARY SECONDARY"
        multilinestring geom
        text license "ODbL-1.0"
    }
```

`reference_poi` and `reference_main_road` have no foreign keys. They are joined
**spatially** (distance to an asset location), and their licence stays separate (RN-0002 §2).

## 2. Parties, profiles, assets and land titles (IMPLEMENTED — migrations 0004–0007; WP-0013..0017)

Implementation notes (WP-0017), where the build differs from the diagram below:
- `asset_ownership_claim` is folded into `asset.party_relationship.status` (CLAIMED → VERIFIED / REJECTED /
  ENDED), the same pattern as representative mandates: one row per party and role, one state machine.
- `registry_title_party` stores names **as printed** (`name_lo`), with `party_id` set only when a printed
  name is identified as a PropTech party (INV-LTD-04/08). Roles are TITLEHOLDER, CO_OWNER and SPOUSE.
- Field-level review lives in `registry.title_field_verification` (nine domains), and near-duplicates in
  `registry.title_duplicate_flag`. `registry_encumbrance`, `asset_building` and `asset_site_attributes` are not
  built yet (Section 09 and VS-2).

```mermaid
erDiagram
    identity_account ||--|| customer_party : "acts as"
    customer_party ||--o| customer_person : "is a"
    customer_party ||--o| customer_organization : "is a"
    customer_organization ||--o{ customer_representative_mandate : authorizes
    customer_person ||--o{ customer_representative_mandate : "holds"
    customer_party ||--o{ customer_address : has
    reference_admin_village ||--o{ customer_address : "located in"
    customer_party ||--o{ customer_consent : gives
    customer_party ||--o{ customer_verification_decision : "verified by"

    customer_party ||--o{ asset_party_relationship : "typed role"
    asset_asset ||--o{ asset_party_relationship : "linked via"
    asset_asset ||--o{ asset_asset_parcel : covers
    registry_land_parcel ||--o{ asset_asset_parcel : "part of"
    registry_land_parcel ||--o{ registry_land_title : "titled by"
    registry_land_title ||--o{ registry_title_party : names
    customer_party ||--o{ registry_title_party : "appears as"
    registry_land_title ||--o{ registry_land_right : grants
    registry_land_title ||--o{ registry_encumbrance : "burdened by"
    registry_land_title |o--o| registry_land_title : supersedes
    reference_admin_village ||--o{ registry_land_parcel : "located in"
    asset_asset ||--o{ asset_building : has
    asset_asset ||--o{ asset_site_attributes : "criteria facts"
    asset_asset ||--o{ asset_ownership_claim : "claimed by"

    identity_account {
        uuid id PK
        text username UK
        text mobile UK
        text status "PENDING_VERIFICATION ACTIVE SUSPENDED LOCKED CLOSED"
        text preferred_language "lo | en"
    }
    customer_party {
        uuid id PK
        text party_type "PERSON | ORGANIZATION"
        text verification_level "BASIC IDENTITY_VERIFIED OWNERSHIP_VERIFIED EDD"
    }
    customer_person {
        uuid party_id PK
        text name_lo
        text name_en
        date date_of_birth
        text nationality
        text id_document_ref
    }
    customer_organization {
        uuid party_id PK
        text legal_name_lo
        text legal_name_en
        text enterprise_reg_no UK
        text tax_id
        text organization_type
    }
    customer_representative_mandate {
        uuid id PK
        uuid organization_party_id FK
        uuid person_party_id FK
        uuid evidence_document_id FK
        date valid_from
        date valid_to
    }
    customer_address {
        uuid id PK
        uuid party_id FK
        uuid village_id FK
        text address_line
        point location
    }
    asset_asset {
        uuid id PK
        text asset_type "LAND | LAND_AND_BUILDING | CONDO"
        text onboarding_source "MANUAL | LTD_ID | CLAIM"
        point location "map pick, user-confirmed"
    }
    asset_party_relationship {
        uuid id PK
        uuid asset_id FK
        uuid party_id FK
        text role "OWNER CO_OWNER SPOUSE AUTHORIZED_REP BENEFICIAL_OWNER BORROWER VALUATION_REQUESTER PROPERTY_MANAGER"
        date effective_from
        date effective_to
    }
    asset_ownership_claim {
        uuid id PK
        uuid asset_id FK
        uuid party_id FK
        text status "PENDING VERIFIED REJECTED"
    }
    registry_land_parcel {
        uuid id PK
        uuid village_id FK
        text cadastral_ref
        numeric deed_area_sqm
        numeric survey_area_sqm
        numeric gis_area_sqm
        multipolygon geometry
    }
    registry_land_title {
        uuid id PK
        char15 ltd_number UK "display: xxxxxx xx xxx xxxx"
        uuid parcel_id FK
        text barcode
        date issue_date
        text issuing_authority
        text status "CURRENT SUPERSEDED CANCELLED"
        uuid superseded_by FK
    }
    registry_title_party {
        uuid id PK
        uuid title_id FK
        uuid party_id FK
        text role "TITLEHOLDER CO_OWNER SPOUSE"
        numeric share_pct "NULL if unstated"
    }
    registry_land_right {
        uuid id PK
        uuid title_id FK
        text right_type
        text acquisition_method
        date term_end "foreign/lease rights"
    }
    registry_encumbrance {
        uuid id PK
        uuid title_id FK
        text encumbrance_type "MORTGAGE LEASE RESTRICTION"
        text holder
        date registered_on
    }
    asset_building {
        uuid id PK
        uuid asset_id FK
        text building_type "RC MIXED WOOD LIGHT"
        numeric floor_area_sqm
        int year_built
    }
    asset_site_attributes {
        uuid id PK
        uuid asset_id FK
        text road_access
        bool corner_plot
        text land_level "vs road"
        text flood_exposure
        text plot_shape
        text utilities
        text verification_status
    }
```

## 3. Market evidence and valuation (IMPLEMENTED — migrations 0009–0010, WP-0021/0022; domain logic WP-0008)

```mermaid
erDiagram
    reference_admin_district ||--o{ valuation_price_observation : "priced in"
    reference_admin_village |o--o{ valuation_price_observation : "priced in (optional)"
    valuation_price_observation ||--o{ evidence_document_link : "report / contract / redacted screenshot"
    valuation_price_observation }o--|| identity_account : "maker"
    valuation_price_observation }o--o| identity_account : "checker (≠ maker)"
    valuation_market_dataset }o--o{ valuation_price_observation : "observation_ids (eligible)"
    asset_asset ||--o{ valuation_evaluation : "valued"
    customer_party ||--o{ valuation_evaluation : "requested by"
    valuation_evaluation }o--o| valuation_market_dataset : "binds digest"
    valuation_evaluation |o--o| valuation_evaluation : supersedes
    valuation_evaluation ||--o{ valuation_review_proposal : "review case (REVIEW_REQUIRED)"
    valuation_review_proposal ||--o| valuation_review_decision : "decided once by another reviewer"
    valuation_review_decision |o--o| valuation_evaluation : "approval issues (PROFESSIONAL_REVIEW)"

    valuation_price_observation {
        uuid id PK
        uuid district_id FK
        uuid village_id FK "null = district-wide"
        text source_class "APPRAISER_FIRM RECORDED_TRANSACTION PORTAL_LISTING SOCIAL_LISTING USER_REPORTED"
        text price_basis "APPRAISED TRANSACTION ASKING"
        numeric unit_price
        text currency "LAK USD THB"
        date observed_on
        text contributor "one vote per normalised name"
        text source_reference "report no, contract no or post URL"
        text verification "UNVERIFIED VERIFIED REJECTED (decided once)"
        bool redaction_confirmed "listings: required to verify"
        uuid_array cited_document_ids
    }
    valuation_market_dataset {
        uuid id PK
        char64 dataset_digest UK
        text ruleset_version "MKT-R1-1.0"
        text zone_level "VILLAGE DISTRICT"
        date as_of
        text confidence "HIGH MEDIUM LOW INSUFFICIENT"
        numeric reference_unit_price
        numeric range_low
        numeric range_high
        jsonb excluded "id + reason"
        uuid_array observation_ids
    }
    valuation_evaluation {
        uuid id PK
        text evaluation_no UK "EV-XXXXXXXX"
        text outcome "ISSUED REVIEW_REQUIRED"
        text review_reason
        uuid supersedes_id UK
        jsonb snapshot "frozen asset + deed facts"
        char64 snapshot_digest
        jsonb criteria "six declared + POI derived"
        text_array limitations
        text model_version "R1-DETERMINISTIC-1.0"
        text ruleset_version "RS-MVP-1.0"
        numeric eligible_area_sqm
        numeric indicative_value
        numeric range_low_value
        numeric range_high_value
        char64 input_digest
        char64 result_digest
        uuid review_proposal_id UK "PROFESSIONAL_REVIEW only"
    }
    valuation_review_proposal {
        uuid id PK
        uuid evaluation_id FK
        text kind "ISSUE DECLINE"
        jsonb criteria "confirmed levels"
        numeric reference_unit_price
        numeric range_low_unit_price
        numeric range_high_unit_price
        numeric building_value "until EF-11"
        text confidence
        text decline_reason
        uuid_array cited_document_ids
        uuid proposed_by_account
    }
    valuation_review_decision {
        uuid proposal_id PK "FK with proposed_by_account"
        uuid proposed_by_account
        uuid decided_by_account "≠ proposed_by_account"
        text decision "APPROVE RETURN"
        uuid resulting_evaluation_id UK
    }
```

Professional review (migration 0010, WP-0022) adds the proposal and decision tables, append-only. An approval creates a new evaluation; nothing is updated.

Deviations from the earlier design, decided in WP-0021:

- **Zones are reference units** (a village, else the whole district), not a separate zone table. Polygons can come later without changing evaluations, because each evaluation binds its dataset digest.
- **Request, snapshot and result are one immutable row.** The R1 lifecycle has no intermediate states worth storing; a professional-review workflow (REVIEW_REQUIRED → decided) is the next step.
- **Rulesets are versioned in code** (RS-MVP-1.0, MKT-R1-1.0) and bound by name on every evaluation. A ruleset table follows C-6 ratification.
- **No building cost table yet (EF-11).** Assets with buildings go to review.

## 4. Cross-cutting: evidence and audit (IMPLEMENTED — VS-0 audit spine; VS-4 documents in migration 0006, WP-0016)

```mermaid
erDiagram
    evidence_document ||--o{ evidence_document_link : "attached to"
    audit_audit_event }o--|| identity_account : "actor"

    evidence_document {
        uuid id PK
        text object_key "private bucket"
        char64 sha256
        text media_type
        bigint size_bytes
        text scan_status "PENDING CLEAN INFECTED"
        text classification
    }
    evidence_document_link {
        uuid document_id FK
        text subject_type "TITLE ASSET OBSERVATION MANDATE CLAIM"
        uuid subject_id
        text purpose
    }
    audit_audit_event {
        uuid id PK
        timestamptz occurred_at
        uuid actor_account_id FK
        text actor_role
        text action
        text resource_type
        uuid resource_id
        jsonb before
        jsonb after
        text reason
        uuid correlation_id
    }
```

`audit_audit_event` is append-only (no UPDATE/DELETE grants) and is written for every
mutation in diagrams 1–3, including reference-data admin changes (FR-AUD-01/02).

## 5. Notifications (IMPLEMENTED — migration 0011, WP-0025)

```mermaid
erDiagram
    identity_projection_account ||--o{ outbox_notification : "recipient (only they can list or mark)"
    identity_projection_account ||--o{ staff_role_grant : "granted (never by or to oneself)"
    staff_role_grant {
        uuid id PK
        uuid account_id FK "the person granted"
        text role "valuation_officer only (platform_admin stays IdP-only)"
        text status "PROPOSED ACTIVE REJECTED REVOKED (trigger: forward only)"
        uuid proposed_by_account FK "≠ account_id"
        uuid decided_by_account FK "≠ proposer, ≠ account_id"
        uuid revoked_by_account FK
        text proposal_reason
        text decision_reason
        text revocation_reason
    }
    outbox_notification {
        uuid id PK
        uuid recipient_account FK
        text kind "ASSET_CLAIM_DECIDED | ASSET_REQUEST_DECIDED | ASSET_PARTY_ADDED | MANDATE_DECIDED | VALUATION_REVIEWED | STAFF_ROLE_DECIDED (0015)"
        text outcome "VERIFIED | REJECTED | ENDED | REVOKED | ISSUED | DECLINED"
        uuid subject_id "relationship, mandate, review case or staff role grant"
        text link_type "ASSET | EVALUATION | ORGANIZATION, null on refusals"
        uuid link_id
        timestamptz created_at
        timestamptz read_at "set once"
    }
```

Reference-data administration (migration 0014, WP-0033):

```mermaid
erDiagram
    reference_admin_province ||--o{ reference_admin_unit_revision : "history (unit_level province)"
    reference_admin_district ||--o{ reference_admin_unit_revision : "history (unit_level district)"
    reference_admin_village ||--o{ reference_admin_unit_revision : "history (unit_level village)"
    identity_projection_account ||--o{ reference_admin_unit_revision : "changed by"
    reference_admin_unit_revision {
        uuid id PK
        text unit_level "province | district | village"
        uuid unit_id "the unit keeps its id across corrections"
        int record_version "UNIQUE with level + unit; +1 per governed change"
        text action "CREATED CORRECTED RETIRED VERIFIED REJECTED"
        jsonb before "governed fields (no boundary)"
        jsonb after
        text reason "≥ 3 characters"
        uuid changed_by_account FK
        timestamptz changed_at
    }
```

A trigger on the three unit tables refuses any change to a governed field (names, code, village point,
validity, verification status) unless `proptech.actor` and `proptech.reason` are set for the transaction
and `record_version` rises by one, and writes the revision itself; boundary-only refreshes by the official
loaders pass. DELETE and TRUNCATE are refused on the units and on the revision table, which is append-only.
Rejected villages are excluded from the public list and map pick.

Push (migration 0012, WP-0026): `outbox_push_device` (account, platform, Expo token — one live owner
per token, revoked SIGNED_OUT / NOT_REGISTERED / MOVED / LIMIT) and `outbox_push_dispatch`
(one row per notification: PENDING → SENT / FAILED / NO_DEVICE / READ / STALE; terminal states final,
no TRUNCATE). Delivery is off until a provider credential exists.

Written in the decision's own transaction. Codes only — no reviewer text. A link only on an
openable outcome (CHECK), so a refused link request never names its asset. Append-only except
`read_at`, once (trigger). UNIQUE (recipient, kind, subject, outcome) makes producers idempotent.

## Key invariants this model enforces

| Invariant | Where |
| --- | --- |
| Parcel ≠ Title ≠ Asset (INV-LTD-03) | Three tables; `asset_asset_parcel` join; title supersession never deletes |
| No owner column on asset (FR-AST-01) | Ownership only via `asset_party_relationship` / `registry_title_party` |
| SPOUSE ≠ CO_OWNER, shares ≤ 100%, unknown = NULL (INV-LTD-05/10) | `registry_title_party.role`, `share_pct` |
| Village must be in its district's sub-district | Composite FK (implemented) |
| Valuations immutable, reproducible (Inv. 11) | Snapshot + digests + `superseded_by`; result binds dataset digest and ruleset version |
| One contributor per zone counts once (AB-09) | Enforced in aggregation (`market_dataset_member`) |
| Notifications carry codes only; links only where openable | `outbox_notification` CHECKs + append-only trigger (WP-0025) |
| Reference units: no silent edit, no deletion, maker-checker on verification (FR-AUD-02) | Governed-change trigger + append-only `admin_unit_revision` (0014); API maker-checker (WP-0033) |
| OSM licence separation | `reference_poi`/`reference_main_road` isolated, `license` column |
