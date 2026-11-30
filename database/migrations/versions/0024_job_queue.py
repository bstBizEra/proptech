"""Durable background jobs (WP-0098, BPP-BE-001 BE-13, decision B-2).

`workflow.job` holds one row per piece of background work. A worker claims a due QUEUED row, or a RUNNING row
whose lease expired, with FOR UPDATE SKIP LOCKED, so several workers never take the same job. A failed job goes
back to QUEUED with a later run_after, until max_attempts; then it is DEAD and kept for a person to look at.
last_error holds an exception class name only, never a message, so no personal data lands here.
A unique index keeps at most one unfinished job per (kind, dedupe_key), which is how scheduled kinds stay single.

Revision ID: 0024
Revises: 0023
"""

from alembic import op

revision = "0024"
down_revision = "0023"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE workflow.job (
            id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            kind             TEXT NOT NULL CHECK (kind ~ '^[a-z_]+\\.[a-z_]+$'),
            payload          JSONB NOT NULL DEFAULT '{}'::jsonb,
            dedupe_key       TEXT,
            status           TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'RUNNING', 'DONE', 'DEAD')),
            attempts         INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
            max_attempts     INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts BETWEEN 1 AND 50),
            run_after        TIMESTAMPTZ NOT NULL DEFAULT now(),
            lease_owner      TEXT,
            lease_expires_at TIMESTAMPTZ,
            last_error       TEXT CHECK (last_error ~ '^[A-Za-z_][A-Za-z0-9_.]{0,99}$'),
            created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
            started_at       TIMESTAMPTZ,
            finished_at      TIMESTAMPTZ,
            CHECK ((status = 'RUNNING') = (lease_owner IS NOT NULL AND lease_expires_at IS NOT NULL)),
            CHECK ((status IN ('DONE', 'DEAD')) = (finished_at IS NOT NULL))
        )""")
    op.execute("COMMENT ON TABLE workflow.job IS 'Durable background jobs with lease, retry and dead-letter (WP-0098)'")
    op.execute("""CREATE UNIQUE INDEX job_unfinished_once ON workflow.job (kind, dedupe_key)
                  WHERE status IN ('QUEUED', 'RUNNING') AND dedupe_key IS NOT NULL""")
    op.execute("CREATE INDEX job_claimable ON workflow.job (run_after) WHERE status IN ('QUEUED', 'RUNNING')")


def downgrade() -> None:
    op.execute("DROP TABLE workflow.job")
