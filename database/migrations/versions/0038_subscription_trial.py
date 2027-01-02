"""A plan may begin with a free trial of 7 or 14 days (WP-0165, ADR-0005).

A trial is a running subscription that the person starts alone, so nobody has to have decided it.

Revision ID: 0038
Revises: 0037
"""

from alembic import op

revision = "0038"
down_revision = "0037"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE subscriptions.plan ADD COLUMN trial_days INTEGER NOT NULL DEFAULT 0 CHECK (trial_days IN (0, 7, 14))")
    op.execute("""ALTER TABLE subscriptions.subscription ADD COLUMN trial BOOLEAN NOT NULL DEFAULT FALSE,
                  DROP CONSTRAINT subscription_check1,
                  ADD CONSTRAINT subscription_active_check CHECK (status <> 'ACTIVE'
                      OR (num_nonnulls(starts_at, ends_at) = 2 AND (trial OR decided_by IS NOT NULL)))""")


def downgrade() -> None:
    # With a running trial the old check refuses, and so does this downgrade.
    op.execute("""ALTER TABLE subscriptions.subscription DROP CONSTRAINT subscription_active_check,
                  ADD CONSTRAINT subscription_check1 CHECK (status <> 'ACTIVE' OR num_nonnulls(starts_at, ends_at, decided_by) = 3)""")
    op.execute("ALTER TABLE subscriptions.subscription DROP COLUMN trial")
    op.execute("ALTER TABLE subscriptions.plan DROP COLUMN trial_days")
