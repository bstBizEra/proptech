"""Remind people before a valuation officer grant expires (WP-0106).

Adds the notification kind STAFF_ROLE_EXPIRING with two outcomes: EXPIRING (to the officer) and RENEWAL_DUE
(to the platform administrators, who can propose the role again). Neither carries a link (the subject is the
grant). The worker job staff.expiry_reminders writes them 30 days ahead; notification_once sends each once.

Revision ID: 0026
Revises: 0025
"""

from alembic import op

revision = "0026"
down_revision = "0025"
branch_labels = None
depends_on = None

KINDS_OLD = ("('ASSET_CLAIM_DECIDED', 'ASSET_REQUEST_DECIDED', 'ASSET_PARTY_ADDED', 'MANDATE_DECIDED', 'VALUATION_REVIEWED', "
             "'STAFF_ROLE_DECIDED', 'CONTACT_RECEIVED')")
KINDS_NEW = KINDS_OLD[:-1] + ", 'STAFF_ROLE_EXPIRING')"
OUTCOMES_OLD = "('VERIFIED', 'REJECTED', 'ENDED', 'REVOKED', 'ISSUED', 'DECLINED', 'RECEIVED')"
OUTCOMES_NEW = OUTCOMES_OLD[:-1] + ", 'EXPIRING', 'RENEWAL_DUE')"


def _checks(kinds: str, outcomes: str) -> None:
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_kind_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN {kinds})")
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_outcome_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_outcome_check CHECK (outcome IN {outcomes})")


def upgrade() -> None:
    _checks(KINDS_NEW, OUTCOMES_NEW)


def downgrade() -> None:
    # Notifications are permanent (append-only trigger): refuse rather than leave rows the old checks reject.
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM outbox.notification WHERE kind = 'STAFF_ROLE_EXPIRING') THEN
                RAISE EXCEPTION 'grant expiry notifications exist; they are permanent, so 0026 cannot be downgraded';
            END IF;
        END $$""")
    _checks(KINDS_OLD, OUTCOMES_OLD)
