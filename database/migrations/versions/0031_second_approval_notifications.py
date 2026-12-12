"""Tell the second approver that a decision waits for them (WP-0139).

Adds the notification kinds VALUATION_PROPOSED (to every other active valuation officer when one proposes a
figure or a decline on a review case) and STAFF_ROLE_PROPOSED (to every other active platform administrator,
not the person proposed, when a staff role is proposed), both with the existing outcome RECEIVED and no link.

Revision ID: 0031
Revises: 0030
"""

from alembic import op

revision = "0031"
down_revision = "0030"
branch_labels = None
depends_on = None

KINDS_OLD = ("('ASSET_CLAIM_DECIDED', 'ASSET_REQUEST_DECIDED', 'ASSET_PARTY_ADDED', 'MANDATE_DECIDED', 'VALUATION_REVIEWED', "
             "'STAFF_ROLE_DECIDED', 'CONTACT_RECEIVED', 'STAFF_ROLE_EXPIRING', 'VALUATION_REVIEW_NEEDED')")
KINDS_NEW = KINDS_OLD[:-1] + ", 'VALUATION_PROPOSED', 'STAFF_ROLE_PROPOSED')"


def _kinds(kinds: str) -> None:
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_kind_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN {kinds})")


def upgrade() -> None:
    _kinds(KINDS_NEW)


def downgrade() -> None:
    # Notifications are permanent (append-only trigger): refuse rather than leave rows the old check rejects.
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM outbox.notification WHERE kind IN ('VALUATION_PROPOSED', 'STAFF_ROLE_PROPOSED')) THEN
                RAISE EXCEPTION 'second-approval notifications exist; they are permanent, so 0031 cannot be downgraded';
            END IF;
        END $$""")
    _kinds(KINDS_OLD)
