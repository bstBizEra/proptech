"""The four other valuation answers as site facts (WP-0154).

Corner plot, land level, flooding and plot shape join road access and utilities on the asset, with the same
levels as the valuation questions, so the owner answers each question once: a valuation starts from these
facts, and an answer given in a valuation fills a fact that was still unknown. NULL means unknown.

Revision ID: 0033
Revises: 0032
"""

from alembic import op

revision = "0033"
down_revision = "0032"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE asset.asset
            ADD COLUMN corner_plot    TEXT CHECK (corner_plot IN ('YES', 'NO')),
            ADD COLUMN land_level     TEXT CHECK (land_level IN ('ABOVE_ROAD', 'LEVEL_WITH_ROAD', 'BELOW_ROAD_UP_TO_1M',
                                                             'BELOW_ROAD_OVER_1M')),
            ADD COLUMN flood_exposure TEXT CHECK (flood_exposure IN ('NONE_KNOWN', 'OCCASIONAL', 'FREQUENT')),
            ADD COLUMN plot_shape     TEXT CHECK (plot_shape IN ('REGULAR', 'IRREGULAR'))
    """)


def downgrade() -> None:
    op.execute("ALTER TABLE asset.asset DROP COLUMN plot_shape, DROP COLUMN flood_exposure, DROP COLUMN land_level, "
               "DROP COLUMN corner_plot")
