"""Assets and land-title deed capture (WP-0017; FR-AST-01..04, FR-TTL-01..07; DB design §3–§13, §23, §32–§35).

Parcel ≠ Title ≠ Asset (INV-LTD-03):
- registry.land_parcel   the physical cadastral unit (Sections 01, 06, 07)
- registry.land_title    the legal document about a parcel (Sections 01, 02, 08); LTD number is a
                         UNIQUE business id, never the primary key (FR-TTL-01, INV-LTD-01)
- asset.asset            the PropTech business object; it has NO owner column (FR-AST-01) — parties
                         relate to it only through typed, status-carrying relationships

PropTech stores customer-supplied evidence ABOUT titles; it is not the land registry (PRD §4.2).
Printed Lao text is kept as printed (INV-LTD-08). Titles and parcels are never deleted
(INV-LTD-03/06); a corrected or reissued title supersedes the old one.

Revision ID: 0007
Revises: 0006
"""

from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None

ROLES = "'OWNER', 'CO_OWNER', 'SPOUSE', 'AUTHORIZED_REPRESENTATIVE', 'BENEFICIAL_OWNER', 'BORROWER', " \
        "'VALUATION_REQUESTER', 'PROPERTY_MANAGER'"
DOMAINS = "'TITLE_IDENTITY', 'LOCATION', 'ISSUE_AUTHORITY', 'TITLEHOLDER', 'SPOUSE_CO_OWNERS', 'RIGHTS', " \
          "'PARCEL_REGISTRY', 'SURVEY', 'CERTIFICATION'"


