"""One live request or relationship per party and asset, whatever the role (WP-0074, WP-0071 finding P3).

0008 allowed one live row per role, so two representatives of one company asking at once could leave it
with two live roles on one asset. The index now covers (asset_id, party_id). If existing rows already break
the rule the migration stops and changes nothing: a reviewer must end one row of each pair first.

Revision ID: 0022
Revises: 0021
"""

from alembic import op

revision = "0022"
down_revision = "0021"
branch_labels = None
depends_on = None

LIVE = "('REQUESTED', 'CLAIMED', 'VERIFIED')"


def upgrade() -> None:
    op.execute(f"""
        DO $$
        DECLARE pairs integer;
        BEGIN
            SELECT count(*) INTO pairs FROM (SELECT 1 FROM asset.party_relationship WHERE status IN {LIVE}
                                             GROUP BY asset_id, party_id HAVING count(*) > 1) d;
            IF pairs > 0 THEN
                RAISE EXCEPTION '% party and asset pair(s) hold more than one live request or relationship; a reviewer must end one row of each pair before migration 0022 can run', pairs;
            END IF;
        END $$""")
    op.execute("DROP INDEX asset.asset_relationship_live_once")
    op.execute(f"CREATE UNIQUE INDEX asset_relationship_live_once ON asset.party_relationship (asset_id, party_id) "
               f"WHERE status IN {LIVE}")


def downgrade() -> None:
    op.execute("DROP INDEX asset.asset_relationship_live_once")
    op.execute(f"CREATE UNIQUE INDEX asset_relationship_live_once ON asset.party_relationship (asset_id, party_id, role) "
               f"WHERE status IN {LIVE}")
