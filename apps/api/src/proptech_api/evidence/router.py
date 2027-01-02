"""Evidence documents API (WP-0016; FR-DOC-01..03).

Upload is a raw request body (no multipart parser), at most MAX_BYTES, with the subject
and type in the query string. The API decides the media type from the bytes, removes
location metadata from images (evidence/metadata.py), scans the file, stores it under a key
that carries no personal data, and links it to the subject.

Who may see a document:
- a person's own documents and documents on their own mandate: that person;
- an organization's documents: its live representatives (CLAIMED or VERIFIED);
- evidence attached to a request to join an existing asset: the requesting party only;
- deed and asset documents: parties with a live relationship to the asset (for a deed: to an asset
  on the deed's parcel), counting companies only where my mandate is VERIFIED;
- platform admins: any document outside valuation (audited); valuation officers: price and review evidence and
  the documents of assets / deeds that were valued (the review case file, WP-0028).
Only CLEAN documents are served, except that an uploader may open their own PENDING
file. INFECTED bytes are never stored. Everything else is a 404 (no existence oracle).
"""

from __future__ import annotations

import hashlib
import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import Connection, text

from proptech_api.identity.access import Caller, _person_party_id, _require_admin, _require_valuer, caller, transaction
from proptech_api.evidence.citations import scoped_documents
from proptech_api.evidence.content import EXTENSIONS, MAX_BYTES, Rejected, safe_filename, sniff
from proptech_api.evidence.metadata import strip_location
from proptech_api.evidence.scanner import Scanner, ScannerUnavailable, get_scanner
from proptech_api.evidence.storage import URL_TTL_SECONDS, ObjectStore, get_store
from proptech_api.reference.db import get_connection
from proptech_api.shared_kernel import idempotency as idem

router = APIRouter(prefix="/api/v1", tags=["documents"])

SubjectType = Literal["PARTY", "MANDATE", "TITLE", "ASSET", "ASSET_RELATIONSHIP", "PRICE_OBSERVATION", "EVALUATION"]
CaseSubject = Literal["PARTY", "MANDATE", "TITLE", "ASSET_RELATIONSHIP", "PRICE_OBSERVATION", "EVALUATION"]
DocumentType = Literal["ENTERPRISE_REGISTRATION_CERTIFICATE", "TAX_REGISTRATION_CERTIFICATE",
                       "AUTHORIZATION_LETTER", "PERSONAL_ID", "LAND_TITLE_DEED", "SITE_PHOTO", "MARKET_EVIDENCE", "OTHER"]
ALLOWED_TYPES = {
    "PERSON": {"PERSONAL_ID", "OTHER"},
    "ORGANIZATION": {"ENTERPRISE_REGISTRATION_CERTIFICATE", "TAX_REGISTRATION_CERTIFICATE", "OTHER"},
    "MANDATE": {"AUTHORIZATION_LETTER", "PERSONAL_ID", "OTHER"},
    "TITLE": {"LAND_TITLE_DEED", "OTHER"},
    "ASSET": {"SITE_PHOTO", "OTHER"},
    "REQUEST": {"LAND_TITLE_DEED", "PERSONAL_ID", "AUTHORIZATION_LETTER", "OTHER"},
    "PRICE": {"MARKET_EVIDENCE", "OTHER"},
    "MY_PRICE": {"MARKET_EVIDENCE", "OTHER"},
    "REVIEW": {"MARKET_EVIDENCE", "SITE_PHOTO", "OTHER"},
}
UPLOADS_PER_HOUR = 30
VALUATION_SUBJECTS = {"PRICE_OBSERVATION", "EVALUATION"}


class StorageUnavailable(Exception):
    pass


class Document(BaseModel):
    id: uuid.UUID
    document_type: str
    media_type: str
    size_bytes: int
    sha256: str
    original_filename: str
    uploaded_at: datetime
    scan_status: str
    uploaded_by_me: bool


class AdminDocument(BaseModel):
    id: uuid.UUID
    document_type: str
    media_type: str
    size_bytes: int
    sha256: str
    original_filename: str
    uploaded_at: datetime
    scan_status: str
    subject_type: str
    subject_id: uuid.UUID
    uploaded_by_name_lo: str | None
    digest_seen_elsewhere: bool


