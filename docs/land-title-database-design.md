# Lao Land Title Deed Database — Canonical Domain & Related Database Design

For PropTech Tenant-01, I recommend treating the **Lao Land Title Deed as a legal-document domain attached to a persistent physical `LandParcel` and reusable `Asset`**, rather than making the deed itself the property record.

That distinction is already consistent with the existing design: the deed data separates administrative location, issuance, titleholder, ownership rights, parcel registry, boundaries, certification, transactions, and audit evidence. The Asset Evaluation design also requires the land-title record to survive multiple evaluation requests and revaluations rather than being duplicated per valuation.

The target model should therefore be:

```text
LOCATION
   ↓
LAND PARCEL
   ↓
LAND TITLE
   ↓
OWNERSHIP / RIGHTS
   ↓
ASSET
   ↓
INSPECTION / BUILDING / POI
   ↓
VALUATION
   ↓
REPORT / COLLATERAL / FUTURE TRANSACTION
```

---

# 1. Canonical Domain Model

I recommend these major database domains:

| Domain          | Responsibility                                                    |
| --------------- | ----------------------------------------------------------------- |
| `geo`           | Province, district, village, historical administration            |
| `cadastre`      | Parcel identity, geometry, map, survey and boundaries             |
| `land_registry` | Land-title deed and issuance history                              |
| `party`         | Individuals, companies, households and organizations              |
| `rights`        | Ownership, spouse, co-owner, acquisition and encumbrances         |
| `document`      | Scans, evidence, signatures, stamps and extraction                |
| `asset`         | PropTech canonical asset and building relationships               |
| `valuation`     | Evaluation request, inspection, comparable and valuation history  |
| `reference`     | Land type, occupation, nationality, acquisition method, etc.      |
| `audit`         | Audit events, verification, lineage and corrections               |

This keeps the government/legal representation separate from commercial valuation data.

---

# 2. High-Level ERD

```text
┌─────────────────────┐
│ geo.provinces       │
└──────────┬──────────┘
           │ 1:N
┌──────────▼──────────┐
│ geo.districts       │
└──────────┬──────────┘
           │ 1:N
┌──────────▼──────────┐
│ geo.villages        │
└──────────┬──────────┘
           │
           │
┌──────────▼──────────────┐
│ cadastre.land_parcels   │
└──────────┬──────────────┘
           │ 1:N
           │
┌──────────▼──────────────┐
│ land_registry.titles    │
└─────┬────────┬──────────┘
      │        │
      │        └──────────────┐
      │                       │
      ▼                       ▼
┌───────────────┐      ┌───────────────────┐
│ title_parties │      │ title_issuances   │
└──────┬────────┘      └─────────┬─────────┘
       │                         │
       ▼                         ▼
┌───────────────┐      ┌────────────────────┐
│ party.parties │      │ govt_organizations │
└──────┬────────┘      └────────────────────┘
       │
       ▼
┌──────────────────┐
│ rights.interests │
└──────────────────┘

land_parcels
     │
     ├──────────► parcel_boundaries
     ├──────────► parcel_surveys
     ├──────────► parcel_geometry_versions
     │
     ▼
asset.assets
     │
     ├──────────► buildings
     ├──────────► inspections
     ├──────────► documents
     └──────────► valuations
```

---

# 3. Core Principle — Parcel ≠ Title ≠ Asset

This is the most important database rule.

```text
LAND PARCEL
= physical cadastral unit

LAND TITLE
= legal document evidencing rights over a parcel

ASSET
= PropTech business object used across valuation,
  collateral, inspection, listing and other modules
```

Therefore:

```text
One Parcel
   ↓
can have
Multiple Historical Titles

One Asset
   ↓
can reference
One or More Parcels

One Title
   ↓
can name
Multiple Parties
```

This is necessary because titles may be replaced, reissued, superseded, corrected, transferred, or archived while the physical parcel remains. The existing design explicitly requires this separation.

---

# 4. `geo` — Lao Administrative Database

## `geo.provinces`

```sql
CREATE TABLE geo.provinces (
    province_id        BIGSERIAL PRIMARY KEY,
    province_code      CHAR(2) NOT NULL,
    name_lo            VARCHAR(200) NOT NULL,
    name_en            VARCHAR(200),

    valid_from         DATE,
    valid_to           DATE,
    status             VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    UNIQUE (province_code, valid_from)
);
```

## `geo.districts`

```sql
CREATE TABLE geo.districts (
    district_id        BIGSERIAL PRIMARY KEY,
    province_id        BIGINT NOT NULL
                       REFERENCES geo.provinces(province_id),

    district_code      CHAR(3) NOT NULL,
    name_lo            VARCHAR(200) NOT NULL,
    name_en            VARCHAR(200),

    valid_from         DATE,
    valid_to           DATE,
    status             VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    UNIQUE (province_id, district_code, valid_from)
);
```

## `geo.villages`

