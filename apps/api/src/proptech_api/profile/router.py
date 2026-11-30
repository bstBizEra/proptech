"""User Profile API (TF-001 §8 `/api/v1/profile`, consents).

Every mutation writes an audit event (FR-AUD-01)."""

from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import Connection, text

from proptech_api.identity.access import (
    CURRENT_DOCUMENTS,
    Caller,
    _missing_consents,
    _person_party_id,
    _require_consents,
    caller,
    transaction,
)
from proptech_api.profile import schemas as s
from proptech_api.reference.db import get_connection
from proptech_api.shared_kernel.addresses import _load_address, _set_address

router = APIRouter(prefix="/api/v1", tags=["profile"])


# --- consent ---------------------------------------------------------------

@router.get("/consents", response_model=list[s.ConsentStatus])
def consents(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> list[s.ConsentStatus]:
    missing = set(_missing_consents(conn, c.account.id))
    return [s.ConsentStatus(document=d, version=v, accepted=d not in missing) for d, v in CURRENT_DOCUMENTS.items()]


@router.post("/consents", status_code=204)
def accept_consent(body: s.ConsentIn, c: Caller = Depends(caller),
                   conn: Connection = Depends(get_connection)) -> Response:
    if CURRENT_DOCUMENTS[body.document] != body.version:
        raise HTTPException(status_code=409, detail={"code": "CONSENT_VERSION_OUTDATED",
                                                     "detail": "not the current document version"})
    with transaction(conn):
        inserted = conn.execute(text("""
            INSERT INTO customer.consent (account_id, document, document_version)
            VALUES (:a, :d, :v) ON CONFLICT DO NOTHING RETURNING id
        """), {"a": c.account.id, "d": body.document, "v": body.version}).scalar()
        if inserted:
            c.audit(conn, "CONSENT_ACCEPTED", "consent", inserted,
                    after={"document": body.document, "version": body.version})
    return Response(status_code=204)


# --- individual profile -----------------------------------------------------

PERSON_FIELDS = ("name_lo", "name_en", "date_of_birth", "nationality", "id_document_type",
                 "id_document_ref", "occupation", "phone", "email")


def _load_person(conn: Connection, account_id: uuid.UUID) -> s.Person | None:
    row = conn.execute(text(f"""
        SELECT p.party_id, pa.verification_level, {", ".join("p." + f for f in PERSON_FIELDS)}
        FROM customer.person p JOIN customer.party pa ON pa.id = p.party_id
        WHERE p.account_id = :a
    """), {"a": account_id}).first()
    return s.Person(**row._mapping) if row else None


@router.get("/profile", response_model=s.Person)
def get_profile(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> s.Person:
    person = _load_person(conn, c.account.id)
    if person is None:
        raise HTTPException(status_code=404, detail="no profile yet")
    return person


@router.put("/profile", response_model=s.Person)
def put_profile(body: s.PersonIn, c: Caller = Depends(caller),
                conn: Connection = Depends(get_connection)) -> s.Person:
    with transaction(conn):
        # One save per account at a time: two first-time saves (a phone and a laptop) would otherwise both
        # see no person and both insert. The second now waits, then updates what the first created.
        conn.execute(text("SELECT 1 FROM identity_projection.account WHERE id = :a FOR UPDATE"), {"a": c.account.id})
        _require_consents(conn, c)
        values = body.model_dump()
        existing = _load_person(conn, c.account.id)
        if existing is None:
            party_id = conn.execute(text("""
                INSERT INTO customer.party (party_type, created_by_account) VALUES ('PERSON', :a) RETURNING id
            """), {"a": c.account.id}).scalar()
            conn.execute(text(f"""
                INSERT INTO customer.person (party_id, account_id, {", ".join(PERSON_FIELDS)})
                VALUES (:pid, :a, {", ".join(":" + f for f in PERSON_FIELDS)})
            """), {"pid": party_id, "a": c.account.id, **values})
            c.audit(conn, "PERSON_PROFILE_CREATED", "party", party_id, after=json.loads(body.model_dump_json()))
        else:
            # WP-0068: an update writes only the fields the client sent; a field left out keeps its value,
            # an explicit null clears it. name_lo is required, so the SET list is never empty.
            sent = [f for f in PERSON_FIELDS if f in body.model_fields_set]
            party_id = existing.party_id
            conn.execute(text(f"""
                UPDATE customer.person SET {", ".join(f"{f} = :{f}" for f in sent)} WHERE party_id = :pid
            """), {"pid": party_id, **{f: values[f] for f in sent}})
            conn.execute(text("""UPDATE customer.party SET updated_at = now(), record_version = record_version + 1
                                 WHERE id = :pid"""), {"pid": party_id})
            c.audit(conn, "PERSON_PROFILE_UPDATED", "party", party_id,
                    before=json.loads(existing.model_dump_json(include=set(sent))),
                    after=json.loads(body.model_dump_json(include=set(sent))))
    return _load_person(conn, c.account.id)  # type: ignore[return-value]


@router.put("/profile/address", status_code=204)
def put_profile_address(body: s.AddressIn, c: Caller = Depends(caller),
                        conn: Connection = Depends(get_connection)) -> Response:
    with transaction(conn):
        party_id = _person_party_id(conn, c.account.id)
        if party_id is None:
            raise HTTPException(status_code=409, detail="create your profile first")
        _set_address(conn, c, party_id, "RESIDENTIAL", body)
    return Response(status_code=204)


@router.get("/profile/address", response_model=s.Address)
def get_profile_address(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> s.Address:
    party_id = _person_party_id(conn, c.account.id)
    address = _load_address(conn, party_id, "RESIDENTIAL") if party_id else None
    if address is None:
        raise HTTPException(status_code=404, detail="no address")
    return address
