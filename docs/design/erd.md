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

## 3. Market evidence and valuation (DESIGNED — VS-2; domain logic VERIFIED in WP-0008)

```mermaid
erDiagram
    market_price_zone ||--o{ market_price_observation : groups
    reference_admin_village }o--o{ market_price_zone : "zone covers"
    market_price_observation }o--o| evidence_document : "URL screenshot report"
    market_price_zone ||--o{ market_dataset : "aggregated into"
    market_dataset ||--o{ market_dataset_member : includes
    market_price_observation ||--o{ market_dataset_member : "eligible in"

    asset_asset ||--o{ valuation_evaluation_request : "requested for"
    valuation_evaluation_request ||--|| valuation_asset_snapshot : freezes
    valuation_evaluation_request ||--o| valuation_result : produces
    valuation_result }o--|| market_dataset : "binds digest"
    valuation_result }o--|| valuation_ruleset : "binds version"
    valuation_result ||--o{ valuation_applied_adjustment : lists
    valuation_result |o--o| valuation_result : supersedes
    valuation_building_cost_table ||--o{ valuation_result : "cost version"

    market_price_zone {
        uuid id PK
        text zone_code UK
        multipolygon area
    }
    market_price_observation {
        uuid id PK
        uuid zone_id FK
        text source_class "APPRAISER_FIRM RECORDED_TRANSACTION PORTAL_LISTING SOCIAL_LISTING USER_REPORTED"
        text price_basis "APPRAISED TRANSACTION ASKING"
        numeric unit_price
        char3 currency
        date observed_on
        text verification "VERIFIED UNVERIFIED REJECTED"
        uuid contributor_party_id FK
        text source_reference "URL or report no"
        text redaction_status
    }
    market_dataset {
        uuid id PK
        uuid zone_id FK
        text ruleset_version "MKT-R1-1.0"
        date as_of
        numeric reference_unit_price
        numeric range_low
        numeric range_high
        text confidence "HIGH MEDIUM LOW INSUFFICIENT"
        char64 dataset_digest UK
    }
    market_dataset_member {
        uuid dataset_id FK
        uuid observation_id FK
        numeric weight
    }
    valuation_evaluation_request {
        uuid id PK
        uuid asset_id FK
        uuid requester_party_id FK
        text status "DRAFT SUBMITTED ... EVALUATED ACCEPTED DISPUTED"
    }
    valuation_asset_snapshot {
        uuid id PK
        uuid request_id FK
        jsonb frozen_inputs "immutable"
        char64 input_digest
    }
    valuation_result {
        uuid id PK
        uuid request_id FK
        text model_version "R1-DETERMINISTIC-1.0"
        numeric land_baseline
        numeric adjusted_land_value
        numeric building_value
        numeric indicative_value
        numeric value_range_low
        numeric value_range_high
        text confidence
        char64 result_digest UK
        uuid superseded_by FK
    }
    valuation_applied_adjustment {
        uuid id PK
        uuid result_id FK
        text criterion_code "e.g. ROAD_ACCESS:PAVED_MAIN_ROAD"
        text criterion_version
        numeric rate
    }
    valuation_ruleset {
        text version PK "RS-MVP-1.0"
        text status "PROPOSED RATIFIED RETIRED"
        jsonb parameters
    }
    valuation_building_cost_table {
        uuid id PK
        text version
        text province_iso
        text building_type
        numeric replacement_cost_per_sqm
        text source "EF-11"
    }
```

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

## Key invariants this model enforces

| Invariant | Where |
| --- | --- |
| Parcel ≠ Title ≠ Asset (INV-LTD-03) | Three tables; `asset_asset_parcel` join; title supersession never deletes |
| No owner column on asset (FR-AST-01) | Ownership only via `asset_party_relationship` / `registry_title_party` |
| SPOUSE ≠ CO_OWNER, shares ≤ 100%, unknown = NULL (INV-LTD-05/10) | `registry_title_party.role`, `share_pct` |
| Village must be in its district's sub-district | Composite FK (implemented) |
| Valuations immutable, reproducible (Inv. 11) | Snapshot + digests + `superseded_by`; result binds dataset digest and ruleset version |
| One contributor per zone counts once (AB-09) | Enforced in aggregation (`market_dataset_member`) |
| OSM licence separation | `reference_poi`/`reference_main_road` isolated, `license` column |