```sql
CREATE TABLE geo.villages (
    village_id         BIGSERIAL PRIMARY KEY,
    district_id        BIGINT NOT NULL
                       REFERENCES geo.districts(district_id),

    village_code       CHAR(4) NOT NULL,
    name_lo            VARCHAR(200) NOT NULL,
    name_en            VARCHAR(200),

    valid_from         DATE,
    valid_to           DATE,
    status             VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    UNIQUE (district_id, village_code, valid_from)
);
```

I recommend retaining `valid_from` / `valid_to` because administrative units can be renamed, merged, split or reassigned. That requirement is already present in the current land-title design.

---

# 5. Land Title Deed Identifier

Your proposed format should remain:

```text
XXXXXX PP DDD VVVV
```

Where:

```text
XXXXXX = 6-digit LTD record
PP     = 2-digit province
DDD    = 3-digit district
VVVV   = 4-digit village
```

Example:

```text
000001 01 003 0037
```

Canonical stored version:

```text
000001010030037
```

Display version:

```text
000001 01 003 0037
```

Do **not** use this as the physical database primary key. Use an immutable surrogate key:

```text
land_title_pk UUID/BIGINT
```

and make:

```text
land_title_id UNIQUE
```

That allows historical/import anomalies to be controlled without compromising referential integrity.

---

# 6. `cadastre.land_parcels`

The parcel represents the physical land.

