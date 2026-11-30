"""Idempotency keys for create requests (WP-0090, BPP-BE-001 decision B-3).

A client may send `Idempotency-Key` on a create request. `workflow.idempotency_key` records, per account, which
key created which record, and a digest of the request. The row is written in the same transaction as the record:
a concurrent repeat waits on the primary key until the first commits, then replays it; if the first rolls back,
the repeat runs as new. A request that creates nothing commits no row, so its key stays free.

shortcut: rows are never purged; one small row per keyed create. A purge belongs to the worker (decision B-2).

Revision ID: 0023
Revises: 0022
"""

from alembic import op

revision = "0023"
down_revision = "0022"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE workflow.idempotency_key (
            account_id      UUID NOT NULL REFERENCES identity_projection.account (id),
            idempotency_key TEXT NOT NULL CHECK (idempotency_key ~ '^[!-~]{1,100}$'),
            operation       TEXT NOT NULL,
            request_digest  TEXT NOT NULL CHECK (request_digest ~ '^[0-9a-f]{64}$'),
            resource_id     UUID NOT NULL,
            created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
            PRIMARY KEY (account_id, idempotency_key)
        )""")
    op.execute("COMMENT ON TABLE workflow.idempotency_key IS "
               "'Which Idempotency-Key created which record, per account (WP-0090)'")


def downgrade() -> None:
    op.execute("DROP TABLE workflow.idempotency_key")
