"""In-app notifications for decisions people are waiting on (WP-0025).

`outbox.notification` holds one row per person per decision: an asset claim or link request
decided, a new party verified on an asset I am already linked to (so an owner learns at once if
someone is linked to their deed), a mandate decided, a valuation review completed. It is written
in the same transaction as the decision, so a decision is never recorded without its
notification, nor the reverse.

Privacy by construction:
- no free text: the row carries a kind, an outcome code and at most one link; every word the
  person reads comes from the client's Lao/English catalog, never from a reviewer's notes;
- a link only where the recipient can open it: a REJECTED, ENDED or REVOKED outcome carries
  no link (CHECK), so a refused link request never reveals which asset it was for;
- the recipient is an account, and only that account can list or mark it (API).

Append-only except reading: the one permitted change is setting read_at once.
Push and SMS delivery are not built (no push credentials; SMS waits on C-8/EF-08); a
dispatcher can later deliver from these rows without changing their shape.

Revision ID: 0011
Revises: 0010
"""

from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None

KINDS = "('ASSET_CLAIM_DECIDED', 'ASSET_REQUEST_DECIDED', 'ASSET_PARTY_ADDED', 'MANDATE_DECIDED', 'VALUATION_REVIEWED')"
OUTCOMES = "('VERIFIED', 'REJECTED', 'ENDED', 'REVOKED', 'ISSUED', 'DECLINED')"
OPENABLE = "('VERIFIED', 'ISSUED', 'DECLINED')"


def upgrade() -> None:
    op.execute(f"""
        CREATE TABLE outbox.notification (
            id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            recipient_account UUID NOT NULL REFERENCES identity_projection.account (id),
            kind              TEXT NOT NULL CHECK (kind IN {KINDS}),
            outcome           TEXT NOT NULL CHECK (outcome IN {OUTCOMES}),
            subject_id        UUID NOT NULL,
            link_type         TEXT CHECK (link_type IN ('ASSET', 'EVALUATION', 'ORGANIZATION')),
            link_id           UUID,
            created_at        TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            read_at           TIMESTAMPTZ,
            CONSTRAINT notification_link_pairs CHECK ((link_type IS NULL) = (link_id IS NULL)),
            CONSTRAINT notification_link_only_when_openable CHECK (link_id IS NULL OR outcome IN {OPENABLE}),
            CONSTRAINT notification_once UNIQUE (recipient_account, kind, subject_id, outcome)
        )""")
    op.execute("""CREATE INDEX notification_inbox ON outbox.notification (recipient_account, created_at DESC, id)""")
    op.execute("""
        CREATE FUNCTION outbox.notification_read_only() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF TG_OP = 'UPDATE' AND OLD.read_at IS NULL AND NEW.read_at IS NOT NULL
               AND (NEW.id, NEW.recipient_account, NEW.kind, NEW.outcome, NEW.subject_id, NEW.link_type, NEW.link_id,
                    NEW.created_at) IS NOT DISTINCT FROM
                   (OLD.id, OLD.recipient_account, OLD.kind, OLD.outcome, OLD.subject_id, OLD.link_type, OLD.link_id,
                    OLD.created_at) THEN
                RETURN NEW;
            END IF;
            RAISE EXCEPTION 'outbox.notification can only be marked read, once (% rejected)', TG_OP
                USING ERRCODE = 'insufficient_privilege';
        END $$""")
    op.execute("""CREATE TRIGGER notification_append_only BEFORE UPDATE OR DELETE ON outbox.notification
                  FOR EACH ROW EXECUTE FUNCTION outbox.notification_read_only()""")
    op.execute("""CREATE TRIGGER notification_no_truncate BEFORE TRUNCATE ON outbox.notification
                  FOR EACH STATEMENT EXECUTE FUNCTION outbox.notification_read_only()""")


def downgrade() -> None:
    op.execute("DROP TABLE outbox.notification")
    op.execute("DROP FUNCTION outbox.notification_read_only()")