class DocumentUrl(BaseModel):
    url: str
    expires_in: int


def _subject_kind(conn: Connection, c: Caller, subject_type: str, subject_id: uuid.UUID) -> str | None:
    """PERSON / ORGANIZATION / MANDATE / TITLE / ASSET / REQUEST / PRICE when the caller may read and upload for this subject."""
    if subject_type == "PRICE_OBSERVATION":
        # Market evidence behind a price (report, contract, redacted listing screenshot): analysts (WP-0021), and the
        # person who added the price, for their own files while it waits for a decision (WP-0160).
        row = conn.execute(text("""SELECT verification = 'UNVERIFIED' AND created_by_account = :me AS mine
                                   FROM valuation.price_observation WHERE id = :o"""), {"o": subject_id, "me": c.account.id}).first()
        if row and "valuation_officer" in c.principal.roles:
            return "PRICE"
        return "MY_PRICE" if row and row.mine else None
    if subject_type == "EVALUATION":
        # A reviewer's worksheet, comparables or site photos for a valuation in professional review (WP-0022).
        exists = conn.execute(text("SELECT 1 FROM valuation.evaluation WHERE id = :e"), {"e": subject_id}).first()
        return "REVIEW" if exists and "valuation_officer" in c.principal.roles else None
    me = _person_party_id(conn, c.account.id)
    if me is None:
        return None
    if subject_type == "ASSET_RELATIONSHIP":
        # The requester's own evidence for a request to join an existing asset (WP-0019): only the party
        # making the request (me, or a company where my mandate is VERIFIED) — never the asset's owner.
        from proptech_api.asset.router import my_parties
        mine = conn.execute(text("""SELECT 1 FROM asset.party_relationship WHERE id = :r AND origin = 'CLAIM_EXISTING'
                                    AND party_id = ANY(:p) AND status IN ('REQUESTED', 'CLAIMED', 'VERIFIED')"""),
                            {"r": subject_id, "p": my_parties(conn, c.account.id)}).first()
        return "REQUEST" if mine else None
    if subject_type in ("TITLE", "ASSET"):
        from proptech_api.asset.router import related_asset_ids  # late import: asset builds on evidence
        mine = related_asset_ids(conn, c.account.id)
        if subject_type == "ASSET":
            return "ASSET" if subject_id in mine else None
        on_my_asset = conn.execute(text("""SELECT 1 FROM registry.land_title t JOIN asset.asset_parcel ap
                                           ON ap.parcel_id = t.parcel_id WHERE t.id = :t AND ap.asset_id = ANY(:a)"""),
                                   {"t": subject_id, "a": mine}).first()
        return "TITLE" if on_my_asset else None
    if subject_type == "PARTY" and subject_id == me:
        return "PERSON"
    if subject_type == "PARTY":
        live = conn.execute(text("""SELECT 1 FROM customer.representative_mandate WHERE organization_party_id = :o
                                    AND person_party_id = :p AND status IN ('CLAIMED', 'VERIFIED')"""),
                            {"o": subject_id, "p": me}).first()
        return "ORGANIZATION" if live else None
    own = conn.execute(text("""SELECT 1 FROM customer.representative_mandate WHERE id = :m
                               AND person_party_id = :p AND status IN ('CLAIMED', 'VERIFIED')"""),
                       {"m": subject_id, "p": me}).first()
    return "MANDATE" if own else None


def _require_subject(conn: Connection, c: Caller, subject_type: str, subject_id: uuid.UUID) -> str:
    kind = _subject_kind(conn, c, subject_type, subject_id)
    if kind is None:
        raise HTTPException(status_code=404, detail="subject not found")
    return kind


@router.post("/documents", response_model=Document, status_code=201,
             responses={**idem.RESPONSES, 429: {"description": "Too many requests: uploads per account; try again later"},
                        503: {"description": "Document storage is unavailable or not configured, or SERVICE_BUSY"}},
             openapi_extra={"requestBody": {"required": True, "content": {
                 "application/octet-stream": {"schema": {"type": "string", "format": "binary"}}}}})
