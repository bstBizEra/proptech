"""Identity projection and the append-only audit spine (WP-0012; ADR-0001 §3; FR-AUD-01, FR-REG-01..03).

- `identity_projection.account`: the minimum local record of an OIDC identity —
  (issuer, subject), status, preferred language. No password, no PII (Invariant 10);
  profile data belongs to the `customer` domain under its own consent.
- `audit.audit_event`: append-only. A trigger rejects UPDATE and DELETE so the
  guarantee holds even for code paths that forget it (S-E8-01 spine).

Revision ID: 0003
Revises: 0002
"""

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE identity_projection.account (
            id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            issuer             TEXT NOT NULL,
            subject            TEXT NOT NULL,
            status             TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION'
                               CHECK (status IN ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'LOCKED', 'CLOSED')),
            preferred_language TEXT NOT NULL DEFAULT 'lo' CHECK (preferred_language IN ('lo', 'en')),
            created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
            last_seen_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
            record_version     INTEGER NOT NULL DEFAULT 1,
            UNIQUE (issuer, subject)
        )""")

    op.execute("""
        CREATE TABLE audit.audit_event (
            id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            occurred_at      TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            actor_account_id UUID,
            actor_issuer     TEXT,
            actor_subject    TEXT,
            actor_roles      TEXT[] NOT NULL DEFAULT '{}',
            action           TEXT NOT NULL,
            resource_type    TEXT NOT NULL,
            resource_id      TEXT,
            before           JSONB,
            after            JSONB,
            reason           TEXT,
            correlation_id   TEXT
        )""")
    op.execute("CREATE INDEX audit_event_resource ON audit.audit_event (resource_type, resource_id, occurred_at)")
    op.execute("CREATE INDEX audit_event_actor ON audit.audit_event (actor_account_id, occurred_at)")
    op.execute("""
        CREATE FUNCTION audit.reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'audit.audit_event is append-only (% rejected)', TG_OP
                USING ERRCODE = 'insufficient_privilege';
        END $$""")
    op.execute("""
        CREATE TRIGGER audit_event_append_only
        BEFORE UPDATE OR DELETE ON audit.audit_event
        FOR EACH ROW EXECUTE FUNCTION audit.reject_mutation()""")
    # TRUNCATE bypasses row triggers; block it with a statement trigger.
    op.execute("""
        CREATE TRIGGER audit_event_no_truncate
        BEFORE TRUNCATE ON audit.audit_event
        FOR EACH STATEMENT EXECUTE FUNCTION audit.reject_mutation()""")


def downgrade() -> None:
    op.execute("DROP TABLE audit.audit_event")
    op.execute("DROP FUNCTION audit.reject_mutation()")
    op.execute("DROP TABLE identity_projection.account")
