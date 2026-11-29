"""Customer profiles: parties, persons, organizations, addresses, representative mandates,
consent and verification decisions (WP-0013; FR-PRO-01..03, FR-REG-01; RN-0003).

Invariants enforced by the database, not only by the API:
- A party is exactly one of PERSON / ORGANIZATION (composite FK on (id, party_type)).
- One person profile per account.
- Organization registration numbers are unique after normalisation (separators and case
  ignored): the same enterprise cannot be registered twice (fraud/duplicate guard).
- TIN, when present, is 12 digits (TIN decree structure, RN-0003).
- An address's district belongs to its province, and its village (if any) to its district.
- At most one live mandate per (organization, person) and one current address per
  (party, purpose).
- Verification decisions are append-only (same trigger as audit.audit_event).

Revision ID: 0004
Revises: 0003
"""

from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

ENTERPRISE_FORMS = (
    "('INDIVIDUAL_ENTERPRISE', 'ORDINARY_PARTNERSHIP', 'LIMITED_PARTNERSHIP', 'LIMITED_COMPANY', "
    "'SOLE_LIMITED_COMPANY', 'PUBLIC_COMPANY', 'STATE_ENTERPRISE', 'MIXED_ENTERPRISE', 'COOPERATIVE', "
    "'OTHER_REGISTERED_ORGANIZATION')"
)
VERIFICATION_LEVELS = "('BASIC', 'IDENTITY_VERIFIED', 'OWNERSHIP_VERIFIED', 'ENHANCED_DUE_DILIGENCE')"


