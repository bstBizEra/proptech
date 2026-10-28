"""Indicative valuation records (WP-0021; VS-2: FR-VAL-01..05/07/08/10, FR-MKT-01..05).

Wires the WP-0008 engine to durable, immutable records:

- `price_observation` — market price evidence entered by an analyst, with its source
  reference. A second analyst decides it (maker ≠ checker, enforced here); a decision
  is made once and never edited. Portal and social-media observations count only once
  verified on a cited, redacted screenshot (FR-MKT-02).
- `market_dataset` — one aggregation of a zone's eligible evidence (MKT-R1-1.0),
  identified by its digest; never changed.
- `evaluation` — one indicative valuation: the frozen asset snapshot, the criteria,
  every version and digest the engine bound, and the result or the reason it went to
  review. Never updated or deleted; a new evaluation supersedes the previous one
  (FR-VAL-03) through `supersedes_id`, so the history is a chain.

Revision ID: 0009
Revises: 0008
"""

from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None

CURRENCIES = "('LAK', 'USD', 'THB')"
SOURCE_CLASSES = "('APPRAISER_FIRM', 'RECORDED_TRANSACTION', 'PORTAL_LISTING', 'SOCIAL_LISTING', 'USER_REPORTED')"
CONFIDENCE = "('HIGH', 'MEDIUM', 'LOW', 'INSUFFICIENT')"
DOC_TYPES = ("'ENTERPRISE_REGISTRATION_CERTIFICATE', 'TAX_REGISTRATION_CERTIFICATE', 'AUTHORIZATION_LETTER', "
             "'PERSONAL_ID', 'LAND_TITLE_DEED', 'SITE_PHOTO', 'OTHER'")


