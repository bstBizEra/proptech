"""Evidence documents (WP-0016; FR-DOC-01..03, S-E6-01/02, TF-001 §10).

Metadata lives here; the bytes live in a private S3-compatible bucket.

- One row per stored object with the TF-001 §10 field list: object key, tenant, type,
  media type, size, SHA-256, uploader, scan status, retention class, encryption status,
  source. Infected uploads keep their metadata (fraud signal) but never their bytes.
- Documents attach to subjects (a party or a representative mandate) through links,
  so assets and titles can be added later without touching this table.
- Admin decisions can cite stored documents; citations are append-only like decisions.

Revision ID: 0006
Revises: 0005
"""

from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE evidence.document (
            id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tenant_id           TEXT NOT NULL DEFAULT 'T01',
            object_key          TEXT UNIQUE,
            document_type       TEXT NOT NULL CHECK (document_type IN (
                                    'ENTERPRISE_REGISTRATION_CERTIFICATE', 'TAX_REGISTRATION_CERTIFICATE',
                                    'AUTHORIZATION_LETTER', 'PERSONAL_ID', 'OTHER')),
            media_type          TEXT NOT NULL CHECK (media_type IN ('application/pdf', 'image/jpeg', 'image/png')),
            size_bytes          BIGINT NOT NULL CHECK (size_bytes > 0),
            sha256              TEXT NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
            original_filename   TEXT NOT NULL CHECK (length(original_filename) BETWEEN 1 AND 120),
            uploaded_by_account UUID NOT NULL REFERENCES identity_projection.account (id),
            uploaded_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
            scan_status         TEXT NOT NULL DEFAULT 'PENDING' CHECK (scan_status IN ('PENDING', 'CLEAN', 'INFECTED')),
            scan_engine         TEXT,
            scan_signature      TEXT,
            scanned_at          TIMESTAMPTZ,
            retention_class     TEXT NOT NULL DEFAULT 'KYC_EVIDENCE' CHECK (retention_class IN ('KYC_EVIDENCE')),
            encryption_status   TEXT NOT NULL CHECK (encryption_status IN ('NONE', 'SSE_S3', 'SSE_KMS')),
            classification      TEXT NOT NULL CHECK (classification IN ('CONFIDENTIAL', 'RESTRICTED')),
            source              TEXT NOT NULL DEFAULT 'USER_UPLOAD' CHECK (source IN ('USER_UPLOAD')),
            -- Infected bytes are never kept; everything else must point at a stored object.
            CHECK ((scan_status = 'INFECTED') = (object_key IS NULL)),
            CHECK ((scan_status = 'PENDING') = (scanned_at IS NULL))
        )""")
    op.execute("CREATE INDEX document_sha256 ON evidence.document (sha256)")
    op.execute("CREATE INDEX document_pending ON evidence.document (uploaded_at) WHERE scan_status = 'PENDING'")
    op.execute("CREATE INDEX document_uploader_time ON evidence.document (uploaded_by_account, uploaded_at)")

    op.execute("""
        CREATE TABLE evidence.document_link (
            id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            document_id       UUID NOT NULL REFERENCES evidence.document (id),
            subject_type      TEXT NOT NULL CHECK (subject_type IN ('PARTY', 'MANDATE')),
            subject_id        UUID NOT NULL,
            linked_by_account UUID NOT NULL REFERENCES identity_projection.account (id),
            linked_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
            UNIQUE (document_id, subject_type, subject_id)
        )""")
    op.execute("CREATE INDEX document_link_subject ON evidence.document_link (subject_type, subject_id)")

    op.execute("""
        CREATE TABLE customer.verification_decision_document (
            decision_id UUID NOT NULL REFERENCES customer.verification_decision (id),
            document_id UUID NOT NULL REFERENCES evidence.document (id),
            PRIMARY KEY (decision_id, document_id)
        )""")
    op.execute("""CREATE TRIGGER verification_decision_document_append_only
                  BEFORE UPDATE OR DELETE ON customer.verification_decision_document
                  FOR EACH ROW EXECUTE FUNCTION audit.reject_mutation()""")


def downgrade() -> None:
    op.execute("DROP TABLE customer.verification_decision_document")
    op.execute("DROP TABLE evidence.document_link")
    op.execute("DROP TABLE evidence.document")  # schema itself belongs to 0001
