"""Profiles API (TF-001 §8 `/api/v1/profile`, organizations, admin decisions).

Authorization is resource-based (TF-001 §9, NFR-SEC-02):
- an organization is visible only to people holding a live mandate (CLAIMED/VERIFIED);
  everyone else gets 404, so organization ids cannot be probed (AB-04 pattern);
- verification levels and mandate status change only through admin decisions that carry
  evidence, are recorded append-only, and are never decided by the person they concern
  (FR-PRO-03, separation of duties);
- every mutation writes an audit event (FR-AUD-01).
"""

from __future__ import annotations

import json
import uuid
from contextlib import contextmanager
from typing import Iterator, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from fastapi.responses import JSONResponse
from sqlalchemy import Connection, text
from sqlalchemy.exc import IntegrityError

from proptech_api.customer import schemas as s
from proptech_api.evidence.citations import cite, evidence_reference
from proptech_api.notifications.outbox import notify
from proptech_api.identity.accounts import Account, sync_account, write_audit
from proptech_api.identity.router import require_principal
from proptech_api.identity.staff import effective_principal
from proptech_api.identity.tokens import Principal
from proptech_api.reference.db import get_connection

router = APIRouter(prefix="/api/v1", tags=["profiles"])

# Versions of the documents a user must accept (FR-REG-01). The texts themselves are a
# legal deliverable (EF-13); bumping a version here re-prompts every user.
CURRENT_DOCUMENTS = {"TERMS": "DRAFT-2026-10-28", "PRIVACY": "DRAFT-2026-10-28"}
LIVE_MANDATE = ("CLAIMED", "VERIFIED")


@contextmanager
def transaction(conn: Connection) -> Iterator[None]:
    with conn.begin_nested() if conn.in_transaction() else conn.begin():
        yield


class Caller:
    def __init__(self, principal: Principal, account: Account, correlation_id: str | None) -> None:
        self.principal = principal
        self.account = account
        self.correlation_id = correlation_id

    def audit(self, conn: Connection, action: str, resource_type: str, resource_id: object,
              before: dict | None = None, after: dict | None = None, reason: str | None = None) -> None:
        write_audit(conn, principal=self.principal, account_id=self.account.id, action=action,
                    resource_type=resource_type, resource_id=str(resource_id), before=before,
                    after=after, reason=reason, correlation_id=self.correlation_id)


def caller(
    principal: Principal = Depends(require_principal),
    conn: Connection = Depends(get_connection),
    x_correlation_id: str | None = Header(default=None),
) -> Caller:
    # Staff roles are read in the same committed transaction: a read outside it would leave the connection
    # inside an open transaction, and every endpoint's own transaction() would become an uncommitted savepoint.
    with transaction(conn):
        account = sync_account(conn, principal, x_correlation_id)
        principal = effective_principal(conn, principal, account.id)
    if account.status in ("SUSPENDED", "LOCKED", "CLOSED"):
        raise HTTPException(status_code=403, detail=f"account {account.status.lower()}")
    return Caller(principal, account, x_correlation_id)


def _missing_consents(conn: Connection, account_id: uuid.UUID) -> list[str]:
    accepted = {(r.document, r.document_version) for r in conn.execute(text(
        "SELECT document, document_version FROM customer.consent WHERE account_id = :a"), {"a": account_id})}
    return [doc for doc, ver in CURRENT_DOCUMENTS.items() if (doc, ver) not in accepted]


def _require_consents(conn: Connection, c: Caller) -> None:
    missing = _missing_consents(conn, c.account.id)
    if missing:
        raise HTTPException(status_code=428, detail={"code": "CONSENT_REQUIRED", "documents": missing})


def _person_party_id(conn: Connection, account_id: uuid.UUID) -> uuid.UUID | None:
    return conn.execute(text("SELECT party_id FROM customer.person WHERE account_id = :a"),
                        {"a": account_id}).scalar()


