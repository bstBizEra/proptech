"""Anonymous daily counters for the funnel stops before an account exists (WP-0132, experience map fix H).

One row per day and step holds a count and nothing else: no account, no address, no device, no cookie. They are
not personal data, so they need no consent and no purge. Only the steps the ratified KPIs need are allowed
(SI-1 counts registration starts; LANDING_VIEW shows how many visitors reach that button). Every later stop is
counted from records the platform keeps anyway (accounts, profiles, assets, valuations).

Revision ID: 0030
Revises: 0029
"""

from alembic import op

revision = "0030"
down_revision = "0029"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE SCHEMA IF NOT EXISTS analytics")
    op.execute("""
        CREATE TABLE analytics.funnel_daily (
            day   DATE NOT NULL,
            step  TEXT NOT NULL CHECK (step IN ('LANDING_VIEW', 'REGISTER_START')),
            count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
            PRIMARY KEY (day, step)
        )""")
    op.execute("COMMENT ON TABLE analytics.funnel_daily IS "
               "'Anonymous count per day and funnel step; no personal data (WP-0132)'")


def downgrade() -> None:
    op.execute("DROP TABLE analytics.funnel_daily")
    op.execute("DROP SCHEMA analytics")
