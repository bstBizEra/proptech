"""Indexes for the staff register, queues and decision history (WP-0122; API audit BA-03, section 4.6).

Index-only: no table, column or data changes. Each index is built CONCURRENTLY outside a transaction, so a live
database keeps taking reads and writes while it builds, and is dropped the same way on downgrade.

- asset.asset (province_id, district_id, status) and (created_at DESC, id): register filters and its default sort
- registry.title_field_verification (title_id) WHERE the field still waits for review: the register's title state
- registry.title_duplicate_flag (title_id) and (matched_title_id): the claims queue probes both sides per row
- customer.verification_decision (subject_id, decided_at): decision history per subject
- customer.representative_mandate (status, granted_at): the representatives queue and its count

Revision ID: 0027
Revises: 0026
"""

from alembic import op

revision = "0027"
down_revision = "0026"
branch_labels = None
depends_on = None

INDEXES = [
    ("asset_register_place", "asset.asset (province_id, district_id, status)"),
    ("asset_register_newest", "asset.asset (created_at DESC, id)"),
    ("title_field_waiting", "registry.title_field_verification (title_id) "
                            "WHERE status IN ('UNVERIFIED', 'EXTRACTED', 'REVIEW_REQUIRED')"),
    ("title_duplicate_flag_title", "registry.title_duplicate_flag (title_id)"),
    ("title_duplicate_flag_matched", "registry.title_duplicate_flag (matched_title_id)"),
    ("verification_decision_subject", "customer.verification_decision (subject_id, decided_at)"),
    ("mandate_queue", "customer.representative_mandate (status, granted_at)"),
]


def upgrade() -> None:
    with op.get_context().autocommit_block():
        for name, target in INDEXES:
            op.execute(f"CREATE INDEX CONCURRENTLY IF NOT EXISTS {name} ON {target}")


def downgrade() -> None:
    schema = {name: target.split(".")[0] for name, target in INDEXES}
    with op.get_context().autocommit_block():
        for name, _ in reversed(INDEXES):
            op.execute(f"DROP INDEX CONCURRENTLY IF EXISTS {schema[name]}.{name}")
