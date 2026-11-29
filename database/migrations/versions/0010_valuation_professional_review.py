"""Professional review of valuations that need a person (WP-0022; FR-VAL-07/09/10 review path, AB-03, AB-08).

An automated valuation that ends REVIEW_REQUIRED (too little evidence, adjustments outside the
guard band, buildings without a cost table) is worked by reviewers, maker-checker:

- `review_proposal` — a reviewer proposes to ISSUE (their land price per m² and range, the site
  criteria they confirm, a building value until EF-11 exists, a confidence, cited documents) or to
  DECLINE (a reason code). Append-only.
- `review_decision` — a second reviewer APPROVEs or RETURNs it, once. The checker can never be
  the maker: the decision row repeats the maker, tied to the proposal by a composite foreign key,
  and a CHECK forbids them being equal. Append-only.
- An approval issues a NEW evaluation (type PROFESSIONAL_REVIEW, outcome ISSUED or DECLINED) that
  supersedes the review case — the original record never changes (FR-VAL-03).

Revision ID: 0010
Revises: 0009
"""

from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None

NO_VALUE = ("review_reason IS NOT NULL AND indicative_value IS NULL AND range_low_value IS NULL "
            "AND range_high_value IS NULL AND result_digest IS NULL")


def upgrade() -> None:
    op.execute("""
        CREATE TABLE valuation.review_proposal (
            id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            evaluation_id         UUID NOT NULL REFERENCES valuation.evaluation (id),
            kind                  TEXT NOT NULL CHECK (kind IN ('ISSUE', 'DECLINE')),
            criteria              JSONB,
            reference_unit_price  NUMERIC(20,4) CHECK (reference_unit_price > 0),
            range_low_unit_price  NUMERIC(20,4) CHECK (range_low_unit_price > 0),
            range_high_unit_price NUMERIC(20,4),
            building_value        NUMERIC(20,4) CHECK (building_value >= 0),
            confidence            TEXT CHECK (confidence IN ('HIGH', 'MEDIUM', 'LOW')),
            decline_reason        TEXT CHECK (decline_reason IN ('SITE_INSPECTION_NEEDED', 'INSUFFICIENT_INFORMATION',
                                                                 'OUTSIDE_SCOPE', 'TITLE_CONCERN')),
            reason                TEXT NOT NULL CHECK (length(reason) BETWEEN 3 AND 2000),
            cited_document_ids    UUID[] NOT NULL DEFAULT '{}',
            proposed_by_account   UUID NOT NULL REFERENCES identity_projection.account (id),
            proposed_at           TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            UNIQUE (id, proposed_by_account),
            CONSTRAINT review_proposal_issue_is_complete CHECK (kind <> 'ISSUE' OR (
                criteria IS NOT NULL AND reference_unit_price IS NOT NULL AND range_low_unit_price IS NOT NULL
                AND range_high_unit_price IS NOT NULL AND building_value IS NOT NULL AND confidence IS NOT NULL
                AND decline_reason IS NULL AND cardinality(cited_document_ids) > 0
                AND range_low_unit_price <= reference_unit_price AND reference_unit_price <= range_high_unit_price)),
            CONSTRAINT review_proposal_decline_has_no_figure CHECK (kind <> 'DECLINE' OR (
                decline_reason IS NOT NULL AND reference_unit_price IS NULL AND building_value IS NULL))
        )""")
    op.execute("CREATE INDEX review_proposal_evaluation ON valuation.review_proposal (evaluation_id, proposed_at)")

    op.execute("""
        CREATE TABLE valuation.review_decision (
            proposal_id            UUID PRIMARY KEY,
            proposed_by_account    UUID NOT NULL,
            decision               TEXT NOT NULL CHECK (decision IN ('APPROVE', 'RETURN')),
            reason                 TEXT NOT NULL CHECK (length(reason) BETWEEN 3 AND 2000),
            decided_by_account     UUID NOT NULL REFERENCES identity_projection.account (id),
            decided_at             TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            resulting_evaluation_id UUID UNIQUE REFERENCES valuation.evaluation (id),
            FOREIGN KEY (proposal_id, proposed_by_account)
                REFERENCES valuation.review_proposal (id, proposed_by_account),
            CONSTRAINT review_decision_maker_checker CHECK (decided_by_account <> proposed_by_account),
            CONSTRAINT review_decision_approval_issues CHECK ((decision = 'APPROVE') = (resulting_evaluation_id IS NOT NULL))
        )""")
    for table in ("review_proposal", "review_decision"):
        op.execute(f"""CREATE TRIGGER {table}_immutable BEFORE UPDATE OR DELETE ON valuation.{table}
                       FOR EACH ROW EXECUTE FUNCTION valuation.reject_mutation()""")
        op.execute(f"""CREATE TRIGGER {table}_no_truncate BEFORE TRUNCATE ON valuation.{table}
                       FOR EACH STATEMENT EXECUTE FUNCTION valuation.reject_mutation()""")

    # A reviewed result is a new evaluation that points at the proposal it came from.
    op.execute("ALTER TABLE valuation.evaluation ADD COLUMN review_proposal_id UUID UNIQUE REFERENCES valuation.review_proposal (id)")
    op.execute("ALTER TABLE valuation.evaluation DROP CONSTRAINT evaluation_evaluation_type_check")
    op.execute("""ALTER TABLE valuation.evaluation ADD CONSTRAINT evaluation_evaluation_type_check
                  CHECK (evaluation_type IN ('AUTOMATED_INDICATIVE', 'PROFESSIONAL_REVIEW'))""")
    op.execute("""ALTER TABLE valuation.evaluation ADD CONSTRAINT evaluation_review_has_proposal
                  CHECK ((evaluation_type = 'PROFESSIONAL_REVIEW') = (review_proposal_id IS NOT NULL))""")
    op.execute("ALTER TABLE valuation.evaluation DROP CONSTRAINT evaluation_outcome_check")
    op.execute("""ALTER TABLE valuation.evaluation ADD CONSTRAINT evaluation_outcome_check
                  CHECK (outcome IN ('ISSUED', 'REVIEW_REQUIRED', 'DECLINED'))""")
    # Only a reviewer declines; a declined case, like a review case, never carries a figure.
    op.execute(f"""ALTER TABLE valuation.evaluation ADD CONSTRAINT evaluation_declined_has_no_value
                   CHECK (outcome <> 'DECLINED' OR (evaluation_type = 'PROFESSIONAL_REVIEW' AND {NO_VALUE}))""")

    op.execute("ALTER TABLE evidence.document_link DROP CONSTRAINT document_link_subject_type_check")
    op.execute("""ALTER TABLE evidence.document_link ADD CONSTRAINT document_link_subject_type_check
                  CHECK (subject_type IN ('PARTY', 'MANDATE', 'TITLE', 'ASSET', 'ASSET_RELATIONSHIP', 'PRICE_OBSERVATION',
                                          'EVALUATION'))""")


