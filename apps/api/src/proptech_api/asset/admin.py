"""Admin review of asset claims and deed fields (FR-AST-03, FR-TTL-07; platform_admin only).

- A claim (asset ↔ party relationship) leaves CLAIMED only by an evidence-linked decision.
  Ownership roles (OWNER, CO_OWNER, BENEFICIAL_OWNER) must cite at least one stored document:
  a typed reference alone cannot make someone an owner.
- Deed fields are verified per domain (Section 01–08 groups), never as one Boolean.
- Requests to join an existing asset (status REQUESTED) are decided the same way.
- Separation of duties: an admin cannot decide on an asset that they, or a company they
  represent, are related to.
"""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import Connection, text

from proptech_api.asset import schemas as a
from proptech_api.asset.domain import display_ltd
from proptech_api.asset.router import load_title, require_active
from proptech_api.shared_kernel import schemas as s
from proptech_api.identity.access import Caller, _person_party_id, _require_admin, caller, transaction
from proptech_api.evidence.citations import cite, evidence_reference
from proptech_api.notifications.outbox import notify
from proptech_api.reference.db import get_connection

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])

TRANSITIONS = {("REQUESTED", "VERIFY"): "VERIFIED", ("REQUESTED", "REJECT"): "REJECTED",
               ("CLAIMED", "VERIFY"): "VERIFIED", ("CLAIMED", "REJECT"): "REJECTED",
               ("CLAIMED", "END"): "ENDED", ("VERIFIED", "END"): "ENDED"}


class ClaimDecisionIn(s.Evidenced):
    decision: Literal["VERIFY", "REJECT", "END"]


def _admin_parties(conn: Connection, c: Caller) -> set[uuid.UUID]:
    """The admin's own person party and every company they represent (CLAIMED or VERIFIED mandate)."""
    me = _person_party_id(conn, c.account.id)
    if me is None:
        return set()
    orgs = conn.execute(text("""SELECT organization_party_id FROM customer.representative_mandate
                                WHERE person_party_id = :me AND status IN ('CLAIMED', 'VERIFIED')"""), {"me": me}).scalars()
    return {me, *orgs}


def _conflicted_assets(conn: Connection, c: Caller) -> set[uuid.UUID]:
    """Assets related to the admin or to any company the admin represents (CLAIMED or VERIFIED mandate)."""
    me = _person_party_id(conn, c.account.id)
    if me is None:
        return set()
    return set(conn.execute(text("""
        SELECT DISTINCT r.asset_id FROM asset.party_relationship r
        WHERE r.status IN ('CLAIMED', 'VERIFIED') AND (r.party_id = :me OR r.party_id IN (
            SELECT organization_party_id FROM customer.representative_mandate
            WHERE person_party_id = :me AND status IN ('CLAIMED', 'VERIFIED')))
    """), {"me": me}).scalars().all())


@router.get("/asset-claims", response_model=list[a.AssetClaim])
def list_claims(status: Literal["REQUESTED", "CLAIMED", "VERIFIED", "REJECTED", "ENDED"] = "CLAIMED", c: Caller = Depends(caller),
                conn: Connection = Depends(get_connection)):
    _require_admin(c)
    rows = conn.execute(text("""
        SELECT r.id, r.asset_id, x.asset_code, x.asset_type, r.party_id, r.origin,
               COALESCE(pe.name_lo, o.legal_name_lo) AS party_name_lo, r.role, r.status, r.created_at,
               t.id AS title_id, t.ltd_number, t.consistency_warnings,
               (SELECT name_lo FROM registry.title_party tp WHERE tp.title_id = t.id AND tp.role = 'TITLEHOLDER')
                   AS titleholder_name_lo,
               (SELECT f.match_class FROM registry.title_duplicate_flag f
                WHERE f.title_id = t.id OR f.matched_title_id = t.id
                ORDER BY array_position(ARRAY['EXACT_MATCH', 'PROBABLE_DUPLICATE', 'POSSIBLE_DUPLICATE'], f.match_class)
                LIMIT 1) AS worst_duplicate
        FROM asset.party_relationship r
        JOIN asset.asset x ON x.id = r.asset_id
        LEFT JOIN customer.person pe ON pe.party_id = r.party_id
        LEFT JOIN customer.organization o ON o.party_id = r.party_id
        LEFT JOIN asset.asset_parcel ap ON ap.asset_id = x.id AND ap.relationship = 'PRIMARY' AND ap.effective_to IS NULL
        LEFT JOIN registry.land_title t ON t.parcel_id = ap.parcel_id AND t.record_status = 'CURRENT'
        WHERE r.status = :s ORDER BY r.created_at LIMIT 200
    """), {"s": status})
    return [a.AssetClaim(**{**r._mapping, "ltd_display": display_ltd(r.ltd_number) if r.ltd_number else None,
                             "consistency_warnings": list(r.consistency_warnings or [])}) for r in rows]