def upgrade() -> None:
    op.execute("""
        CREATE FUNCTION valuation.reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'valuation.% is immutable (% rejected)', TG_TABLE_NAME, TG_OP
                USING ERRCODE = 'insufficient_privilege';
        END $$""")

    op.execute(f"""
        CREATE TABLE valuation.price_observation (
            id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            district_id         UUID NOT NULL REFERENCES reference.admin_district (id),
            village_id          UUID,
            source_class        TEXT NOT NULL CHECK (source_class IN {SOURCE_CLASSES}),
            price_basis         TEXT NOT NULL CHECK (price_basis IN ('APPRAISED', 'TRANSACTION', 'ASKING')),
            unit_price          NUMERIC(20,4) NOT NULL CHECK (unit_price > 0),
            currency            TEXT NOT NULL CHECK (currency IN {CURRENCIES}),
            observed_on         DATE NOT NULL,
            contributor         TEXT NOT NULL CHECK (length(contributor) BETWEEN 2 AND 200),
            source_reference    TEXT NOT NULL CHECK (length(source_reference) BETWEEN 3 AND 500),
            verification        TEXT NOT NULL DEFAULT 'UNVERIFIED' CHECK (verification IN ('UNVERIFIED', 'VERIFIED', 'REJECTED')),
            redaction_confirmed BOOLEAN NOT NULL DEFAULT false,
            created_by_account  UUID NOT NULL REFERENCES identity_projection.account (id),
            created_at          TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            decided_by_account  UUID REFERENCES identity_projection.account (id),
            decided_at          TIMESTAMPTZ,
            decision_reason     TEXT,
            cited_document_ids  UUID[] NOT NULL DEFAULT '{{}}',
            FOREIGN KEY (village_id, district_id) REFERENCES reference.admin_village (id, district_id),
            CONSTRAINT price_observation_maker_checker CHECK (decided_by_account IS DISTINCT FROM created_by_account),
            CONSTRAINT price_observation_decision_complete CHECK (
                (verification = 'UNVERIFIED') = (decided_by_account IS NULL)
                AND (decided_by_account IS NULL) = (decided_at IS NULL)
                AND (decided_by_account IS NULL) = (decision_reason IS NULL)),
            -- Portal and social-media screenshots carry sellers' personal data: verified only once redacted.
            CONSTRAINT price_observation_listing_redacted CHECK (
                verification <> 'VERIFIED' OR source_class NOT IN ('PORTAL_LISTING', 'SOCIAL_LISTING')
                OR (redaction_confirmed AND cardinality(cited_document_ids) > 0))
        )""")
    op.execute("CREATE INDEX price_observation_zone ON valuation.price_observation (district_id, village_id, currency)")
    # One decision, once: only UNVERIFIED rows change, and only their decision columns.
    op.execute("""
        CREATE FUNCTION valuation.price_observation_decide_once() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF OLD.verification <> 'UNVERIFIED'
               OR (NEW.id, NEW.district_id, NEW.village_id, NEW.source_class, NEW.price_basis, NEW.unit_price,
                   NEW.currency, NEW.observed_on, NEW.contributor, NEW.source_reference, NEW.created_by_account,
                   NEW.created_at)
                  IS DISTINCT FROM
                  (OLD.id, OLD.district_id, OLD.village_id, OLD.source_class, OLD.price_basis, OLD.unit_price,
                   OLD.currency, OLD.observed_on, OLD.contributor, OLD.source_reference, OLD.created_by_account,
                   OLD.created_at) THEN
                RAISE EXCEPTION 'a price observation is decided once and its evidence never edited'
                    USING ERRCODE = 'insufficient_privilege';
            END IF;
            RETURN NEW;
        END $$""")
    op.execute("""CREATE TRIGGER price_observation_decide_once BEFORE UPDATE ON valuation.price_observation
                  FOR EACH ROW EXECUTE FUNCTION valuation.price_observation_decide_once()""")

    op.execute(f"""
        CREATE TABLE valuation.market_dataset (
            id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            dataset_digest       TEXT NOT NULL UNIQUE CHECK (dataset_digest ~ '^[0-9a-f]{{64}}$'),
            ruleset_version      TEXT NOT NULL,
            zone_level           TEXT NOT NULL CHECK (zone_level IN ('VILLAGE', 'DISTRICT')),
            district_id          UUID NOT NULL REFERENCES reference.admin_district (id),
            village_id           UUID,
            currency             TEXT NOT NULL CHECK (currency IN {CURRENCIES}),
            as_of                DATE NOT NULL,
            confidence           TEXT NOT NULL CHECK (confidence IN {CONFIDENCE}),
            reference_unit_price NUMERIC(20,4),
            range_low            NUMERIC(20,4),
            range_high           NUMERIC(20,4),
            eligible_count       INTEGER NOT NULL CHECK (eligible_count >= 0),
            effective_n          NUMERIC(12,4) NOT NULL,
            dispersion           NUMERIC(12,4),
            source_mix           JSONB NOT NULL,
            excluded             JSONB NOT NULL,
            observation_ids      UUID[] NOT NULL,
            created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
            CHECK ((zone_level = 'VILLAGE') = (village_id IS NOT NULL)),
            CHECK ((confidence = 'INSUFFICIENT') = (reference_unit_price IS NULL)),
            CHECK (reference_unit_price IS NULL OR range_low <= reference_unit_price AND reference_unit_price <= range_high)
        )""")

    op.execute(f"""
        CREATE TABLE valuation.evaluation (
            id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            evaluation_no         TEXT NOT NULL UNIQUE CHECK (evaluation_no ~ '^EV-[0-9A-Z]{{8}}$'),
            asset_id              UUID NOT NULL REFERENCES asset.asset (id),
            requesting_party_id   UUID NOT NULL REFERENCES customer.party (id),
            requested_by_account  UUID NOT NULL REFERENCES identity_projection.account (id),
            evaluation_type       TEXT NOT NULL CHECK (evaluation_type IN ('AUTOMATED_INDICATIVE')),
            outcome               TEXT NOT NULL CHECK (outcome IN ('ISSUED', 'REVIEW_REQUIRED')),
            review_reason         TEXT,
            supersedes_id         UUID UNIQUE REFERENCES valuation.evaluation (id),
            snapshot              JSONB NOT NULL,
            snapshot_digest       TEXT NOT NULL CHECK (snapshot_digest ~ '^[0-9a-f]{{64}}$'),
            criteria              JSONB NOT NULL,
            limitations           TEXT[] NOT NULL,
            market_dataset_id     UUID REFERENCES valuation.market_dataset (id),
            model_version         TEXT NOT NULL,
            ruleset_version       TEXT NOT NULL,
            market_ruleset_version TEXT NOT NULL,
            currency              TEXT NOT NULL CHECK (currency IN {CURRENCIES}),
            eligible_area_sqm     NUMERIC(18,4) NOT NULL CHECK (eligible_area_sqm > 0),
            reference_unit_price  NUMERIC(20,4),
            adjustments           JSONB,
            land_baseline         NUMERIC(20,4),
            adjusted_land_value   NUMERIC(20,4),
            building_value        NUMERIC(20,4),
            indicative_value      NUMERIC(20,4),
            range_low_value       NUMERIC(20,4),
            range_high_value      NUMERIC(20,4),
            confidence            TEXT CHECK (confidence IN {CONFIDENCE}),
            input_digest          TEXT CHECK (input_digest ~ '^[0-9a-f]{{64}}$'),
            result_digest         TEXT CHECK (result_digest ~ '^[0-9a-f]{{64}}$'),
            calculated_at         TEXT NOT NULL,
            created_at            TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),   -- insertion order, even within one transaction
            CONSTRAINT evaluation_issued_is_complete CHECK (outcome <> 'ISSUED' OR (
                review_reason IS NULL AND market_dataset_id IS NOT NULL AND reference_unit_price IS NOT NULL
                AND adjustments IS NOT NULL AND land_baseline IS NOT NULL AND adjusted_land_value IS NOT NULL
                AND building_value IS NOT NULL AND indicative_value IS NOT NULL AND range_low_value IS NOT NULL
                AND range_high_value IS NOT NULL AND confidence IN ('HIGH', 'MEDIUM', 'LOW')
                AND input_digest IS NOT NULL AND result_digest IS NOT NULL
                AND range_low_value <= indicative_value AND indicative_value <= range_high_value)),
            -- Review means no automated figure is published (FR-VAL-07/10): never a value with a review flag.
            CONSTRAINT evaluation_review_has_no_value CHECK (outcome <> 'REVIEW_REQUIRED' OR (
                review_reason IS NOT NULL AND indicative_value IS NULL AND range_low_value IS NULL
                AND range_high_value IS NULL AND result_digest IS NULL))
        )""")
    op.execute("CREATE INDEX evaluation_asset ON valuation.evaluation (asset_id, requesting_party_id, created_at)")
    op.execute("CREATE INDEX evaluation_review ON valuation.evaluation (created_at) WHERE outcome = 'REVIEW_REQUIRED'")
    for table in ("market_dataset", "evaluation"):
        op.execute(f"""CREATE TRIGGER {table}_immutable BEFORE UPDATE OR DELETE ON valuation.{table}
                       FOR EACH ROW EXECUTE FUNCTION valuation.reject_mutation()""")
    for table in ("price_observation", "market_dataset", "evaluation"):
        op.execute(f"""CREATE TRIGGER {table}_no_truncate BEFORE TRUNCATE ON valuation.{table}
                       FOR EACH STATEMENT EXECUTE FUNCTION valuation.reject_mutation()""")
    op.execute("""CREATE TRIGGER price_observation_no_delete BEFORE DELETE ON valuation.price_observation
                  FOR EACH ROW EXECUTE FUNCTION valuation.reject_mutation()""")

    op.execute("ALTER TABLE evidence.document_link DROP CONSTRAINT document_link_subject_type_check")
    op.execute("""ALTER TABLE evidence.document_link ADD CONSTRAINT document_link_subject_type_check
                  CHECK (subject_type IN ('PARTY', 'MANDATE', 'TITLE', 'ASSET', 'ASSET_RELATIONSHIP', 'PRICE_OBSERVATION'))""")
    # Valuation report, sale contract or receipt, listing screenshot (redacted) behind a price.
    op.execute("ALTER TABLE evidence.document DROP CONSTRAINT document_document_type_check")
    op.execute(f"ALTER TABLE evidence.document ADD CONSTRAINT document_document_type_check CHECK (document_type IN ({DOC_TYPES}, 'MARKET_EVIDENCE'))")


def downgrade() -> None:
    op.execute("ALTER TABLE evidence.document DROP CONSTRAINT document_document_type_check")
    op.execute(f"ALTER TABLE evidence.document ADD CONSTRAINT document_document_type_check CHECK (document_type IN ({DOC_TYPES}))")
    op.execute("ALTER TABLE evidence.document_link DROP CONSTRAINT document_link_subject_type_check")
    op.execute("""ALTER TABLE evidence.document_link ADD CONSTRAINT document_link_subject_type_check
                  CHECK (subject_type IN ('PARTY', 'MANDATE', 'TITLE', 'ASSET', 'ASSET_RELATIONSHIP'))""")
    op.execute("DROP TABLE valuation.evaluation")
    op.execute("DROP TABLE valuation.market_dataset")
    op.execute("DROP TABLE valuation.price_observation")
    op.execute("DROP FUNCTION valuation.price_observation_decide_once()")
    op.execute("DROP FUNCTION valuation.reject_mutation()")
