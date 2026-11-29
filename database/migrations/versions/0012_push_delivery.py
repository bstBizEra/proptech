"""Push delivery foundation for in-app notifications (WP-0026).

Two tables beside `outbox.notification` (which stays append-only and never changes):

- `outbox.push_device` — a phone that asked to be notified: the Expo push token, its platform and
  the account it belongs to now. A token has one live owner; registering it from another account
  moves it (a phone changes hands); signing out or a provider "device not registered" answer
  revokes it. A token is a device identifier, so it is kept only while it is live.
- `outbox.push_dispatch` — the delivery state of one notification: PENDING until a dispatcher has
  tried it, then SENT, FAILED (retries exhausted), or a terminal skip: NO_DEVICE, READ (opened in
  the app before it was pushed) or STALE (older than the push window; a late push is noise).
  Attempts, the next retry time and the last provider error code are kept for operations.

Push text never carries the notification's content: lock screens are shared. The dispatcher sends
only "You have an update" in the account's language and the notification id; the app opens the
inbox, behind sign-in. Delivery stays switched off until a push provider credential exists.

Revision ID: 0012
Revises: 0011
"""

from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE outbox.push_device (
            id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            account_id   UUID NOT NULL REFERENCES identity_projection.account (id),
            platform     TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
            token        TEXT NOT NULL CHECK (token ~ '^Expo(nent)?PushToken\\[[A-Za-z0-9_-]{10,200}\\]$'),
            created_at   TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            last_seen_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            revoked_at   TIMESTAMPTZ,
            revoked_reason TEXT CHECK (revoked_reason IN ('SIGNED_OUT', 'NOT_REGISTERED', 'MOVED', 'LIMIT')),
            CONSTRAINT push_device_revoked_has_reason CHECK ((revoked_at IS NULL) = (revoked_reason IS NULL))
        )""")
    op.execute("CREATE INDEX push_device_live ON outbox.push_device (account_id) WHERE revoked_at IS NULL")
    # One live owner per token; revoked rows stay as history (no token reuse conflict).
    op.execute("CREATE UNIQUE INDEX push_device_token_live ON outbox.push_device (token) WHERE revoked_at IS NULL")

    op.execute("""
        CREATE TABLE outbox.push_dispatch (
            notification_id UUID PRIMARY KEY REFERENCES outbox.notification (id),
            status          TEXT NOT NULL DEFAULT 'PENDING'
                            CHECK (status IN ('PENDING', 'SENT', 'FAILED', 'NO_DEVICE', 'READ', 'STALE')),
            attempts        INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 10),
            next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            last_error      TEXT CHECK (length(last_error) <= 64),
            devices         INTEGER NOT NULL DEFAULT 0 CHECK (devices >= 0),
            updated_at      TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            CONSTRAINT push_dispatch_sent_reached_a_device CHECK (status <> 'SENT' OR devices > 0)
        )""")
    op.execute("CREATE INDEX push_dispatch_due ON outbox.push_dispatch (next_attempt_at) WHERE status = 'PENDING'")
    # A terminal state is final: a dispatcher bug can never re-send a delivered or skipped notice.
    op.execute("""
        CREATE FUNCTION outbox.push_dispatch_terminal() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF TG_OP = 'DELETE' OR OLD.status <> 'PENDING' THEN
                RAISE EXCEPTION 'outbox.push_dispatch % is final (% rejected)', OLD.status, TG_OP
                    USING ERRCODE = 'insufficient_privilege';
            END IF;
            RETURN NEW;
        END $$""")
    op.execute("""CREATE TRIGGER push_dispatch_final BEFORE UPDATE OR DELETE ON outbox.push_dispatch
                  FOR EACH ROW EXECUTE FUNCTION outbox.push_dispatch_terminal()""")
    op.execute("""
        CREATE FUNCTION outbox.push_dispatch_no_truncate() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'outbox.push_dispatch is a delivery record (TRUNCATE rejected)'
                USING ERRCODE = 'insufficient_privilege';
        END $$""")
    op.execute("""CREATE TRIGGER push_dispatch_no_truncate BEFORE TRUNCATE ON outbox.push_dispatch
                  FOR EACH STATEMENT EXECUTE FUNCTION outbox.push_dispatch_no_truncate()""")


def downgrade() -> None:
    op.execute("DROP TABLE outbox.push_dispatch")
    op.execute("DROP FUNCTION outbox.push_dispatch_terminal()")
    op.execute("DROP FUNCTION outbox.push_dispatch_no_truncate()")
    op.execute("DROP TABLE outbox.push_device")