# --- consent ---------------------------------------------------------------

@router.get("/consents", response_model=list[s.ConsentStatus])
def consents(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> list[s.ConsentStatus]:
    missing = set(_missing_consents(conn, c.account.id))
    return [s.ConsentStatus(document=d, version=v, accepted=d not in missing) for d, v in CURRENT_DOCUMENTS.items()]


@router.post("/consents", status_code=204)
def accept_consent(body: s.ConsentIn, c: Caller = Depends(caller),
                   conn: Connection = Depends(get_connection)) -> Response:
    if CURRENT_DOCUMENTS[body.document] != body.version:
        raise HTTPException(status_code=409, detail="not the current document version")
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
            party_id = existing.party_id
            conn.execute(text(f"""
                UPDATE customer.person SET {", ".join(f"{f} = :{f}" for f in PERSON_FIELDS)} WHERE party_id = :pid
            """), {"pid": party_id, **values})
            conn.execute(text("""UPDATE customer.party SET updated_at = now(), record_version = record_version + 1
                                 WHERE id = :pid"""), {"pid": party_id})
            before = json.loads(existing.model_dump_json(include=set(PERSON_FIELDS)))
            c.audit(conn, "PERSON_PROFILE_UPDATED", "party", party_id,
                    before=before, after=json.loads(body.model_dump_json()))
    return _load_person(conn, c.account.id)  # type: ignore[return-value]


# --- addresses (shared) ------------------------------------------------------

def _set_address(conn: Connection, c: Caller, party_id: uuid.UUID, purpose: str, body: s.AddressIn) -> None:
    if (body.village_id is None) != (body.village_missing_reason is not None):
        raise HTTPException(status_code=422, detail="give a village, or village_missing_reason when none exists")
    if (body.point is None) != (body.point_source is None):
        raise HTTPException(status_code=422, detail="point and point_source go together")
    if body.village_missing_reason and conn.execute(text("""
            SELECT 1 FROM reference.admin_village WHERE district_id = :d AND valid_to IS NULL LIMIT 1
        """), {"d": body.district_id}).first():
        raise HTTPException(status_code=422, detail="this district has village data: choose a village")
    previous = conn.execute(text("""
        UPDATE customer.address SET valid_to = now()
        WHERE party_id = :p AND purpose = :purpose AND valid_to IS NULL RETURNING id
    """), {"p": party_id, "purpose": purpose}).scalar()
    try:
        with conn.begin_nested():
            new_id = conn.execute(text("""
                INSERT INTO customer.address (party_id, purpose, province_id, district_id, village_id,
                    village_missing_reason, address_line, location, location_source)
                VALUES (:p, :purpose, :prov, :dist, :vil, :vmr, :line,
                        CASE WHEN CAST(:lon AS float8) IS NULL THEN NULL
                             ELSE ST_SetSRID(ST_MakePoint(:lon, :lat), 4326) END, :src)
                RETURNING id
            """), {"p": party_id, "purpose": purpose, "prov": body.province_id, "dist": body.district_id,
                   "vil": body.village_id, "vmr": body.village_missing_reason, "line": body.address_line,
                   "lon": body.point.lon if body.point else None, "lat": body.point.lat if body.point else None,
                   "src": body.point_source or "DROPDOWN"}).scalar()
    except IntegrityError as exc:
        # Composite FKs reject a district outside its province or a village outside its district.
        raise HTTPException(status_code=422, detail="province, district and village do not match") from exc
    c.audit(conn, "ADDRESS_SET", "party", party_id, before={"address_id": str(previous)} if previous else None,
            after={"address_id": str(new_id), "purpose": purpose, **json.loads(body.model_dump_json())})


def _load_address(conn: Connection, party_id: uuid.UUID, purpose: str) -> s.Address | None:
    row = conn.execute(text("""
        SELECT a.purpose, a.address_line, a.village_missing_reason, a.location_source,
               ST_Y(a.location) AS lat, ST_X(a.location) AS lon,
               p.id AS p_id, p.name_lo AS p_lo, p.name_en AS p_en,
               d.id AS d_id, d.name_lo AS d_lo, d.name_en AS d_en,
               v.id AS v_id, v.name_lo AS v_lo, v.name_en AS v_en
        FROM customer.address a
        JOIN reference.admin_province p ON p.id = a.province_id
        JOIN reference.admin_district d ON d.id = a.district_id
        LEFT JOIN reference.admin_village v ON v.id = a.village_id
        WHERE a.party_id = :p AND a.purpose = :purpose AND a.valid_to IS NULL
    """), {"p": party_id, "purpose": purpose}).first()
    if row is None:
        return None
    unit = lambda i, lo, en: {"id": str(i), "name_lo": lo, "name_en": en}  # noqa: E731
    return s.Address(
        purpose=row.purpose, address_line=row.address_line, village_missing_reason=row.village_missing_reason,
        location_source=row.location_source, province=unit(row.p_id, row.p_lo, row.p_en),
        district=unit(row.d_id, row.d_lo, row.d_en),
        village=unit(row.v_id, row.v_lo, row.v_en) if row.v_id else None,
        point={"lat": row.lat, "lon": row.lon} if row.lat is not None else None,
    )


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


# --- organizations -----------------------------------------------------------

def _my_mandate(conn: Connection, org_id: uuid.UUID, person_party_id: uuid.UUID | None) -> s.Mandate | None:
    if person_party_id is None:
        return None
    row = conn.execute(text("""
        SELECT id, role, status FROM customer.representative_mandate
        WHERE organization_party_id = :o AND person_party_id = :p AND status IN ('CLAIMED', 'VERIFIED')
    """), {"o": org_id, "p": person_party_id}).first()
    return s.Mandate(id=row.id, role=row.role, status=row.status) if row else None


def _require_member(conn: Connection, c: Caller, org_id: uuid.UUID) -> tuple[uuid.UUID, s.Mandate]:
    person = _person_party_id(conn, c.account.id)
    mandate = _my_mandate(conn, org_id, person)
    if mandate is None:
        raise HTTPException(status_code=404, detail="organization not found")  # never confirm existence
    return person, mandate  # type: ignore[return-value]


def _load_org(conn: Connection, org_id: uuid.UUID, mandate: s.Mandate) -> s.Organization:
    row = conn.execute(text("""
        SELECT o.party_id AS id, o.legal_name_lo, o.legal_name_en, o.enterprise_form, o.registration_number,
               o.registration_date, o.tax_id, pa.verification_level, pa.status
        FROM customer.organization o JOIN customer.party pa ON pa.id = o.party_id
        WHERE o.party_id = :o
    """), {"o": org_id}).one()
    return s.Organization(**row._mapping, my_mandate=mandate,
                          registered_address=_load_address(conn, org_id, "REGISTERED"))


def _duplicate(conn: Connection, registration_number: str, except_org: uuid.UUID | None = None) -> bool:
    return conn.execute(text("""
        SELECT 1 FROM customer.organization
        WHERE registration_number_normalized = upper(regexp_replace(:n, '[^0-9A-Za-z]', '', 'g'))
          AND (CAST(:x AS uuid) IS NULL OR party_id <> CAST(:x AS uuid))
    """), {"n": registration_number, "x": except_org}).first() is not None


DUPLICATE = {"code": "DUPLICATE_REGISTRATION",
             "detail": "This registration number is already registered. Ask an existing representative "
                       "of the organization to add you, or contact support."}


def _is_registration_conflict(exc: IntegrityError) -> bool:
    return "registration_number_normalized" in str(exc.orig)


def _insert_organization(conn: Connection, c: Caller, body: s.OrganizationIn,
                         person: uuid.UUID) -> tuple[uuid.UUID, uuid.UUID]:
    org_id = conn.execute(text("""
        INSERT INTO customer.party (party_type, created_by_account) VALUES ('ORGANIZATION', :a) RETURNING id
    """), {"a": c.account.id}).scalar()
    conn.execute(text("""
        INSERT INTO customer.organization (party_id, legal_name_lo, legal_name_en, enterprise_form,
            registration_number, registration_date, tax_id)
        VALUES (:o, :lo, :en, :form, :reg, :rdate, :tin)
    """), {"o": org_id, "lo": body.legal_name_lo, "en": body.legal_name_en, "form": body.enterprise_form,
           "reg": body.registration_number, "rdate": body.registration_date, "tin": body.tax_id})
    mandate_id = conn.execute(text("""
        INSERT INTO customer.representative_mandate (organization_party_id, person_party_id, role)
        VALUES (:o, :p, :role) RETURNING id
    """), {"o": org_id, "p": person, "role": body.my_role}).scalar()
    c.audit(conn, "ORGANIZATION_CREATED", "organization", org_id,
            after=json.loads(body.model_dump_json(exclude={"my_role"})))
    c.audit(conn, "MANDATE_CLAIMED", "mandate", mandate_id,
            after={"organization_id": str(org_id), "role": body.my_role, "status": "CLAIMED"})
    return org_id, mandate_id


@router.post("/organizations", response_model=s.Organization, status_code=201)
def create_organization(body: s.OrganizationIn, c: Caller = Depends(caller),
                        conn: Connection = Depends(get_connection)):
    with transaction(conn):
        _require_consents(conn, c)
        if c.account.status != "ACTIVE":
            raise HTTPException(status_code=403, detail="verify your email or phone before registering an organization")
        person = _person_party_id(conn, c.account.id)
        if person is None:
            raise HTTPException(status_code=409, detail="create your personal profile first")
        duplicate = _duplicate(conn, body.registration_number)
        if not duplicate:
            try:
                with conn.begin_nested():
                    org_id, mandate_id = _insert_organization(conn, c, body, person)
            except IntegrityError as exc:
                if not _is_registration_conflict(exc):
                    raise
                duplicate = True  # lost a race with a concurrent registration of the same number
        if duplicate:
            # Audited as a fraud/duplicate signal (AB-01/AB-02 pattern); reveals nothing about the holder.
            c.audit(conn, "ORGANIZATION_DUPLICATE_REJECTED", "organization", None,
                    after={"registration_number": body.registration_number})
    if duplicate:
        return JSONResponse(status_code=409, content=DUPLICATE)
    return _load_org(conn, org_id, s.Mandate(id=mandate_id, role=body.my_role, status="CLAIMED"))


@router.get("/organizations", response_model=list[s.OrganizationSummary])
def list_organizations(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    person = _person_party_id(conn, c.account.id)
    if person is None:
        return []
    rows = conn.execute(text("""
        SELECT o.party_id AS id, o.legal_name_lo, o.legal_name_en, o.enterprise_form, pa.verification_level,
               m.id AS m_id, m.role, m.status
        FROM customer.representative_mandate m
        JOIN customer.organization o ON o.party_id = m.organization_party_id
        JOIN customer.party pa ON pa.id = o.party_id
        WHERE m.person_party_id = :p AND m.status IN ('CLAIMED', 'VERIFIED') AND pa.status = 'ACTIVE'
        ORDER BY o.legal_name_lo
    """), {"p": person})
    return [s.OrganizationSummary(id=r.id, legal_name_lo=r.legal_name_lo, legal_name_en=r.legal_name_en,
                                  enterprise_form=r.enterprise_form, verification_level=r.verification_level,
                                  my_mandate=s.Mandate(id=r.m_id, role=r.role, status=r.status)) for r in rows]


@router.get("/organizations/{org_id}", response_model=s.Organization)
def get_organization(org_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _, mandate = _require_member(conn, c, org_id)
    return _load_org(conn, org_id, mandate)


@router.patch("/organizations/{org_id}", response_model=s.Organization)
def patch_organization(org_id: uuid.UUID, body: s.OrganizationPatch, c: Caller = Depends(caller),
                       conn: Connection = Depends(get_connection)):
    changes = body.model_dump(exclude_unset=True)
    with transaction(conn):
        _, mandate = _require_member(conn, c, org_id)
        before = _load_org(conn, org_id, mandate)
        locked = {"registration_number", "enterprise_form"} & changes.keys()
        if locked and before.verification_level != "BASIC":
            raise HTTPException(status_code=409, detail=f"{', '.join(sorted(locked))} locked after verification")
        if "registration_number" in changes and _duplicate(conn, changes["registration_number"], org_id):
            c.audit(conn, "ORGANIZATION_DUPLICATE_REJECTED", "organization", org_id,
                    after={"registration_number": changes["registration_number"]})
            duplicate = True
        else:
            duplicate = False
            if changes:
                try:
                    with conn.begin_nested():
                        conn.execute(text(f"""
                            UPDATE customer.organization SET {", ".join(f"{k} = :{k}" for k in changes)}
                            WHERE party_id = :o
                        """), {"o": org_id, **changes})
                except IntegrityError as exc:
                    if not _is_registration_conflict(exc):
                        raise
                    raise HTTPException(status_code=409, detail=DUPLICATE) from exc
                conn.execute(text("""UPDATE customer.party SET updated_at = now(), record_version = record_version + 1
                                     WHERE id = :o"""), {"o": org_id})
                c.audit(conn, "ORGANIZATION_UPDATED", "organization", org_id,
                        before={k: json.loads(before.model_dump_json())[k] for k in changes},
                        after=json.loads(body.model_dump_json(exclude_unset=True)))
    if duplicate:
        return JSONResponse(status_code=409, content=DUPLICATE)
    return _load_org(conn, org_id, mandate)


@router.put("/organizations/{org_id}/registered-address", status_code=204)
def put_registered_address(org_id: uuid.UUID, body: s.AddressIn, c: Caller = Depends(caller),
                           conn: Connection = Depends(get_connection)) -> Response:
    with transaction(conn):
        _require_member(conn, c, org_id)
        _set_address(conn, c, org_id, "REGISTERED", body)
    return Response(status_code=204)


@router.get("/organizations/{org_id}/representatives", response_model=list[s.Representative])
def list_representatives(org_id: uuid.UUID, c: Caller = Depends(caller),
                         conn: Connection = Depends(get_connection)):
    me, _ = _require_member(conn, c, org_id)
    rows = conn.execute(text("""
        SELECT m.id, m.role, m.status, m.person_party_id, p.name_lo, p.name_en
        FROM customer.representative_mandate m JOIN customer.person p ON p.party_id = m.person_party_id
        WHERE m.organization_party_id = :o AND m.status IN ('CLAIMED', 'VERIFIED')
        ORDER BY m.granted_at
    """), {"o": org_id})
    # Contact details and ID documents of other representatives are never exposed (data minimization).
    return [s.Representative(mandate_id=r.id, name_lo=r.name_lo, name_en=r.name_en, role=r.role,
                             status=r.status, is_me=r.person_party_id == me) for r in rows]


# --- admin decisions (platform_admin; evidence-linked; separation of duties) ---

def _require_admin(c: Caller) -> None:
    if "platform_admin" not in c.principal.roles:
        raise HTTPException(status_code=403, detail="platform_admin role required")


def _require_valuer(c: Caller) -> None:
    """Market prices and valuation review are a valuer's work, separate from platform administration (WP-0028)."""
    if "valuation_officer" not in c.principal.roles:
        raise HTTPException(status_code=403, detail="valuation_officer role required")


@router.get("/admin/mandates", response_model=list[s.PendingMandate])
def admin_list_mandates(status: Literal["CLAIMED", "VERIFIED", "REJECTED", "REVOKED"] = "CLAIMED",
                        c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _require_admin(c)
    rows = conn.execute(text("""
        SELECT m.id, m.organization_party_id AS organization_id, o.legal_name_lo AS organization_name_lo,
               o.registration_number, pa.verification_level AS organization_verification_level,
               p.name_lo AS person_name_lo, m.role, m.status, m.granted_at,
               ip.name_lo AS invited_by_name_lo
        FROM customer.representative_mandate m
        JOIN customer.organization o ON o.party_id = m.organization_party_id
        JOIN customer.party pa ON pa.id = o.party_id
        JOIN customer.person p ON p.party_id = m.person_party_id
        LEFT JOIN customer.representative_mandate im ON im.id = m.invited_by_mandate_id
        LEFT JOIN customer.person ip ON ip.party_id = im.person_party_id
        WHERE m.status = :s ORDER BY m.granted_at LIMIT 200
    """), {"s": status})
    return [s.PendingMandate(**r._mapping) for r in rows]


@router.get("/admin/organizations", response_model=list[s.OrganizationReviewItem])
def admin_list_organizations(level: s.VerificationLevel = "BASIC", c: Caller = Depends(caller),
                             conn: Connection = Depends(get_connection)):
    _require_admin(c)
    rows = conn.execute(text("""
        SELECT o.party_id AS id, o.legal_name_lo, o.legal_name_en, o.enterprise_form, o.registration_number,
               o.tax_id, pa.verification_level, pa.created_at,
               count(m.id) FILTER (WHERE m.status IN ('CLAIMED', 'VERIFIED')) AS live_mandates,
               count(m.id) FILTER (WHERE m.status = 'VERIFIED') AS verified_mandates
        FROM customer.organization o
        JOIN customer.party pa ON pa.id = o.party_id
        LEFT JOIN customer.representative_mandate m ON m.organization_party_id = o.party_id
        WHERE pa.verification_level = :l AND pa.status = 'ACTIVE'
        GROUP BY o.party_id, pa.id ORDER BY pa.created_at LIMIT 200
    """), {"l": level})
    return [s.OrganizationReviewItem(**r._mapping) for r in rows]


@router.get("/admin/decisions", response_model=list[s.Decision])
def admin_list_decisions(subject_id: uuid.UUID, c: Caller = Depends(caller),
                         conn: Connection = Depends(get_connection)):
    _require_admin(c)
    rows = conn.execute(text("""
        SELECT d.id, d.subject_type, d.subject_id, d.from_value, d.to_value, d.evidence_ref, d.reason, d.decided_at,
               COALESCE(array_agg(c.document_id ORDER BY c.document_id) FILTER (WHERE c.document_id IS NOT NULL),
                        '{}') AS document_ids
        FROM customer.verification_decision d
        LEFT JOIN customer.verification_decision_document c ON c.decision_id = d.id
        WHERE d.subject_id = :s GROUP BY d.id ORDER BY d.decided_at
    """), {"s": subject_id})
    return [s.Decision(**r._mapping) for r in rows]


TRANSITIONS = {("CLAIMED", "VERIFY"): "VERIFIED", ("CLAIMED", "REJECT"): "REJECTED",
               ("CLAIMED", "REVOKE"): "REVOKED", ("VERIFIED", "REVOKE"): "REVOKED"}


@router.post("/admin/mandates/{mandate_id}/decision", response_model=s.Mandate)
def admin_decide_mandate(mandate_id: uuid.UUID, body: s.MandateDecisionIn, c: Caller = Depends(caller),
                         conn: Connection = Depends(get_connection)):
    _require_admin(c)
    with transaction(conn):
        row = conn.execute(text("""
            SELECT m.id, m.status, m.role, m.organization_party_id, p.account_id AS person_account
            FROM customer.representative_mandate m JOIN customer.person p ON p.party_id = m.person_party_id
            WHERE m.id = :m FOR UPDATE OF m
        """), {"m": mandate_id}).first()
        if row is None:
            raise HTTPException(status_code=404, detail="mandate not found")
        if row.person_account == c.account.id:
            raise HTTPException(status_code=403, detail="you cannot decide your own mandate")
        new_status = TRANSITIONS.get((row.status, body.decision))
        if new_status is None:
            raise HTTPException(status_code=409, detail=f"cannot {body.decision.lower()} a {row.status.lower()} mandate")
        ev = evidence_reference(body.evidence_ref, body.evidence_document_ids)
        conn.execute(text("""
            UPDATE customer.representative_mandate
            SET status = :st, evidence_ref = COALESCE(:ev, evidence_ref), decided_by_account = :a,
                decided_at = now(), decision_reason = :r, record_version = record_version + 1
            WHERE id = :m
        """), {"st": new_status, "ev": ev, "a": c.account.id, "r": body.reason, "m": mandate_id})
        decision_id = conn.execute(text("""
            INSERT INTO customer.verification_decision
                (subject_type, subject_id, from_value, to_value, decided_by_account, evidence_ref, reason)
            VALUES ('MANDATE', :m, :f, :t, :a, :ev, :r) RETURNING id
        """), {"m": mandate_id, "f": row.status, "t": new_status, "a": c.account.id,
               "ev": ev, "r": body.reason}).scalar()
        cite(conn, decision_id, "MANDATE", mandate_id, body.evidence_document_ids)
        c.audit(conn, "MANDATE_DECIDED", "mandate", mandate_id, before={"status": row.status},
                after={"status": new_status, "evidence_ref": ev,
                       "evidence_document_ids": [str(d) for d in body.evidence_document_ids]}, reason=body.reason)
        notify(conn, row.person_account, "MANDATE_DECIDED", new_status, mandate_id, "ORGANIZATION", row.organization_party_id)
    return s.Mandate(id=mandate_id, role=row.role, status=new_status)


@router.post("/admin/parties/{party_id}/verification-level", status_code=204)
def admin_set_verification_level(party_id: uuid.UUID, body: s.VerificationLevelIn, c: Caller = Depends(caller),
                                 conn: Connection = Depends(get_connection)) -> Response:
    _require_admin(c)
    with transaction(conn):
        row = conn.execute(text("SELECT verification_level FROM customer.party WHERE id = :p FOR UPDATE"),
                           {"p": party_id}).first()
        if row is None:
            raise HTTPException(status_code=404, detail="party not found")
        me = _person_party_id(conn, c.account.id)
        conflicted = me == party_id or (me is not None and _my_mandate(conn, party_id, me) is not None)
        if conflicted:
            raise HTTPException(status_code=403, detail="you cannot decide on a party you represent")
        if row.verification_level == body.level:
            return Response(status_code=204)
        conn.execute(text("""UPDATE customer.party SET verification_level = :l, updated_at = now(),
                             record_version = record_version + 1 WHERE id = :p"""), {"l": body.level, "p": party_id})
        ev = evidence_reference(body.evidence_ref, body.evidence_document_ids)
        decision_id = conn.execute(text("""
            INSERT INTO customer.verification_decision
                (subject_type, subject_id, from_value, to_value, decided_by_account, evidence_ref, reason)
            VALUES ('PARTY', :p, :f, :t, :a, :ev, :r) RETURNING id
        """), {"p": party_id, "f": row.verification_level, "t": body.level, "a": c.account.id,
               "ev": ev, "r": body.reason}).scalar()
        cite(conn, decision_id, "PARTY", party_id, body.evidence_document_ids)
        c.audit(conn, "PARTY_VERIFICATION_CHANGED", "party", party_id,
                before={"verification_level": row.verification_level},
                after={"verification_level": body.level, "evidence_ref": ev,
                       "evidence_document_ids": [str(d) for d in body.evidence_document_ids]}, reason=body.reason)
    return Response(status_code=204)