@router.post("/asset-claims/{claim_id}/decision", response_model=a.Relationship)
def decide_claim(claim_id: uuid.UUID, body: ClaimDecisionIn, c: Caller = Depends(caller),
                 conn: Connection = Depends(get_connection)):
    _require_admin(c)
    with transaction(conn):
        row = conn.execute(text("""SELECT id, asset_id, party_id, role, status, created_by_account FROM asset.party_relationship
                                   WHERE id = :r FOR UPDATE"""), {"r": claim_id}).first()
        if row is None:
            raise HTTPException(status_code=404, detail="claim not found")
        # Own claim or request (any status, incl. REQUESTED), or any asset the admin is related to.
        if row.party_id in _admin_parties(conn, c) or row.asset_id in _conflicted_assets(conn, c):
            raise HTTPException(status_code=403, detail={"code": "RELATED_TO_ASSET",
                                "detail": "you cannot decide on an asset you or your company are related to"})
        new_status = TRANSITIONS.get((row.status, body.decision))
        if new_status is None:
            raise HTTPException(status_code=409, detail=f"cannot {body.decision.lower()} a {row.status.lower()} claim")
        if new_status == "VERIFIED":
            require_active(conn, row.asset_id)              # WP-0062: nobody joins an archived asset
        if new_status == "VERIFIED" and row.role in a.OWNERSHIP_ROLES and not body.evidence_document_ids:
            raise HTTPException(status_code=422, detail={"code": "OWNERSHIP_NEEDS_DOCUMENTS",
                                "detail": "verifying an ownership claim needs at least one cited stored document"})
        ev = evidence_reference(body.evidence_ref, body.evidence_document_ids)
        conn.execute(text("""
            UPDATE asset.party_relationship SET status = :st, decided_by_account = :a, decided_at = now(),
                evidence_ref = :ev, decision_reason = :r,
                effective_to = CASE WHEN :st = 'ENDED' THEN current_date ELSE effective_to END
            WHERE id = :id"""), {"st": new_status, "a": c.account.id, "ev": ev, "r": body.reason, "id": claim_id})
        decision_id = conn.execute(text("""
            INSERT INTO customer.verification_decision
                (subject_type, subject_id, from_value, to_value, decided_by_account, evidence_ref, reason)
            VALUES ('ASSET_RELATIONSHIP', :s, :f, :t, :a, :ev, :r) RETURNING id
        """), {"s": claim_id, "f": row.status, "t": new_status, "a": c.account.id, "ev": ev, "r": body.reason}).scalar()
        cite(conn, decision_id, "ASSET_RELATIONSHIP", claim_id, body.evidence_document_ids)
        c.audit(conn, "ASSET_CLAIM_DECIDED", "asset_relationship", claim_id, before={"status": row.status},
                after={"status": new_status, "role": row.role, "evidence_ref": ev,
                       "evidence_document_ids": [str(d) for d in body.evidence_document_ids]}, reason=body.reason)
        # A request on an existing asset is told apart: refused, it must not reveal which asset it was.
        notify(conn, row.created_by_account, "ASSET_REQUEST_DECIDED" if row.status == "REQUESTED" else "ASSET_CLAIM_DECIDED",
               new_status, claim_id, "ASSET", row.asset_id)
        if row.status == "REQUESTED" and new_status == "VERIFIED":
            # Everyone already linked learns that someone joined their asset (AB-01: a wrongful link is seen at once).
            for (acct,) in conn.execute(text("""SELECT DISTINCT created_by_account FROM asset.party_relationship
                                                WHERE asset_id = :a AND status IN ('CLAIMED', 'VERIFIED') AND id <> :r
                                                AND created_by_account <> :req"""),
                                        {"a": row.asset_id, "r": claim_id, "req": row.created_by_account}):
                notify(conn, acct, "ASSET_PARTY_ADDED", "VERIFIED", claim_id, "ASSET", row.asset_id)
    name = conn.execute(text("""SELECT COALESCE(pe.name_lo, o.legal_name_lo) FROM customer.party p
                                LEFT JOIN customer.person pe ON pe.party_id = p.id
                                LEFT JOIN customer.organization o ON o.party_id = p.id WHERE p.id = :p"""),
                        {"p": row.party_id}).scalar()
    return a.Relationship(id=claim_id, party_id=row.party_id, party_name_lo=name, role=row.role, status=new_status)