def upgrade() -> None:
    # Lets addresses reference (village, district) pairs so a village can never be
    # attached to the wrong district.
    op.execute("ALTER TABLE reference.admin_village ADD CONSTRAINT admin_village_id_district UNIQUE (id, district_id)")

    op.execute(f"""
        CREATE TABLE customer.party (
            id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            party_type         TEXT NOT NULL CHECK (party_type IN ('PERSON', 'ORGANIZATION')),
            verification_level TEXT NOT NULL DEFAULT 'BASIC' CHECK (verification_level IN {VERIFICATION_LEVELS}),
            status             TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CLOSED')),
            created_by_account UUID NOT NULL REFERENCES identity_projection.account (id),
            created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
            record_version     INTEGER NOT NULL DEFAULT 1,
            UNIQUE (id, party_type)
        )""")

    op.execute("""
        CREATE TABLE customer.person (
            party_id         UUID PRIMARY KEY,
            party_type       TEXT NOT NULL DEFAULT 'PERSON' CHECK (party_type = 'PERSON'),
            account_id       UUID NOT NULL UNIQUE REFERENCES identity_projection.account (id),
            name_lo          TEXT NOT NULL CHECK (length(btrim(name_lo)) > 0),
            name_en          TEXT,
            date_of_birth    DATE CHECK (date_of_birth > DATE '1900-01-01'),
            nationality      CHAR(2) CHECK (nationality ~ '^[A-Z]{2}$'),
            id_document_type TEXT CHECK (id_document_type IN ('LAO_ID_CARD', 'FAMILY_BOOK', 'PASSPORT', 'OTHER')),
            id_document_ref  TEXT,
            occupation       TEXT,
            phone            TEXT,
            email            TEXT,
            FOREIGN KEY (party_id, party_type) REFERENCES customer.party (id, party_type)
        )""")

    op.execute(f"""
        CREATE TABLE customer.organization (
            party_id            UUID PRIMARY KEY,
            party_type          TEXT NOT NULL DEFAULT 'ORGANIZATION' CHECK (party_type = 'ORGANIZATION'),
            legal_name_lo       TEXT NOT NULL CHECK (length(btrim(legal_name_lo)) > 0),
            legal_name_en       TEXT,
            enterprise_form     TEXT NOT NULL CHECK (enterprise_form IN {ENTERPRISE_FORMS}),
            registration_number TEXT NOT NULL CHECK (length(btrim(registration_number)) > 0),
            registration_number_normalized TEXT GENERATED ALWAYS AS
                (upper(regexp_replace(registration_number, '[^0-9A-Za-z]', '', 'g'))) STORED,
            registration_date   DATE,
            tax_id              TEXT CHECK (tax_id ~ '^[0-9]{{12}}$'),
            FOREIGN KEY (party_id, party_type) REFERENCES customer.party (id, party_type),
            UNIQUE (registration_number_normalized)
        )""")

    op.execute("""
        CREATE TABLE customer.address (
            id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            party_id        UUID NOT NULL REFERENCES customer.party (id),
            purpose         TEXT NOT NULL CHECK (purpose IN ('REGISTERED', 'RESIDENTIAL', 'MAILING')),
            province_id     UUID NOT NULL,
            district_id     UUID NOT NULL,
            village_id      UUID,
            village_missing_reason TEXT CHECK (village_missing_reason IN ('NO_VILLAGE_DATA')),
            address_line    TEXT,
            location        geometry(Point, 4326),
            location_source TEXT NOT NULL CHECK (location_source IN ('DROPDOWN', 'MAP', 'GPS')),
            valid_from      TIMESTAMPTZ NOT NULL DEFAULT now(),
            valid_to        TIMESTAMPTZ,
            FOREIGN KEY (district_id, province_id) REFERENCES reference.admin_district (id, province_id),
            FOREIGN KEY (village_id, district_id) REFERENCES reference.admin_village (id, district_id),
            CHECK ((village_id IS NULL) = (village_missing_reason IS NOT NULL)),
            CHECK ((location IS NULL) = (location_source = 'DROPDOWN'))
        )""")
    op.execute("""CREATE UNIQUE INDEX address_current_per_purpose
                  ON customer.address (party_id, purpose) WHERE valid_to IS NULL""")

    op.execute("""
        CREATE TABLE customer.representative_mandate (
            id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            organization_party_id UUID NOT NULL REFERENCES customer.organization (party_id),
            person_party_id       UUID NOT NULL REFERENCES customer.person (party_id),
            role                  TEXT NOT NULL CHECK (role IN ('OWNER', 'DIRECTOR', 'AUTHORIZED_SIGNATORY', 'DELEGATE')),
            status                TEXT NOT NULL DEFAULT 'CLAIMED'
                                  CHECK (status IN ('CLAIMED', 'VERIFIED', 'REJECTED', 'REVOKED')),
            evidence_ref          TEXT,
            granted_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
            decided_by_account    UUID REFERENCES identity_projection.account (id),
            decided_at            TIMESTAMPTZ,
            decision_reason       TEXT,
            record_version        INTEGER NOT NULL DEFAULT 1,
            CHECK ((status = 'VERIFIED') <= (evidence_ref IS NOT NULL AND decided_by_account IS NOT NULL))
        )""")
    op.execute("""CREATE UNIQUE INDEX mandate_live_once
                  ON customer.representative_mandate (organization_party_id, person_party_id)
                  WHERE status IN ('CLAIMED', 'VERIFIED')""")
    op.execute("CREATE INDEX mandate_person ON customer.representative_mandate (person_party_id)")

    op.execute("""
        CREATE TABLE customer.consent (
            id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            account_id       UUID NOT NULL REFERENCES identity_projection.account (id),
            document         TEXT NOT NULL CHECK (document IN ('TERMS', 'PRIVACY')),
            document_version TEXT NOT NULL,
            accepted_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
            UNIQUE (account_id, document, document_version)
        )""")

    op.execute("""
        CREATE TABLE customer.verification_decision (
            id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            subject_type       TEXT NOT NULL CHECK (subject_type IN ('PARTY', 'MANDATE')),
            subject_id         UUID NOT NULL,
            from_value         TEXT NOT NULL,
            to_value           TEXT NOT NULL,
            decided_by_account UUID NOT NULL REFERENCES identity_projection.account (id),
            evidence_ref       TEXT NOT NULL CHECK (length(btrim(evidence_ref)) >= 3),
            reason             TEXT NOT NULL CHECK (length(btrim(reason)) >= 3),
            decided_at         TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
        )""")
    op.execute("""CREATE TRIGGER verification_decision_append_only
                  BEFORE UPDATE OR DELETE ON customer.verification_decision
                  FOR EACH ROW EXECUTE FUNCTION audit.reject_mutation()""")


def downgrade() -> None:
    for table in ("verification_decision", "consent", "representative_mandate", "address",
                  "organization", "person", "party"):
        op.execute(f"DROP TABLE customer.{table}")
    op.execute("ALTER TABLE reference.admin_village DROP CONSTRAINT admin_village_id_district")