```sql
CREATE TABLE cadastre.land_parcels (
    parcel_id                  BIGSERIAL PRIMARY KEY,

    cadastral_reference        VARCHAR(50),

    province_id                BIGINT NOT NULL
                               REFERENCES geo.provinces(province_id),

    district_id                BIGINT NOT NULL
                               REFERENCES geo.districts(district_id),

    village_id                 BIGINT NOT NULL
                               REFERENCES geo.villages(village_id),

    administrative_unit        VARCHAR(50),

    land_type_id               BIGINT,
    land_zone_id               BIGINT,

    registration_book_no       VARCHAR(50),
    sheet_no                   VARCHAR(50),
    land_map_no                VARCHAR(50),
    plot_no                    VARCHAR(50),

    deed_area_sqm              NUMERIC(18,4),
    surveyed_area_sqm          NUMERIC(18,4),
    gis_area_sqm               NUMERIC(18,4),

    map_scale_denominator      INTEGER,

    current_geometry           geometry(MultiPolygon),
    geometry_crs               VARCHAR(50),

    parcel_status              VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',

    created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                 TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

## Area comparison

The valuation application should calculate:

```text
area_variance_deed_vs_survey
area_variance_deed_vs_gis
area_variance_survey_vs_gis
```

rather than overwriting one source with another. The evaluation design already requires the platform to flag differences between title area, surveyed area and GIS area.

---

# 7. `land_registry.land_titles`

This is the legal document master.

```sql
CREATE TABLE land_registry.land_titles (
    land_title_pk                 BIGSERIAL PRIMARY KEY,

    land_title_id                 CHAR(15) NOT NULL UNIQUE,
    land_title_display_id         VARCHAR(25),

    parcel_id                     BIGINT NOT NULL
                                  REFERENCES cadastre.land_parcels(parcel_id),

    document_type_code            VARCHAR(40) NOT NULL DEFAULT 'LAND_TITLE',

    barcode_printed_id            VARCHAR(200),
    qr_code_value                 VARCHAR(500),

    cadastral_reference_snapshot  VARCHAR(50),

    issue_number                  VARCHAR(50),
    issue_revision                INTEGER,
    issue_date                    DATE,
    issue_province_id             BIGINT
                                  REFERENCES geo.provinces(province_id),

    authority_history_id          BIGINT,
    issuing_organization_id       BIGINT,
    issuing_department_id         BIGINT,
    issuing_office_id             BIGINT,

    printed_authority_name_lo     VARCHAR(300),
    printed_department_name_lo    VARCHAR(300),
    printed_office_name_lo        VARCHAR(300),

    title_status                  VARCHAR(30) NOT NULL DEFAULT 'DRAFT',

    issued_document_version       VARCHAR(30),
    data_source                   VARCHAR(30),

    verification_status           VARCHAR(30) NOT NULL DEFAULT 'UNVERIFIED',
    verified_by                   BIGINT,
    verified_at                   TIMESTAMPTZ,

    supersedes_title_id           BIGINT
                                  REFERENCES land_registry.land_titles(land_title_pk),

    effective_from                DATE,
    effective_to                  DATE,

    created_at                    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Recommended statuses:

```text
DRAFT
ACTIVE
SUPERSEDED
CANCELLED
REVOKED
ARCHIVED
DISPUTED
```

---

# 8. Separate Title Issuance History

Do not put all government history directly into `land_titles`.

Create:

## `land_registry.authority_periods`

```sql
CREATE TABLE land_registry.authority_periods (
    authority_history_id        BIGSERIAL PRIMARY KEY,

    document_type_code          VARCHAR(40) NOT NULL,

    parent_organization_id      BIGINT NOT NULL,
    issuing_organization_id     BIGINT,
    issuing_department_id       BIGINT,

    effective_from              DATE NOT NULL,
    effective_to                DATE,

    jurisdiction_level          VARCHAR(30),
    is_final_title_authority    BOOLEAN NOT NULL DEFAULT FALSE,

    legal_reference             VARCHAR(500),
    verification_status         VARCHAR(30) NOT NULL DEFAULT 'PROVISIONAL',

    notes                       TEXT
);
```

Then:

```text
issue_date
+
document_type
+
authority_period
=
historical issuing authority
```

This preserves the previous requirement to resolve issuing authority from historical effective dates rather than hard-coding ministry names into application logic.

---

# 9. Government Organization Master

```sql
CREATE TABLE reference.government_organizations (
    organization_id          BIGSERIAL PRIMARY KEY,

    organization_code        VARCHAR(50) NOT NULL UNIQUE,
    organization_type        VARCHAR(40) NOT NULL,

    parent_organization_id   BIGINT
                             REFERENCES reference.government_organizations(organization_id),

    name_lo                  VARCHAR(300) NOT NULL,
    name_en                  VARCHAR(300),

    abbreviation_lo          VARCHAR(80),
    abbreviation_en          VARCHAR(80),

    valid_from               DATE,
    valid_to                 DATE,

    legal_reference          VARCHAR(500),
    status                   VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
);
```

It can represent:

```text
Prime Minister's Office
Ministry
National Authority
Department
Provincial Office
District Office
Other
```

---

# 10. `party.parties`

Do not create separate owner, spouse and customer person tables.

Create one reusable party master.

```sql
CREATE TABLE party.parties (
    party_id                       BIGSERIAL PRIMARY KEY,

    party_type                     VARCHAR(30) NOT NULL,

    full_name_lo                   VARCHAR(300) NOT NULL,
    full_name_en                   VARCHAR(300),

    date_of_birth                  DATE,
    gender_code                    VARCHAR(20),

    nationality_id                 BIGINT,
    occupation_id                  BIGINT,

    national_id_no                 VARCHAR(100),
    passport_no                    VARCHAR(100),

    enterprise_registration_no     VARCHAR(100),

    status                         VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    created_at                     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                     TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Party types:

```text
PERSON
HOUSEHOLD
COMPANY
STATE_ENTITY
ORGANIZATION
RELIGIOUS_ENTITY
OTHER
```

This same party can later be:

```text
Customer
Owner
Borrower
Applicant
Guarantor
Spouse
Representative
Developer
Bank
```

which aligns with the existing customer relationship model in the valuation design.

---

# 11. Party Addresses

```sql
CREATE TABLE party.party_addresses (
    party_address_id      BIGSERIAL PRIMARY KEY,
    party_id              BIGINT NOT NULL
                          REFERENCES party.parties(party_id),

    address_type          VARCHAR(30),

    province_id           BIGINT,
    district_id           BIGINT,
    village_id            BIGINT,

    unit_no               VARCHAR(50),
    address_text_lo       TEXT,

    valid_from            DATE,
    valid_to              DATE,

    is_current            BOOLEAN NOT NULL DEFAULT TRUE
);
```

Critical rule:

> The owner's residence is not the same concept as the parcel location.

Never derive one from the other.

---

# 12. `land_registry.title_parties`

This is where the deed connects to persons and organizations.

```sql
CREATE TABLE land_registry.title_parties (
    title_party_id              BIGSERIAL PRIMARY KEY,

    land_title_pk               BIGINT NOT NULL
                                REFERENCES land_registry.land_titles(land_title_pk),

    party_id                    BIGINT NOT NULL
                                REFERENCES party.parties(party_id),

    relationship_role           VARCHAR(30) NOT NULL,

    is_primary_holder           BOOLEAN NOT NULL DEFAULT FALSE,
    is_named_on_deed            BOOLEAN NOT NULL DEFAULT TRUE,

    ownership_share_percent     NUMERIC(7,4),

    effective_from              DATE,
    effective_to                DATE,

    UNIQUE (
        land_title_pk,
        party_id,
        relationship_role,
        effective_from
    )
);
```

Roles:

```text
PRIMARY_HOLDER
CO_OWNER
SPOUSE
REPRESENTATIVE
GUARDIAN
BENEFICIARY
OTHER
```

Important invariant:

```text
SPOUSE ≠ CO_OWNER
```

A spouse relationship must not automatically establish legal ownership. This distinction was already identified as important for collateral, inheritance and transfer workflows.

---

# 13. Acquisition and Rights Database

Rather than storing ownership rules directly on the deed, create a rights layer.

## `rights.land_rights`

```sql
CREATE TABLE rights.land_rights (
    land_right_id               BIGSERIAL PRIMARY KEY,

    parcel_id                   BIGINT NOT NULL,
    land_title_pk               BIGINT,
    party_id                    BIGINT NOT NULL,

    right_type_id               BIGINT NOT NULL,
    acquisition_method_id       BIGINT,

    ownership_share_percent     NUMERIC(7,4),

    effective_from              DATE,
    effective_to                DATE,

    supporting_document_no      VARCHAR(100),
    notes                       TEXT,

    status                      VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'
);
```

Recommended acquisition master:

```text
PURCHASE
INHERITANCE
GIFT
STATE_ALLOCATION
LAND_CONVERSION
EXCHANGE
COURT_DECISION
MARRIAGE_PROPERTY
CUSTOMARY_RECOGNITION
OTHER
```

Recommended rights:

```text
SOLE
JOINT
CO_OWNERSHIP
HOUSEHOLD
COMPANY
STATE
COLLECTIVE
CUSTOMARY
LEASEHOLD
OTHER
```

These values are already part of the consolidated land-title design and should remain controlled reference values rather than free text.

---

# 14. Encumbrances and Legal Restrictions

This is one of the related databases that should be included now even if Phase 1 initially captures only basic information.

```sql
CREATE TABLE rights.encumbrances (
    encumbrance_id          BIGSERIAL PRIMARY KEY,

    parcel_id               BIGINT NOT NULL,
    land_title_pk           BIGINT,

    encumbrance_type        VARCHAR(40) NOT NULL,

    beneficiary_party_id    BIGINT,

    reference_no            VARCHAR(100),

    amount                  NUMERIC(20,2),
    currency_code           CHAR(3),

    registered_date         DATE,
    effective_from          DATE,
    effective_to            DATE,

    status                  VARCHAR(30),

    source_document_id      BIGINT,
    notes                   TEXT
);
```

Types:

```text
MORTGAGE
PLEDGE
LEASE
EASEMENT
COURT_ORDER
DISPUTE
RESTRICTION
SEIZURE
OTHER
```

This is important for bank collateral evaluation because the PRD explicitly includes mortgages, encumbrances, easements, disputes and legal restrictions.

---

# 15. Parcel Boundaries

```sql
CREATE TABLE cadastre.parcel_boundaries (
    boundary_id              BIGSERIAL PRIMARY KEY,
    parcel_id                BIGINT NOT NULL,

    sequence_no              INTEGER NOT NULL,

    direction_code           VARCHAR(20),

    adjacent_parcel_id       BIGINT,
    adjacent_plot_no         VARCHAR(50),
    adjacent_owner_text_lo   VARCHAR(300),

    boundary_feature_type    VARCHAR(40),
    description_lo           TEXT,

    measured_length_m        NUMERIC(14,3),

    geometry                 geometry(LineString),

    UNIQUE(parcel_id, sequence_no)
);
```

Boundary features:

```text
ROAD
RIVER
CANAL
PARCEL
BUILDING
PUBLIC_LAND
FOREST
OTHER
```

---

# 16. Parcel Geometry Version History

Do not overwrite cadastral geometry.

```sql
CREATE TABLE cadastre.parcel_geometry_versions (
    geometry_version_id      BIGSERIAL PRIMARY KEY,

    parcel_id                BIGINT NOT NULL,

    geometry                 geometry(MultiPolygon) NOT NULL,
    crs_code                 VARCHAR(50),

    geometry_source          VARCHAR(40),
    survey_reference_no      VARCHAR(100),

    valid_from               DATE,
    valid_to                 DATE,

    verification_status      VARCHAR(30),

    created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Sources could include:

```text
DEED_MAP_DIGITIZED
FIELD_SURVEY
OFFICIAL_CADASTRE
GPS
GIS_RECONSTRUCTION
MIGRATED
```

---

# 17. Survey Database

```sql
CREATE TABLE cadastre.parcel_surveys (
    survey_id                BIGSERIAL PRIMARY KEY,
    parcel_id                BIGINT NOT NULL,

    survey_reference_no      VARCHAR(100),
    survey_date              DATE,
    surveyor_party_id        BIGINT,

    survey_method            VARCHAR(40),

    surveyed_area_sqm        NUMERIC(18,4),

    coordinate_system        VARCHAR(50),

    verification_status      VARCHAR(30),

    notes                    TEXT
);
```

---

# 18. Document & Evidence Database

The original source requires document-image storage and field-level evidence.

## `document.files`

```sql
CREATE TABLE document.files (
    file_id                  BIGSERIAL PRIMARY KEY,

    subject_type             VARCHAR(40) NOT NULL,
    subject_id               BIGINT NOT NULL,

    document_category        VARCHAR(40) NOT NULL,

    file_name                VARCHAR(300),
    mime_type                VARCHAR(100),
    storage_uri              TEXT NOT NULL,

    sha256                   CHAR(64) NOT NULL,

    page_number              INTEGER,

    uploaded_by              BIGINT,
    uploaded_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Categories:

```text
FULL_DEED
HEADER
OWNER_SECTION
PARCEL_SECTION
MAP_SECTION
SIGNATURE_SECTION
REVERSE_SIDE
SUPPORTING_DOCUMENT
```

---

# 19. Field-Level Extraction Evidence

For OCR or future AI extraction:

```sql
CREATE TABLE document.field_evidence (
    field_evidence_id        BIGSERIAL PRIMARY KEY,

    file_id                  BIGINT NOT NULL,

    subject_type             VARCHAR(40) NOT NULL,
    subject_id               BIGINT NOT NULL,

    field_key                VARCHAR(120) NOT NULL,

    extracted_value          TEXT,
    normalized_value         TEXT,

    extraction_method        VARCHAR(30),
    confidence_score         NUMERIC(5,4),

    bounding_box_json        JSONB,

    verification_status      VARCHAR(30),

    verified_by              BIGINT,
    verified_at              TIMESTAMPTZ
);
```

This creates:

```text
source image
     ↓
extracted field
     ↓
normalized value
     ↓
human verification
     ↓
accepted database value
```

OCR should never silently become authoritative data.

---

# 20. Certification, Signature and Stamp

```sql
CREATE TABLE land_registry.title_certifications (
    certification_id         BIGSERIAL PRIMARY KEY,

    land_title_pk            BIGINT NOT NULL,

    certification_type       VARCHAR(30),

    officer_party_id         BIGINT,

    officer_name_snapshot_lo VARCHAR(300),
    officer_position_lo      VARCHAR(300),

    signature_file_id        BIGINT,
    stamp_file_id            BIGINT,

    signed_date              DATE,

    verification_status      VARCHAR(30)
);
```

Possible types:

```text
ISSUER_SIGNATURE
OFFICIAL_STAMP
REGISTRAR_CERTIFICATION
REPLACEMENT_CERTIFICATION
CORRECTION_CERTIFICATION
```

---

# 21. Land Title Transaction History

Do not mutate the legal history into one current record.

```sql
CREATE TABLE land_registry.title_transactions (
    transaction_id           BIGSERIAL PRIMARY KEY,

    parcel_id                BIGINT NOT NULL,
    land_title_pk            BIGINT,

    transaction_type         VARCHAR(40) NOT NULL,

    transaction_date         DATE,

    from_party_id            BIGINT,
    to_party_id              BIGINT,

    source_document_id       BIGINT,

    registered_reference_no  VARCHAR(100),

    status                   VARCHAR(30),

    notes                    TEXT
);
```

Types:

```text
INITIAL_REGISTRATION
TRANSFER
INHERITANCE
GIFT
SUBDIVISION
CONSOLIDATION
MORTGAGE_REGISTRATION
MORTGAGE_RELEASE
LEASE_REGISTRATION
CORRECTION
REPLACEMENT_TITLE
REVOCATION
OTHER
```

---

# 22. Parcel Lineage

This is necessary for split/merge operations.

```sql
CREATE TABLE cadastre.parcel_lineage (
    parcel_lineage_id       BIGSERIAL PRIMARY KEY,

    parent_parcel_id        BIGINT NOT NULL,
    child_parcel_id         BIGINT NOT NULL,

    relationship_type       VARCHAR(30) NOT NULL,

    effective_date          DATE,

    source_transaction_id   BIGINT
);
```

Relationships:

```text
SUBDIVIDED_INTO
MERGED_INTO
RENUMBERED_AS
REPLACED_BY
BOUNDARY_ADJUSTMENT
```

This means the database can answer:

> What parcels existed before parcel `P-2026-000123`?

and:

> Which parcels resulted from a subdivision?

---

# 23. Connect Land Title to PropTech Asset

Create a separate asset domain.

```sql
CREATE TABLE asset.assets (
    asset_id                BIGSERIAL PRIMARY KEY,

    asset_code              VARCHAR(50) NOT NULL UNIQUE,

    asset_type              VARCHAR(40) NOT NULL,

    primary_parcel_id       BIGINT,

    asset_status            VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',

    created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

## `asset.asset_parcels`

```sql
CREATE TABLE asset.asset_parcels (
    asset_id                BIGINT NOT NULL,
    parcel_id               BIGINT NOT NULL,

    relationship_type       VARCHAR(30) NOT NULL DEFAULT 'PRIMARY',

    effective_from          DATE,
    effective_to            DATE,

    PRIMARY KEY(asset_id, parcel_id, effective_from)
);
```

This permits:

```text
Asset A
 ├── Parcel 001
 ├── Parcel 002
 └── Building 001
```

instead of assuming every commercial asset equals exactly one title.

---

# 24. Building Database

The existing Asset Evaluation scope requires multiple buildings per parcel.

```sql
CREATE TABLE asset.buildings (
    building_id                BIGSERIAL PRIMARY KEY,

    asset_id                   BIGINT NOT NULL,
    parcel_id                  BIGINT,

    building_type_id           BIGINT,

    building_name_lo           VARCHAR(300),

    construction_year          INTEGER,
    renovation_year            INTEGER,

    floor_count                INTEGER,

    gross_floor_area_sqm       NUMERIC(18,4),
    usable_area_sqm            NUMERIC(18,4),
    footprint_area_sqm         NUMERIC(18,4),

    completion_percent         NUMERIC(5,2),

    condition_code             VARCHAR(30),

    remaining_economic_life    INTEGER,

    building_status            VARCHAR(30),

    created_at                 TIMESTAMPTZ DEFAULT now()
);
```

---

# 25. Evaluation Request Database

```sql
CREATE TABLE valuation.evaluation_requests (
    evaluation_request_id      BIGSERIAL PRIMARY KEY,

    request_no                 VARCHAR(50) NOT NULL UNIQUE,

    customer_party_id          BIGINT NOT NULL,
    asset_id                   BIGINT NOT NULL,

    requesting_org_id          BIGINT,

    evaluation_purpose_code    VARCHAR(40),

    requested_valuation_type   VARCHAR(40),

    request_date               DATE NOT NULL,
    required_completion_date   DATE,

    assigned_valuer_id         BIGINT,

    status                     VARCHAR(30) NOT NULL,

    created_at                 TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

The same asset can therefore have:

```text
Asset A

2024 Valuation
2025 Revaluation
2026 Collateral Review
2027 Revaluation
```

without recreating the title and owner records.

---

# 26. Inspection Database

```sql
CREATE TABLE valuation.inspections (
    inspection_id             BIGSERIAL PRIMARY KEY,

    evaluation_request_id     BIGINT NOT NULL,

    asset_id                  BIGINT NOT NULL,

    inspector_party_id        BIGINT NOT NULL,

    inspection_date           TIMESTAMPTZ,

    gps_latitude              NUMERIC(10,7),
    gps_longitude             NUMERIC(10,7),

    land_level_code           VARCHAR(30),
    road_level_difference_m   NUMERIC(8,3),

    soil_condition_code       VARCHAR(30),
    drainage_condition_code   VARCHAR(30),
    flood_risk_code           VARCHAR(30),

    access_quality_code       VARCHAR(30),

    notes                     TEXT,

    status                    VARCHAR(30)
);
```

---

# 27. POI Relationship Database

```sql
CREATE TABLE valuation.asset_poi_relations (
    asset_poi_relation_id    BIGSERIAL PRIMARY KEY,

    asset_id                 BIGINT NOT NULL,
    poi_id                   BIGINT NOT NULL,

    straight_distance_m      NUMERIC(12,2),
    road_distance_m          NUMERIC(12,2),
    travel_time_sec          INTEGER,

    impact_type              VARCHAR(20),
    impact_weight            NUMERIC(8,4),

    source_version           VARCHAR(100),

    calculated_at            TIMESTAMPTZ NOT NULL
);
```

---

# 28. Valuation History

```sql
CREATE TABLE valuation.valuations (
    valuation_id             BIGSERIAL PRIMARY KEY,

    evaluation_request_id    BIGINT NOT NULL,
    asset_id                 BIGINT NOT NULL,

    valuation_type           VARCHAR(40) NOT NULL,

    valuation_date           DATE NOT NULL,

    status                   VARCHAR(30) NOT NULL,

    currency_code            CHAR(3) NOT NULL DEFAULT 'LAK',

    land_value               NUMERIC(20,2),
    building_value           NUMERIC(20,2),

    market_value             NUMERIC(20,2),
    forced_sale_value        NUMERIC(20,2),

    price_per_sqm            NUMERIC(20,4),

    confidence_score         NUMERIC(6,3),

    approved_by              BIGINT,
    approved_at              TIMESTAMPTZ,

    created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Never overwrite an approved valuation. The existing platform design calls for valuation history and frozen valuation snapshots.

---

# 29. Comparable Properties

```sql
CREATE TABLE valuation.comparables (
    comparable_id           BIGSERIAL PRIMARY KEY,

    valuation_id            BIGINT NOT NULL,

    comparable_asset_id     BIGINT,

    source_type             VARCHAR(30),

    observed_price          NUMERIC(20,2),
    currency_code           CHAR(3),

    observed_date           DATE,

    land_area_sqm           NUMERIC(18,4),
    building_area_sqm       NUMERIC(18,4),

    distance_m              NUMERIC(12,2),

    raw_price_per_sqm       NUMERIC(20,4),

    adjustment_percent      NUMERIC(8,4),
    adjusted_value          NUMERIC(20,2),

    system_score            NUMERIC(8,4),

    selected_by_valuer      BOOLEAN NOT NULL DEFAULT FALSE
);
```

---

# 30. Reference Data Domain

Instead of hard-coded enums everywhere, create controlled tables:

```text
reference.land_types
reference.land_zones
reference.nationalities
reference.occupations
reference.acquisition_methods
reference.right_types
reference.encumbrance_types
reference.document_types
reference.building_types
reference.condition_codes
reference.relationship_roles
reference.transaction_types
reference.verification_statuses
reference.currencies
reference.units_of_measure
```

Each should support:

```text
code
name_lo
name_en
valid_from
valid_to
status
```

---

# 31. Multilingual Model

The current source requires Lao data entry with Lao–English presentation.

Use two patterns.

### Controlled reference data

```text
code
name_lo
name_en
```

Example:

```text
province_code = 01
name_lo       = ນະຄອນຫຼວງວຽງຈັນ
name_en       = Vientiane Capital
```

### Free-form legal names

```text
full_name_lo = authoritative
full_name_en = optional/transliteration
```

Do not overwrite original Lao source text with English transliteration.

---

# 32. Land Title Form → Database Mapping

## Section 01 — Location & Administrative

```text
barcode
cadastral_reference
province
district
village
unit
```

Maps primarily to:

```text
land_titles
land_parcels
geo.*
```

## Section 02 — Issue & Authority

```text
issue_no
issue_revision
issue_date
issued_at
ministry
department
office
```

Maps to:

```text
land_titles
authority_periods
government_organizations
```

## Section 03 — Primary Titleholder

Maps to:

```text
party.parties
party.party_addresses
land_registry.title_parties
```

## Section 04 — Spouse / Co-owner

Maps to:

```text
party.parties
land_registry.title_parties
rights.land_rights
```

## Section 05 — Acquisition & Ownership Rights

Maps to:

```text
rights.land_rights
reference.acquisition_methods
reference.right_types
```

## Section 06 — Parcel Registry

Maps to:

```text
cadastre.land_parcels
reference.land_types
reference.land_zones
```

## Section 07 — Survey Map & Boundaries

Maps to:

```text
parcel_geometry_versions
parcel_surveys
parcel_boundaries
document.files
```

## Section 08 — Certification & Evidence

Maps to:

```text
title_certifications
document.files
document.field_evidence
```

## Section 09 — Transactions & Encumbrances

Maps to:

```text
title_transactions
rights.encumbrances
parcel_lineage
```

## Section 10 — Audit & Verification

Maps to:

```text
audit.events
audit.verifications
audit.corrections
```

This extends the ten-section structure already established in the existing deed design.

---

# 33. Critical Database Invariants

I would freeze these as non-negotiable rules.

### INV-LTD-01 — Land title identity

```text
land_title_id must be unique
```

### INV-LTD-02 — Administrative hierarchy

```text
Village belongs to District
District belongs to Province
```

### INV-LTD-03 — Parcel/title separation

```text
Deleting or superseding a title
must not delete the parcel.
```

### INV-LTD-04 — Ownership evidence

```text
A Party is not an Owner merely because a Party record exists.
Ownership requires an active rights/title relationship.
```

### INV-LTD-05 — Spouse

```text
SPOUSE does not imply CO_OWNER.
```

### INV-LTD-06 — History

```text
Historical title, ownership and geometry records are not overwritten.
```

### INV-LTD-07 — Area

```text
deed_area_sqm > 0 when recorded
```

### INV-LTD-08 — Source preservation

```text
Normalized value does not replace source document evidence.
```

### INV-LTD-09 — Issuing authority

```text
An ACTIVE permanent title must resolve
to an accepted final-title authority rule.
```

### INV-LTD-10 — Ownership percentages

Where percentages are explicitly known:

```text
active ownership share total <= 100%
```

and for a deed requiring full allocation:

```text
= 100%
```

If the source deed does not state percentages:

```text
NULL
```

—not an invented equal split.

---

# 34. Duplicate Detection

The same physical deed can be entered multiple times.

I recommend a duplicate fingerprint using:

```text
barcode
+
cadastral_reference
+
issue_number
+
issue_date
+
plot_no
+
land_area
+
holder_name
```

Return:

```text
EXACT_MATCH
PROBABLE_DUPLICATE
POSSIBLE_DUPLICATE
NO_MATCH
```

But never merge legal records automatically.

---

# 35. Verification Status Model

Use field/domain verification instead of one global Boolean.

```text
UNVERIFIED
EXTRACTED
REVIEW_REQUIRED
VERIFIED
REJECTED
SUPERSEDED
```

For example:

```text
Title Identity         VERIFIED
Owner Name             VERIFIED
Parcel Geometry        REVIEW_REQUIRED
Issuing Authority      VERIFIED
Boundary Digitization  EXTRACTED
```

This creates a much stronger evidence model than:

```text
verified = true
```

---

# 36. Audit Database

Every legal or valuation-sensitive mutation should be auditable.

```sql
CREATE TABLE audit.events (
    audit_event_id        UUID PRIMARY KEY,

    tenant_id             UUID,

    event_type            VARCHAR(120) NOT NULL,

    actor_id              BIGINT,
    actor_role            VARCHAR(80),

    resource_type         VARCHAR(80) NOT NULL,
    resource_id           VARCHAR(100) NOT NULL,

    action                VARCHAR(80) NOT NULL,

    before_state          JSONB,
    after_state           JSONB,

    reason_code           VARCHAR(80),

    correlation_id        UUID,

    occurred_at           TIMESTAMPTZ NOT NULL,

    source_ip             INET
);
```

The wider PropTech baseline already defines a substantial controlled audit-event model and requires append-only assurance evidence.

---

# 37. Tenant Boundary for PropTech

Because this is the PropTech pilot database, tenant-owned operational tables should eventually contain:

```text
tenant_id
```

Examples:

```text
evaluation_requests
valuations
inspections
documents
asset tenant relationships
```

But I would distinguish authoritative/reference datasets from tenant operational data.

```text
National / shared reference
---------------------------
province
district
village
land_type
government_org
authority_period

Tenant operational
------------------
customer
evaluation_request
inspection
valuation
report
uploaded evidence
workflow assignment
```

The architecture baseline already requires explicit tenant isolation and database-level controls.

---

# 38. Recommended Schema Layout

For PostgreSQL/PostGIS:

```text
database: proptech

schemas/
├── geo
├── cadastre
├── land_registry
├── party
├── rights
├── asset
├── valuation
├── document
├── reference
├── workflow
├── audit
└── reporting
```

This gives clear bounded ownership without prematurely splitting the pilot into many microservices.

---

# 39. Recommended Aggregate Boundaries

I would use these core aggregates:

```text
LandParcel Aggregate
├── Parcel
├── Geometry
├── Boundary
└── Survey

LandTitle Aggregate
├── Title
├── Issuance
├── TitleParty
├── Certification
└── Evidence

Party Aggregate
├── Party
├── Address
└── Identity

LandRights Aggregate
├── Right
├── Acquisition
├── Encumbrance
└── RightHistory

Asset Aggregate
├── Asset
├── AssetParcel
├── Building
└── AssetMedia

Valuation Aggregate
├── EvaluationRequest
├── Inspection
├── ComparableSet
├── Valuation
├── Review
├── Approval
└── Report
```

---

# 40. Recommended Pilot Database Scope

For **Tenant-01 Asset Evaluation**, I would not implement every future registry capability immediately.

### P0 — Must implement

```text
geo.provinces
geo.districts
geo.villages

cadastre.land_parcels
cadastre.parcel_boundaries
cadastre.parcel_geometry_versions

land_registry.land_titles
land_registry.title_parties
land_registry.authority_periods

party.parties
party.party_addresses

rights.land_rights
rights.encumbrances

document.files
document.field_evidence

asset.assets
asset.asset_parcels
asset.buildings

valuation.evaluation_requests
valuation.inspections
valuation.valuations
valuation.comparables

audit.events
```

### P1 — Prepare schema, defer full workflow

```text
title_transactions
parcel_lineage
official cadastral synchronization
advanced legal restrictions
lease registry
inheritance workflow
title transfer workflow
digital signature
government API synchronization
```

This keeps the first pilot aligned with the authorized Phase-1 Asset Evaluation scope rather than turning Tenant-01 into a national land-registry implementation. The current lifecycle explicitly limits Phase 1 to Asset Evaluation.

---

# 41. Final Relationship Model

```text
LDM / ADMIN
Province
   ↓
District
   ↓
Village
   ↓
Location
   │
   ▼
LAND PARCEL ────────────────┐
   │                        │
   │                        ├── Geometry
   │                        ├── Boundary
   │                        ├── Survey
   │                        └── Land Type
   │
   ├── LAND TITLE
   │      ├── Issue Authority
   │      ├── Titleholder
   │      ├── Spouse / Co-owner
   │      ├── Certification
   │      └── Source Document
   │
   ├── LAND RIGHTS
   │      ├── Ownership
   │      ├── Acquisition
   │      ├── Mortgage
   │      ├── Easement
   │      └── Restriction
   │
   ▼
ASSET
   ├── Building
   ├── Photo
   ├── Inspection
   ├── POI
   │
   ▼
EVALUATION REQUEST
   │
   ├── Comparable Properties
   ├── Market Approach
   ├── Cost Approach
   ├── Income Approach
   │
   ▼
VALUATION
   │
   ├── Reviewer
   ├── Approval
   ├── Market Value
   ├── Forced-Sale Value
   │
   ▼
LAO–ENGLISH REPORT
```

## Recommended design freeze

For the first PropTech pilot, I would freeze the **canonical identity chain** as:

```text
Administrative Location
        ↓
Land Parcel
        ↓
Land Title
        ↓
Party + Land Rights
        ↓
Asset
        ↓
Evaluation Request
        ↓
Inspection
        ↓
Valuation
        ↓
Approval
        ↓
Report
```

That gives you one coherent database foundation for **Lao Land Title Deed → Asset Evaluation**, while leaving title transfer, subdivision, collateral servicing, listing, and other future modules extensible rather than hard-wired into the first release.

<!-- Completed 2026-08-19: the first transmission was truncated mid-§41 by a
     50k-character message limit; the operator re-sent the full document and the
     tail above (rest of §41 + "Recommended design freeze") was appended verbatim.
     All content before §41 was verified identical between the two transmissions. -->