async def upload_document(
    request: Request,
    response: Response,
    subject_type: SubjectType,
    subject_id: uuid.UUID,
    document_type: DocumentType,
    filename: str = Query(default="document", max_length=255),
    idempotency_key: idem.IdempotencyKey = None,
    c: Caller = Depends(caller),
    conn: Connection = Depends(get_connection),
    store: ObjectStore = Depends(get_store),
    scanner: Scanner | None = Depends(get_scanner),
):
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_BYTES:
        raise HTTPException(status_code=413, detail=f"files are limited to {MAX_BYTES // (1024 * 1024)} MB")
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > MAX_BYTES:
            raise HTTPException(status_code=413, detail=f"files are limited to {MAX_BYTES // (1024 * 1024)} MB")
    return await run_in_threadpool(_store_document, bytes(body), subject_type, subject_id, document_type,
                                   filename, c, conn, store, scanner, idempotency_key, response)


MALWARE = {"code": "MALWARE_DETECTED", "detail": "the file failed the security scan and was not stored"}


def _store_document(data: bytes, subject_type: str, subject_id: uuid.UUID, document_type: str, filename: str,
                    c: Caller, conn: Connection, store: ObjectStore, scanner: Scanner | None,
                    idempotency_key: str | None = None, response: Response | None = None):
    if c.account.status != "ACTIVE":
        raise HTTPException(status_code=403, detail="verify your email or phone before uploading documents")
    request_digest = idem.digest(subject_type, subject_id, document_type, filename, data)
    with transaction(conn):
        if replay := idem.replayed(conn, c.account.id, idempotency_key, "upload_document", request_digest):
            if _readable(conn, c, replay) is None:
                raise HTTPException(status_code=404, detail="document not found")
            doc = conn.execute(text("""SELECT id, document_type, media_type, size_bytes, sha256, original_filename,
                                              uploaded_at, scan_status, true AS uploaded_by_me
                                       FROM evidence.document WHERE id = :d"""), {"d": replay}).one()
            if doc.scan_status == "INFECTED":
                return JSONResponse(status_code=422, content={"detail": MALWARE}, headers={idem.REPLAY_HEADER: "true"})
            idem.mark_replayed(response)
            return Document(**doc._mapping)
        kind = _require_subject(conn, c, subject_type, subject_id)
        if subject_type in ("ASSET", "TITLE") and conn.execute(text("""
                SELECT 1 FROM asset.asset x LEFT JOIN asset.asset_parcel ap ON ap.asset_id = x.id
                    AND ap.relationship = 'PRIMARY' AND ap.effective_to IS NULL
                LEFT JOIN registry.land_title t ON t.parcel_id = ap.parcel_id
                WHERE x.status = 'ARCHIVED' AND (x.id = :s OR t.id = :s)"""), {"s": subject_id}).first():
            from proptech_api.asset.router import ARCHIVED  # late import: asset builds on evidence
            raise HTTPException(status_code=409, detail=ARCHIVED)   # WP-0062: archived assets are read-only
    if document_type not in ALLOWED_TYPES[kind]:
        raise HTTPException(status_code=422, detail={"code": "TYPE_NOT_ALLOWED",
                                                     "detail": f"{document_type} cannot be attached here"})
    with transaction(conn):
        recent = conn.execute(text("""SELECT count(*) FROM evidence.document WHERE uploaded_by_account = :a
                                      AND uploaded_at > now() - interval '1 hour'"""), {"a": c.account.id}).scalar()
    if recent >= UPLOADS_PER_HOUR:
        raise HTTPException(status_code=429, detail="too many uploads; try again later")
    if not data:
        raise HTTPException(status_code=422, detail={"code": "EMPTY", "detail": "the file is empty"})
    try:
        media_type = sniff(data)
    except Rejected as r:
        raise HTTPException(status_code=415, detail={"code": r.code, "detail": r.detail}) from None
    data, metadata_removed = strip_location(data, media_type)   # before hashing: the digest is of what is kept

    digest = hashlib.sha256(data).hexdigest()
    verdict = None
    if scanner is not None:
        try:
            verdict = scanner.scan(data)
        except ScannerUnavailable:
            verdict = None  # stays PENDING; the rescan job finishes the work
    doc_id = uuid.uuid4()
    infected = verdict is not None and verdict.status == "INFECTED"
    key = None if infected else f"t01/{document_type.lower()}/{doc_id}"
    row = {"id": doc_id, "key": key, "type": document_type, "media": media_type, "size": len(data), "sha": digest,
           "name": safe_filename(filename), "acct": c.account.id,
           "status": verdict.status if verdict else "PENDING", "engine": verdict.engine if verdict else None,
           "sig": verdict.signature if verdict else None, "scanned": verdict is not None,
           "enc": store.encryption_status, "cls": "RESTRICTED" if document_type == "PERSONAL_ID" else "CONFIDENTIAL"}
    stored = False
    try:
        with transaction(conn):
            uploaded_at = conn.execute(text("""
                INSERT INTO evidence.document (id, object_key, document_type, media_type, size_bytes, sha256,
                    original_filename, uploaded_by_account, scan_status, scan_engine, scan_signature, scanned_at,
                    encryption_status, classification)
                VALUES (:id, :key, :type, :media, :size, :sha, :name, :acct, :status, :engine, :sig,
                        CASE WHEN :scanned THEN now() END, :enc, :cls)
                RETURNING uploaded_at
            """), row).scalar()
            conn.execute(text("""INSERT INTO evidence.document_link (document_id, subject_type, subject_id, linked_by_account)
                                 VALUES (:d, :t, :s, :a)"""),
                         {"d": doc_id, "t": subject_type, "s": subject_id, "a": c.account.id})
            reused = conn.execute(text("""SELECT 1 FROM evidence.document WHERE sha256 = :h
                                          AND uploaded_by_account <> :a LIMIT 1"""),
                                  {"h": digest, "a": c.account.id}).first()
            audit = {"document_id": str(doc_id), "document_type": document_type, "sha256": digest,
                     "size_bytes": len(data), "media_type": media_type, "subject_type": subject_type,
                     "subject_id": str(subject_id), "scan_status": row["status"], "metadata_removed": metadata_removed}
            if infected:
                c.audit(conn, "DOCUMENT_REJECTED_MALWARE", "document", doc_id,
                        after={**audit, "signature": verdict.signature})
            idem.record(conn, c.account.id, idempotency_key, "upload_document", request_digest, doc_id)
            if not infected:
                c.audit(conn, "DOCUMENT_UPLOADED", "document", doc_id, after=audit)
                if reused:
                    c.audit(conn, "DOCUMENT_DIGEST_REUSED", "document", doc_id, after={"sha256": digest})
                try:
                    store.put(key, data, digest, media_type)  # inside the transaction: a failed put leaves no row
                except Exception as e:
                    raise StorageUnavailable from e
                stored = True
    except StorageUnavailable:
        raise HTTPException(status_code=503, detail="document storage is unavailable; try again later") from None
    except HTTPException:
        raise
    except Exception:
        if stored and key:
            store.delete(key)  # compensate: the row did not commit, so the object must not survive
        raise
    if infected:
        return JSONResponse(status_code=422, content={"detail": MALWARE})
    return Document(id=doc_id, document_type=document_type, media_type=media_type, size_bytes=len(data),
                    sha256=digest, original_filename=row["name"], uploaded_at=uploaded_at, scan_status=row["status"],
                    uploaded_by_me=True)