def upgrade() -> None:
    op.execute("""
        CREATE TABLE registry.land_parcel (
            id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            province_id            UUID NOT NULL,
            district_id            UUID NOT NULL,
            village_id             UUID,
            village_missing_reason TEXT CHECK (village_missing_reason IN ('NO_VILLAGE_DATA')),
            cadastral_ref          TEXT,
            registration_book_no   TEXT,
            sheet_no               TEXT,
            land_map_no            TEXT,
            plot_no                TEXT,
            land_type_printed_lo   TEXT,
            deed_area_sqm          NUMERIC(18, 4) CHECK (deed_area_sqm > 0),       -- INV-LTD-07
            survey_area_sqm        NUMERIC(18, 4) CHECK (survey_area_sqm > 0),
            gis_area_sqm           NUMERIC(18, 4) CHECK (gis_area_sqm > 0),
            map_scale_denominator  INTEGER CHECK (map_scale_denominator > 0),
            boundary_description_lo TEXT,
            created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
            FOREIGN KEY (district_id, province_id) REFERENCES reference.admin_district (id, province_id),
            FOREIGN KEY (village_id, district_id) REFERENCES reference.admin_village (id, district_id),
            CHECK ((village_id IS NULL) = (village_missing_reason IS NOT NULL))
        )""")

    op.execute("""
        CREATE TABLE registry.land_title (
            id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            ltd_number                  CHAR(15) NOT NULL UNIQUE CHECK (ltd_number ~ '^[0-9]{15}$'),
            parcel_id                   UUID NOT NULL REFERENCES registry.land_parcel (id),
            barcode                     TEXT,
            issue_number                TEXT,
            issue_revision              INTEGER CHECK (issue_revision >= 0),
            issue_date                  DATE,
            issue_place_lo              TEXT,
            authority_name_lo           TEXT,
            department_name_lo          TEXT,
            office_name_lo              TEXT,
            certification_date          DATE,
            certifying_officer_name_lo  TEXT,
            record_status               TEXT NOT NULL DEFAULT 'CURRENT' CHECK (record_status IN ('CURRENT', 'SUPERSEDED')),
            superseded_by               UUID REFERENCES registry.land_title (id),
            data_source                 TEXT NOT NULL DEFAULT 'CUSTOMER_ENTRY' CHECK (data_source IN ('CUSTOMER_ENTRY')),
            consistency_warnings        TEXT[] NOT NULL DEFAULT '{}',
            created_by_account          UUID NOT NULL REFERENCES identity_projection.account (id),
            created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
            record_version              INTEGER NOT NULL DEFAULT 1,
            CHECK ((record_status = 'SUPERSEDED') = (superseded_by IS NOT NULL))
        )""")
    op.execute("CREATE UNIQUE INDEX land_title_current_per_parcel ON registry.land_title (parcel_id) WHERE record_status = 'CURRENT'")
    op.execute("CREATE INDEX land_title_barcode ON registry.land_title (barcode) WHERE barcode IS NOT NULL")
    # INV-LTD-03/06: titles and parcels are superseded, never deleted.
    for table in ("land_parcel", "land_title"):
        op.execute(f"""CREATE TRIGGER {table}_no_delete BEFORE DELETE ON registry.{table}
                       FOR EACH ROW EXECUTE FUNCTION audit.reject_mutation()""")

    op.execute("""
        CREATE TABLE registry.title_party (
            id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            title_id  UUID NOT NULL REFERENCES registry.land_title (id),
            role      TEXT NOT NULL CHECK (role IN ('TITLEHOLDER', 'CO_OWNER', 'SPOUSE')),
            position  SMALLINT NOT NULL DEFAULT 0,
            name_lo   TEXT NOT NULL CHECK (length(btrim(name_lo)) > 0),    -- as printed on the deed
            name_en   TEXT,
            party_id  UUID REFERENCES customer.party (id),                 -- set only when identified
            share_pct NUMERIC(7, 4) CHECK (share_pct > 0 AND share_pct <= 100),  -- NULL = not stated
            CHECK (role <> 'SPOUSE' OR share_pct IS NULL)                  -- INV-LTD-05: spouse ≠ co-owner
        )""")
    op.execute("CREATE UNIQUE INDEX title_party_one_holder ON registry.title_party (title_id) WHERE role = 'TITLEHOLDER'")
    # INV-LTD-10: stated shares never exceed 100 % (checked on every row write; parties are inserted one by one).
    op.execute("""
        CREATE FUNCTION registry.check_share_total() RETURNS trigger LANGUAGE plpgsql AS $$
        DECLARE total NUMERIC;
        BEGIN
            SELECT sum(share_pct) INTO total FROM registry.title_party WHERE title_id = NEW.title_id;
            IF total > 100 THEN
                RAISE EXCEPTION 'ownership shares on title % total % %%, more than 100', NEW.title_id, total
                    USING ERRCODE = 'check_violation';
            END IF;
            RETURN NULL;
        END $$""")
    op.execute("""CREATE CONSTRAINT TRIGGER title_party_share_total AFTER INSERT OR UPDATE ON registry.title_party
                  FOR EACH ROW EXECUTE FUNCTION registry.check_share_total()""")

    op.execute("""
        CREATE TABLE registry.land_right (
            id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            title_id           UUID NOT NULL UNIQUE REFERENCES registry.land_title (id),
            right_type         TEXT NOT NULL CHECK (right_type IN ('SOLE', 'JOINT', 'CO_OWNERSHIP', 'HOUSEHOLD',
                                   'COMPANY', 'STATE', 'COLLECTIVE', 'CUSTOMARY', 'LEASEHOLD', 'OTHER')),
            acquisition_method TEXT CHECK (acquisition_method IN ('PURCHASE', 'INHERITANCE', 'GIFT',
                                   'STATE_ALLOCATION', 'LAND_CONVERSION', 'EXCHANGE', 'COURT_DECISION',
                                   'MARRIAGE_PROPERTY', 'CUSTOMARY_RECOGNITION', 'OTHER')),
            acquired_on        DATE,
            term_end           DATE,
            CHECK (right_type <> 'LEASEHOLD' OR term_end IS NOT NULL)      -- leases and foreign rights carry a term
        )""")

    op.execute(f"""
        CREATE TABLE registry.title_field_verification (
            title_id           UUID NOT NULL REFERENCES registry.land_title (id),
            domain             TEXT NOT NULL CHECK (domain IN ({DOMAINS})),
            status             TEXT NOT NULL DEFAULT 'UNVERIFIED' CHECK (status IN ('UNVERIFIED', 'EXTRACTED',
                                   'REVIEW_REQUIRED', 'VERIFIED', 'REJECTED', 'SUPERSEDED')),
            decided_by_account UUID REFERENCES identity_projection.account (id),
            updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
            PRIMARY KEY (title_id, domain),
            -- FR-TTL-07: customer-entered data never becomes VERIFIED/REJECTED without a reviewer.
            CHECK (status NOT IN ('VERIFIED', 'REJECTED') OR decided_by_account IS NOT NULL)
        )""")

    op.execute("""
        CREATE TABLE registry.title_duplicate_flag (
            id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            title_id         UUID NOT NULL REFERENCES registry.land_title (id),
            matched_title_id UUID NOT NULL REFERENCES registry.land_title (id),
            match_class      TEXT NOT NULL CHECK (match_class IN ('EXACT_MATCH', 'PROBABLE_DUPLICATE', 'POSSIBLE_DUPLICATE')),
            matched_on       TEXT[] NOT NULL,
            created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
            UNIQUE (title_id, matched_title_id),
            CHECK (title_id <> matched_title_id)
        )""")

    op.execute("""
        CREATE TABLE asset.asset (
            id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            asset_code             TEXT NOT NULL UNIQUE CHECK (asset_code ~ '^PT-[0-9A-Z]{8}$'),
            asset_type             TEXT NOT NULL CHECK (asset_type IN ('LAND', 'LAND_AND_BUILDING', 'CONDO')),
            nickname               TEXT CHECK (length(nickname) <= 120),
            onboarding_source      TEXT NOT NULL CHECK (onboarding_source IN ('MANUAL', 'LTD_ID', 'CLAIM')),
            province_id            UUID NOT NULL,
            district_id            UUID NOT NULL,
            village_id             UUID,
            village_missing_reason TEXT CHECK (village_missing_reason IN ('NO_VILLAGE_DATA')),
            location               geometry(Point, 4326),
            location_source        TEXT NOT NULL CHECK (location_source IN ('DROPDOWN', 'MAP', 'GPS')),
            status                 TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
            created_by_account     UUID NOT NULL REFERENCES identity_projection.account (id),
            created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
            FOREIGN KEY (district_id, province_id) REFERENCES reference.admin_district (id, province_id),
            FOREIGN KEY (village_id, district_id) REFERENCES reference.admin_village (id, district_id),
            CHECK ((village_id IS NULL) = (village_missing_reason IS NOT NULL)),
            CHECK ((location IS NULL) = (location_source = 'DROPDOWN'))
        )""")

    op.execute("""
        CREATE TABLE asset.asset_parcel (
            asset_id       UUID NOT NULL REFERENCES asset.asset (id),
            parcel_id      UUID NOT NULL REFERENCES registry.land_parcel (id),
            relationship   TEXT NOT NULL DEFAULT 'PRIMARY' CHECK (relationship IN ('PRIMARY', 'ADDITIONAL')),
            effective_from DATE NOT NULL DEFAULT current_date,
            effective_to   DATE,
            PRIMARY KEY (asset_id, parcel_id, effective_from)
        )""")
    op.execute("""CREATE UNIQUE INDEX asset_one_primary_parcel ON asset.asset_parcel (asset_id)
                  WHERE relationship = 'PRIMARY' AND effective_to IS NULL""")
    op.execute("CREATE INDEX asset_parcel_parcel ON asset.asset_parcel (parcel_id)")

    op.execute(f"""
        CREATE TABLE asset.party_relationship (
            id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            asset_id           UUID NOT NULL REFERENCES asset.asset (id),
            party_id           UUID NOT NULL REFERENCES customer.party (id),
            role               TEXT NOT NULL CHECK (role IN ({ROLES})),
            status             TEXT NOT NULL DEFAULT 'CLAIMED' CHECK (status IN ('CLAIMED', 'VERIFIED', 'REJECTED', 'ENDED')),
            effective_from     DATE NOT NULL DEFAULT current_date,
            effective_to       DATE,
            created_by_account UUID NOT NULL REFERENCES identity_projection.account (id),
            created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
            decided_by_account UUID REFERENCES identity_projection.account (id),
            decided_at         TIMESTAMPTZ,
            evidence_ref       TEXT,
            decision_reason    TEXT,
            -- FR-AST-03: a claim changes state only through an evidence-linked decision.
            CHECK (status NOT IN ('VERIFIED', 'REJECTED') OR (decided_by_account IS NOT NULL AND evidence_ref IS NOT NULL))
        )""")
    op.execute("""CREATE UNIQUE INDEX asset_relationship_live_once ON asset.party_relationship (asset_id, party_id, role)
                  WHERE status IN ('CLAIMED', 'VERIFIED')""")
    op.execute("CREATE INDEX asset_relationship_party ON asset.party_relationship (party_id) WHERE status IN ('CLAIMED', 'VERIFIED')")

    # Deed images attach to titles; site photos to assets. Decisions may now concern titles and asset claims.
    op.execute("ALTER TABLE evidence.document DROP CONSTRAINT document_document_type_check")
    op.execute("""ALTER TABLE evidence.document ADD CONSTRAINT document_document_type_check CHECK (document_type IN (
                      'ENTERPRISE_REGISTRATION_CERTIFICATE', 'TAX_REGISTRATION_CERTIFICATE', 'AUTHORIZATION_LETTER',
                      'PERSONAL_ID', 'LAND_TITLE_DEED', 'SITE_PHOTO', 'OTHER'))""")
    op.execute("ALTER TABLE evidence.document_link DROP CONSTRAINT document_link_subject_type_check")
    op.execute("""ALTER TABLE evidence.document_link ADD CONSTRAINT document_link_subject_type_check
                  CHECK (subject_type IN ('PARTY', 'MANDATE', 'TITLE', 'ASSET'))""")
    op.execute("ALTER TABLE customer.verification_decision DROP CONSTRAINT verification_decision_subject_type_check")
    op.execute("""ALTER TABLE customer.verification_decision ADD CONSTRAINT verification_decision_subject_type_check
                  CHECK (subject_type IN ('PARTY', 'MANDATE', 'TITLE', 'ASSET_RELATIONSHIP'))""")