def _title_assets(conn: Connection, title_id: uuid.UUID) -> list:
    return conn.execute(text("""
        SELECT x.id, x.asset_code FROM registry.land_title t
        JOIN asset.asset_parcel ap ON ap.parcel_id = t.parcel_id AND ap.effective_to IS NULL
        JOIN asset.asset x ON x.id = ap.asset_id WHERE t.id = :t ORDER BY x.asset_code
    """), {"t": title_id}).all()


@router.get("/titles/{title_id}", response_model=a.AdminTitle)
def admin_title(title_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _require_admin(c)
    if not conn.execute(text("SELECT 1 FROM registry.land_title WHERE id = :t"), {"t": title_id}).first():
        raise HTTPException(status_code=404, detail="title not found")
    flags = conn.execute(text("""
        SELECT CASE WHEN f.title_id = :t THEN f.matched_title_id ELSE f.title_id END AS other, f.match_class, f.matched_on
        FROM registry.title_duplicate_flag f WHERE f.title_id = :t OR f.matched_title_id = :t
    """), {"t": title_id}).all()
    duplicates = []
    for f in flags:
        other_ltd = conn.execute(text("SELECT ltd_number FROM registry.land_title WHERE id = :o"), {"o": f.other}).scalar()
        duplicates.append(a.DuplicateFlag(matched_title_id=f.other, matched_ltd_display=display_ltd(other_ltd),
                                          matched_asset_codes=[r.asset_code for r in _title_assets(conn, f.other)],
                                          match_class=f.match_class, matched_on=list(f.matched_on)))
    return a.AdminTitle(**load_title(conn, title_id).model_dump(), duplicates=duplicates,
                        asset_codes=[r.asset_code for r in _title_assets(conn, title_id)])


@router.post("/titles/{title_id}/verification", status_code=204)
def verify_field(title_id: uuid.UUID, body: a.FieldVerificationIn, c: Caller = Depends(caller),
                 conn: Connection = Depends(get_connection)) -> Response:
    _require_admin(c)
    with transaction(conn):
        current = conn.execute(text("""SELECT status FROM registry.title_field_verification
                                       WHERE title_id = :t AND domain = :d FOR UPDATE"""),
                               {"t": title_id, "d": body.domain}).scalar()
        if current is None:
            raise HTTPException(status_code=404, detail="title not found")
        if {r.id for r in _title_assets(conn, title_id)} & _conflicted_assets(conn, c):
            raise HTTPException(status_code=403, detail="you cannot verify a deed for an asset you are related to")
        if current == body.status:
            return Response(status_code=204)
        if current != body.expected_status:
            raise HTTPException(status_code=409, detail={"code": "DECISION_STALE",
                                                         "message": "another reviewer changed this field after you opened it"})
        ev = evidence_reference(body.evidence_ref, body.evidence_document_ids)
        conn.execute(text("""UPDATE registry.title_field_verification SET status = :s, decided_by_account = :a,
                             updated_at = now() WHERE title_id = :t AND domain = :d"""),
                     {"s": body.status, "a": c.account.id, "t": title_id, "d": body.domain})
        decision_id = conn.execute(text("""
            INSERT INTO customer.verification_decision
                (subject_type, subject_id, from_value, to_value, decided_by_account, evidence_ref, reason)
            VALUES ('TITLE', :t, :f, :to, :a, :ev, :r) RETURNING id
        """), {"t": title_id, "f": f"{body.domain}:{current}", "to": f"{body.domain}:{body.status}",
               "a": c.account.id, "ev": ev, "r": body.reason}).scalar()
        cite(conn, decision_id, "TITLE", title_id, body.evidence_document_ids)
        c.audit(conn, "TITLE_FIELD_VERIFIED", "title", title_id, before={body.domain: current},
                after={body.domain: body.status, "evidence_ref": ev}, reason=body.reason)
    return Response(status_code=204)
