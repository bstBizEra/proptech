"""Tell valuation officers when a valuation needs their review (WP-0129, experience map fix E).

Adds the notification kind VALUATION_REVIEW_NEEDED with the existing outcome RECEIVED, written to every active
valuation officer when a customer's request ends in REVIEW_REQUIRED. No link (the subject is the evaluation;
the officer opens the review desk).

Revision ID: 0028
Revises: 0027
"""

from alembic import op

revision = "0028"
down_revision = "0027"
branch_labels = None
depends_on = None

KINDS_OLD = ("('ASSET_CLAIM_DECIDED', 'ASSET_REQUEST_DECIDED', 'ASSET_PARTY_ADDED', 'MANDATE_DECIDED', 'VALUATION_REVIEWED', "
             "'STAFF_ROLE_DECIDED', 'CONTACT_RECEIVED', 'STAFF_ROLE_EXPIRING')")
KINDS_NEW = KINDS_OLD[:-1] + ", 'VALUATION_REVIEW_NEEDED')"


def _kinds(kinds: str) -> None:
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_kind_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN {kinds})")


def upgrade() -> None:
    _kinds(KINDS_NEW)


def downgrade() -> None:
    # Notifications are permanent (append-only trigger): refuse rather than leave rows the old check rejects.
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM outbox.notification WHERE kind = 'VALUATION_REVIEW_NEEDED') THEN
                RAISE EXCEPTION 'valuation review notifications exist; they are permanent, so 0028 cannot be downgraded';
            END IF;
        END $$""")
    _kinds(KINDS_OLD)