def downgrade() -> None:
    op.execute("ALTER TABLE customer.verification_decision DROP CONSTRAINT verification_decision_subject_type_check")
    op.execute("""ALTER TABLE customer.verification_decision ADD CONSTRAINT verification_decision_subject_type_check
                  CHECK (subject_type IN ('PARTY', 'MANDATE'))""")
    op.execute("ALTER TABLE evidence.document_link DROP CONSTRAINT document_link_subject_type_check")
    op.execute("""ALTER TABLE evidence.document_link ADD CONSTRAINT document_link_subject_type_check
                  CHECK (subject_type IN ('PARTY', 'MANDATE'))""")
    op.execute("ALTER TABLE evidence.document DROP CONSTRAINT document_document_type_check")
    op.execute("""ALTER TABLE evidence.document ADD CONSTRAINT document_document_type_check CHECK (document_type IN (
                      'ENTERPRISE_REGISTRATION_CERTIFICATE', 'TAX_REGISTRATION_CERTIFICATE', 'AUTHORIZATION_LETTER',
                      'PERSONAL_ID', 'OTHER'))""")
    for table in ("asset.party_relationship", "asset.asset_parcel", "asset.asset", "registry.title_duplicate_flag",
                  "registry.title_field_verification", "registry.land_right", "registry.title_party"):
        op.execute(f"DROP TABLE {table}")
    op.execute("DROP FUNCTION registry.check_share_total()")
    for table in ("land_title", "land_parcel"):
        op.execute(f"DROP TRIGGER {table}_no_delete ON registry.{table}")
    op.execute("DROP TABLE registry.land_title")
    op.execute("DROP TABLE registry.land_parcel")
