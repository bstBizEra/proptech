"""Tell platform administrators when a contact message arrives (WP-0057).

The platform_admin role lives in the identity provider, not here, so the account projection now keeps
the role as last seen at sign-in (`platform_admin`). A new enquiry (migration 0017) notifies every
ACTIVE account with that flag: kind CONTACT_RECEIVED, outcome RECEIVED, no link, and no sender details
(the notification names the event only; the message is read in the admin area).

The flag follows the identity provider at each sign-in: an administrator added in the identity provider is
notified after their first sign-in, and one removed stops being notified at their next sign-in. Until
then a removed administrator can still receive the bare notice, but cannot open the inbox (the API checks
the live token on every request).

Revision ID: 0018
Revises: 0017
"""

from alembic import op

revision = "0018"
down_revision = "0017"
branch_labels = None
depends_on = None

KINDS_OLD = "('ASSET_CLAIM_DECIDED', 'ASSET_REQUEST_DECIDED', 'ASSET_PARTY_ADDED', 'MANDATE_DECIDED', 'VALUATION_REVIEWED', 'STAFF_ROLE_DECIDED')"
KINDS_NEW = KINDS_OLD[:-1] + ", 'CONTACT_RECEIVED')"
OUTCOMES_OLD = "('VERIFIED', 'REJECTED', 'ENDED', 'REVOKED', 'ISSUED', 'DECLINED')"
OUTCOMES_NEW = OUTCOMES_OLD[:-1] + ", 'RECEIVED')"


def upgrade() -> None:
    op.execute("ALTER TABLE identity_projection.account ADD COLUMN platform_admin BOOLEAN NOT NULL DEFAULT false")
    op.execute("CREATE INDEX account_platform_admin ON identity_projection.account (id) WHERE platform_admin")
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_kind_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN {KINDS_NEW})")
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_outcome_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_outcome_check CHECK (outcome IN {OUTCOMES_NEW})")


def downgrade() -> None:
    # Notifications are permanent (append-only trigger): refuse rather than leave rows the old checks reject.
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM outbox.notification WHERE kind = 'CONTACT_RECEIVED') THEN
                RAISE EXCEPTION 'contact notifications exist; they are permanent, so 0018 cannot be downgraded';
            END IF;
        END $$""")
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_outcome_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_outcome_check CHECK (outcome IN {OUTCOMES_OLD})")
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_kind_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN {KINDS_OLD})")
    op.execute("DROP INDEX identity_projection.account_platform_admin")
    op.execute("ALTER TABLE identity_projection.account DROP COLUMN platform_admin")
