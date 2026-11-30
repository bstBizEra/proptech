"""Site facts on the asset (WP-0062 slice 4, BPP-DEV-001 PROP-01).

The owner's own record of the plot: frontage and depth in metres, road access and road width,
four utilities and the land use. Every column is nullable and NULL means unknown, never zero or
"no". Road access uses the valuation's road-access levels so the two lists cannot drift apart;
the valuation questions themselves are unchanged and are not filled from these facts.

Revision ID: 0020
Revises: 0019
"""

from alembic import op

revision = "0020"
down_revision = "0019"
branch_labels = None
depends_on = None

ROAD = "'PAVED_MAIN_ROAD', 'PAVED_SECONDARY', 'UNPAVED', 'FOOTPATH_ONLY', 'NO_LEGAL_ACCESS'"
LAND_USE = "'RESIDENTIAL', 'COMMERCIAL', 'MIXED_USE', 'AGRICULTURAL', 'INDUSTRIAL', 'VACANT'"
YES_NO = "('YES', 'NO')"


def upgrade() -> None:
    op.execute(f"""
        ALTER TABLE asset.asset
            ADD COLUMN frontage_m           NUMERIC(10,2) CHECK (frontage_m > 0),
            ADD COLUMN depth_m              NUMERIC(10,2) CHECK (depth_m > 0),
            ADD COLUMN road_access          TEXT CHECK (road_access IN ({ROAD})),
            ADD COLUMN road_width_m         NUMERIC(6,2) CHECK (road_width_m > 0),
            ADD COLUMN utility_electricity  TEXT CHECK (utility_electricity IN {YES_NO}),
            ADD COLUMN utility_water        TEXT CHECK (utility_water IN {YES_NO}),
            ADD COLUMN utility_drainage     TEXT CHECK (utility_drainage IN {YES_NO}),
            ADD COLUMN utility_internet     TEXT CHECK (utility_internet IN {YES_NO}),
            ADD COLUMN land_use             TEXT CHECK (land_use IN ({LAND_USE}))
    """)


def downgrade() -> None:
    op.execute("""
        ALTER TABLE asset.asset
            DROP COLUMN land_use, DROP COLUMN utility_internet, DROP COLUMN utility_drainage,
            DROP COLUMN utility_water, DROP COLUMN utility_electricity, DROP COLUMN road_width_m,
            DROP COLUMN road_access, DROP COLUMN depth_m, DROP COLUMN frontage_m
    """)