@router.get("/documents", response_model=list[Document])
def list_documents(subject_type: SubjectType, subject_id: uuid.UUID, c: Caller = Depends(caller),
                   conn: Connection = Depends(get_connection)) -> list[Document]:
    kind = _require_subject(conn, c, subject_type, subject_id)
    rows = conn.execute(text("""
        SELECT d.id, d.document_type, d.media_type, d.size_bytes, d.sha256, d.original_filename, d.uploaded_at,
               d.scan_status, d.uploaded_by_account = :a AS uploaded_by_me
        FROM evidence.document_link l JOIN evidence.document d ON d.id = l.document_id
        WHERE l.subject_type = :t AND l.subject_id = :s AND (NOT :own OR d.uploaded_by_account = :a)
        ORDER BY d.uploaded_at DESC LIMIT 100
    """), {"t": subject_type, "s": subject_id, "a": c.account.id, "own": kind == "MY_PRICE"})
    return [Document(**r._mapping) for r in rows]


def _readable(conn: Connection, c: Caller, document_id: uuid.UUID):
    doc = conn.execute(text("""SELECT id, object_key, document_type, media_type, scan_status, uploaded_by_account
                               FROM evidence.document WHERE id = :d"""), {"d": document_id}).first()
    if doc is None:
        return None
    links = conn.execute(text("SELECT subject_type, subject_id FROM evidence.document_link WHERE document_id = :d"),
                         {"d": document_id}).all()
    # Each staff role reads its own domain (WP-0028): valuation evidence is a valuer's, the rest a platform admin's.
    if "platform_admin" in c.principal.roles and any(link.subject_type not in VALUATION_SUBJECTS for link in links):
        return doc
    if "valuation_officer" in c.principal.roles and _in_valuation_scope(conn, document_id):
        return doc
    kinds = {_subject_kind(conn, c, link.subject_type, link.subject_id) for link in links} - {None}
    return doc if kinds - {"MY_PRICE"} or (kinds and doc.uploaded_by_account == c.account.id) else None


