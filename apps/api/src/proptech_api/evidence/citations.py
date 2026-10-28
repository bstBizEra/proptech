"""Which documents an admin decision may look at and cite (FR-PRO-03 with FR-DOC).

Scope of a decision subject:
- MANDATE: documents on the mandate, on its organization, and on the mandate holder.
- PARTY:   documents on the party and, for an organization, on any of its mandates.
A citation must be in scope and CLEAN; it is stored append-only next to the decision.
"""

from __future__ import annotations

import uuid

from fastapi import HTTPException
from sqlalchemy import Connection, text

SCOPE_SQL = """
    WITH subject AS (SELECT CAST(:t AS text) AS t, CAST(:id AS uuid) AS id),
    scope AS (
        SELECT t AS subject_type, id AS subject_id FROM subject
        UNION SELECT 'PARTY', m.organization_party_id FROM customer.representative_mandate m, subject
              WHERE subject.t = 'MANDATE' AND m.id = subject.id
        UNION SELECT 'PARTY', m.person_party_id FROM customer.representative_mandate m, subject
              WHERE subject.t = 'MANDATE' AND m.id = subject.id
        UNION SELECT 'MANDATE', m.id FROM customer.representative_mandate m, subject
              WHERE subject.t = 'PARTY' AND m.organization_party_id = subject.id
    )
"""


def scoped_documents(conn: Connection, subject_type: str, subject_id: uuid.UUID) -> list:
    return list(conn.execute(text(SCOPE_SQL + """
        SELECT DISTINCT ON (d.id) d.id, d.document_type, d.media_type, d.size_bytes, d.sha256, d.original_filename,
               d.uploaded_at, d.scan_status, l.subject_type, l.subject_id, p.name_lo AS uploaded_by_name_lo,
               EXISTS (SELECT 1 FROM evidence.document o
                       WHERE o.sha256 = d.sha256 AND o.uploaded_by_account <> d.uploaded_by_account) AS digest_seen_elsewhere
        FROM scope s
        JOIN evidence.document_link l ON l.subject_type = s.subject_type AND l.subject_id = s.subject_id
        JOIN evidence.document d ON d.id = l.document_id
        LEFT JOIN customer.person p ON p.account_id = d.uploaded_by_account
        ORDER BY d.id, l.linked_at
    """), {"t": subject_type, "id": subject_id}))


def cite(conn: Connection, decision_id: uuid.UUID, subject_type: str, subject_id: uuid.UUID,
         document_ids: list[uuid.UUID]) -> None:
    if not document_ids:
        return
    usable = {r.id for r in scoped_documents(conn, subject_type, subject_id) if r.scan_status == "CLEAN"}
    unusable = [str(d) for d in document_ids if d not in usable]
    if unusable:
        raise HTTPException(status_code=422, detail={
            "code": "DOCUMENT_NOT_CITABLE", "documents": unusable,
            "detail": "cited documents must belong to this case and have passed the malware scan"})
    for doc in document_ids:
        conn.execute(text("""INSERT INTO customer.verification_decision_document (decision_id, document_id)
                             VALUES (:d, :doc)"""), {"d": decision_id, "doc": doc})


def evidence_reference(evidence_ref: str | None, document_ids: list[uuid.UUID]) -> str:
    """The decision's evidence reference: the admin's text, or a canonical list of cited documents."""
    if evidence_ref:
        return evidence_ref
    return "DOC:" + ",".join(str(d) for d in document_ids)
