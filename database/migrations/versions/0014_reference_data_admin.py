"""Reference-data administration: governed corrections with permanent history (WP-0033, FR-AUD-02).

Platform administrators can correct provinces, districts and villages (e.g. add the Lao names the NGD
seed does not carry), add villages, retire villages, and verify or reject a unit. The database makes the
history impossible to lose or bypass:

- `reference.admin_unit_revision` — one append-only row per change: the unit, its version after the
  change, the action, the governed fields before and after, the reason and who made it.
- A trigger on the three unit tables. Any change to a governed field (names, code, location, validity,
  verification status — everything except the boundary geometry the official loaders maintain) must
  carry an actor and a reason set for the transaction (`proptech.actor`, `proptech.reason`) and must
  bump `record_version` by exactly one; the trigger then writes the revision itself. A raw UPDATE without
  them fails, so no change is silent. DELETE and TRUNCATE are refused: units are retired (valid_to),
  never removed.

A correction keeps the unit's id on purpose: assets, addresses and market price evidence reference it,
and the market price of a village is computed over its id. Real merges and splits are a retirement plus
new units. Imported rows keep their source and source version.

Revision ID: 0014
Revises: 0013
"""

from alembic import op

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None

UNITS = ("admin_province", "admin_district", "admin_village")
LEVEL = {"admin_province": "province", "admin_district": "district", "admin_village": "village"}


def upgrade() -> None:
    op.execute("""
        CREATE TABLE reference.admin_unit_revision (
            id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            unit_level         TEXT NOT NULL CHECK (unit_level IN ('province', 'district', 'village')),
            unit_id            UUID NOT NULL,
            record_version     INTEGER NOT NULL CHECK (record_version >= 1),
            action             TEXT NOT NULL CHECK (action IN ('CREATED', 'CORRECTED', 'RETIRED', 'VERIFIED', 'REJECTED')),
            before             JSONB,
            after              JSONB NOT NULL,
            reason             TEXT NOT NULL CHECK (length(btrim(reason)) >= 3),
            changed_by_account UUID NOT NULL REFERENCES identity_projection.account (id),
            changed_at         TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            UNIQUE (unit_level, unit_id, record_version)
        )""")
    op.execute("CREATE INDEX admin_unit_revision_unit ON reference.admin_unit_revision (unit_level, unit_id, record_version)")
    op.execute("""
        CREATE FUNCTION reference.admin_unit_revision_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'reference.admin_unit_revision is a permanent record (% rejected)', TG_OP
                USING ERRCODE = 'insufficient_privilege';
        END $$""")
    op.execute("""CREATE TRIGGER admin_unit_revision_append_only BEFORE UPDATE OR DELETE ON reference.admin_unit_revision
                  FOR EACH ROW EXECUTE FUNCTION reference.admin_unit_revision_immutable()""")
    op.execute("""CREATE TRIGGER admin_unit_revision_no_truncate BEFORE TRUNCATE ON reference.admin_unit_revision
                  FOR EACH STATEMENT EXECUTE FUNCTION reference.admin_unit_revision_immutable()""")

    # Governed fields = the whole row except the loader-maintained boundary and the version counter.
    op.execute("""
        CREATE FUNCTION reference.admin_unit_governed(r JSONB) RETURNS JSONB LANGUAGE sql IMMUTABLE AS $$
            SELECT r - 'boundary' - 'record_version' - 'location'
        $$""")
    op.execute("""
        CREATE FUNCTION reference.admin_unit_change() RETURNS trigger LANGUAGE plpgsql AS $$
        DECLARE
            old_doc JSONB;
            new_doc JSONB;
            actor   TEXT := nullif(current_setting('proptech.actor', true), '');
            why     TEXT := nullif(current_setting('proptech.reason', true), '');
            act     TEXT := coalesce(nullif(current_setting('proptech.action', true), ''), 'CORRECTED');
        BEGIN
            IF TG_OP = 'DELETE' THEN
                RAISE EXCEPTION 'reference units are retired (valid_to), never deleted'
                    USING ERRCODE = 'insufficient_privilege';
            END IF;
            old_doc := reference.admin_unit_governed(to_jsonb(OLD));
            new_doc := reference.admin_unit_governed(to_jsonb(NEW));
            IF TG_TABLE_NAME = 'admin_village' THEN
                old_doc := old_doc || jsonb_build_object('location', ST_AsText(OLD.location));
                new_doc := new_doc || jsonb_build_object('location', ST_AsText(NEW.location));
            END IF;
            IF old_doc IS NOT DISTINCT FROM new_doc THEN
                RETURN NEW;                                  -- boundary refresh by the official loaders
            END IF;
            IF actor IS NULL OR why IS NULL THEN
                RAISE EXCEPTION 'reference change on % needs proptech.actor and proptech.reason (no silent edits)', TG_TABLE_NAME
                    USING ERRCODE = 'insufficient_privilege';
            END IF;
            IF NEW.record_version <> OLD.record_version + 1 THEN
                RAISE EXCEPTION 'reference change on % must bump record_version by one', TG_TABLE_NAME
                    USING ERRCODE = 'insufficient_privilege';
            END IF;
            INSERT INTO reference.admin_unit_revision
                (unit_level, unit_id, record_version, action, before, after, reason, changed_by_account)
            VALUES (TG_ARGV[0], NEW.id, NEW.record_version, act, old_doc, new_doc, why, actor::uuid);
            RETURN NEW;
        END $$""")
    for table in UNITS:
        op.execute(f"""CREATE TRIGGER {table}_governed BEFORE UPDATE OR DELETE ON reference.{table}
                       FOR EACH ROW EXECUTE FUNCTION reference.admin_unit_change('{LEVEL[table]}')""")
        op.execute(f"""CREATE TRIGGER {table}_no_truncate BEFORE TRUNCATE ON reference.{table}
                       FOR EACH STATEMENT EXECUTE FUNCTION reference.admin_unit_revision_immutable()""")


def downgrade() -> None:
    for table in UNITS:
        op.execute(f"DROP TRIGGER {table}_no_truncate ON reference.{table}")
        op.execute(f"DROP TRIGGER {table}_governed ON reference.{table}")
    op.execute("DROP FUNCTION reference.admin_unit_change()")
    op.execute("DROP FUNCTION reference.admin_unit_governed(JSONB)")
    op.execute("DROP TABLE reference.admin_unit_revision")
    op.execute("DROP FUNCTION reference.admin_unit_revision_immutable()")