@router.post("/documents/{document_id}/url", response_model=DocumentUrl)
def document_url(document_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection),
                 store: ObjectStore = Depends(get_store)) -> DocumentUrl:
    with transaction(conn):
        doc = _readable(conn, c, document_id)
        if doc is None or doc.object_key is None:
            raise HTTPException(status_code=404, detail="document not found")
        own_pending = doc.scan_status == "PENDING" and doc.uploaded_by_account == c.account.id
        if doc.scan_status != "CLEAN" and not own_pending:
            raise HTTPException(status_code=409, detail={"code": "NOT_SCANNED",
                                                         "detail": "this document has not passed the malware scan yet"})
        # The URL itself is a bearer secret: it is never logged or audited (TF-001 logging rules).
        c.audit(conn, "DOCUMENT_URL_ISSUED", "document", document_id, after={"ttl_seconds": URL_TTL_SECONDS})
    name = f"{doc.document_type.lower()}-{str(doc.id)[:8]}.{EXTENSIONS[doc.media_type]}"
    return DocumentUrl(url=store.presign_get(doc.object_key, doc.media_type, name), expires_in=URL_TTL_SECONDS)


def _in_valuation_scope(conn: Connection, document_id: uuid.UUID) -> bool:
    """Valuation evidence, or a document on an asset / deed that some valuation was made on (the review case file)."""
    return conn.execute(text("""
        SELECT 1 FROM evidence.document_link l WHERE l.document_id = :d AND (
            l.subject_type IN ('PRICE_OBSERVATION', 'EVALUATION')
            OR (l.subject_type = 'ASSET' AND EXISTS (SELECT 1 FROM valuation.evaluation e WHERE e.asset_id = l.subject_id))
            OR (l.subject_type = 'TITLE' AND EXISTS (SELECT 1 FROM valuation.evaluation e
                    WHERE CAST(e.snapshot->'deed'->>'title_id' AS uuid) = l.subject_id)))
        LIMIT 1"""), {"d": document_id}).first() is not None


@router.get("/admin/documents", response_model=list[AdminDocument])
def admin_documents(subject_type: CaseSubject, subject_id: uuid.UUID, c: Caller = Depends(caller),
                    conn: Connection = Depends(get_connection)) -> list[AdminDocument]:
    if subject_type in VALUATION_SUBJECTS:
        _require_valuer(c)                 # a valuation case file is a valuer's
    else:
        _require_admin(c)
    return [AdminDocument(**r._mapping) for r in scoped_documents(conn, subject_type, subject_id)]
