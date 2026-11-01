"""Tell a person when they are made a valuation officer or the role is removed (WP-0034).

Adds the notification kind STAFF_ROLE_DECIDED to `outbox.notification` (migration 0011). Outcomes:
VERIFIED when a second administrator approves the grant, REVOKED when an administrator removes it.
The row is written in the decision's own transaction, carries codes only (no administrator's reason)
and no link: the person's account page shows what they can now open.

A rejected proposal is not notified: the person was never told of the proposal, and a refusal they
did not ask for would only disclose internal staffing deliberations.

Revision ID: 0015
Revises: 0014
"""

from alembic import op

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None

OLD = "('ASSET_CLAIM_DECIDED', 'ASSET_REQUEST_DECIDED', 'ASSET_PARTY_ADDED', 'MANDATE_DECIDED', 'VALUATION_REVIEWED')"
NEW = "('ASSET_CLAIM_DECIDED', 'ASSET_REQUEST_DECIDED', 'ASSET_PARTY_ADDED', 'MANDATE_DECIDED', 'VALUATION_REVIEWED', 'STAFF_ROLE_DECIDED')"


def upgrade() -> None:
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_kind_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN {NEW})")


def downgrade() -> None:
    # Notifications are permanent (append-only trigger), so a downgrade cannot remove the new kind's
    # rows; it refuses rather than leave rows the old constraint would reject.
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM outbox.notification WHERE kind = 'STAFF_ROLE_DECIDED') THEN
                RAISE EXCEPTION 'staff role notifications exist; they are permanent, so 0015 cannot be downgraded';
            END IF;
        END $$""")
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_kind_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN {OLD})")