def downgrade() -> None:
    op.execute("ALTER TABLE evidence.document_link DROP CONSTRAINT document_link_subject_type_check")
    op.execute("""ALTER TABLE evidence.document_link ADD CONSTRAINT document_link_subject_type_check
                  CHECK (subject_type IN ('PARTY', 'MANDATE', 'TITLE', 'ASSET', 'ASSET_RELATIONSHIP', 'PRICE_OBSERVATION'))""")
    op.execute("ALTER TABLE valuation.evaluation DROP CONSTRAINT evaluation_declined_has_no_value")
    op.execute("ALTER TABLE valuation.evaluation DROP CONSTRAINT evaluation_outcome_check")
    op.execute("""ALTER TABLE valuation.evaluation ADD CONSTRAINT evaluation_outcome_check
                  CHECK (outcome IN ('ISSUED', 'REVIEW_REQUIRED'))""")
    op.execute("ALTER TABLE valuation.evaluation DROP CONSTRAINT evaluation_review_has_proposal")
    op.execute("ALTER TABLE valuation.evaluation DROP CONSTRAINT evaluation_evaluation_type_check")
    op.execute("""ALTER TABLE valuation.evaluation ADD CONSTRAINT evaluation_evaluation_type_check
                  CHECK (evaluation_type IN ('AUTOMATED_INDICATIVE'))""")
    op.execute("ALTER TABLE valuation.evaluation DROP COLUMN review_proposal_id")
    op.execute("DROP TABLE valuation.review_decision")
    op.execute("DROP TABLE valuation.review_proposal")
