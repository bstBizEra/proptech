"""Assets and land-title deeds (WP-0017; FR-AST-01..04, FR-TTL-01..07).

Who can do what:
- Register: an ACTIVE account with current consents and a personal profile, for itself or for
  a company it represents with a VERIFIED mandate. The registrant's relationship starts CLAIMED
  (FR-AST-03); only an evidence-linked admin decision verifies it.
- See: an asset is visible only through a live (CLAIMED/VERIFIED) relationship of one of my
  parties — me, or a company where my mandate is VERIFIED. Everything else is 404 (FR-AST-04).
- Edit the deed: a related party, while no field domain of the deed is VERIFIED.

A deed number already on PropTech is refused with 409 and audited (AB-02). Near-duplicates
(same barcode, issue, cadastral ref, plot…) are flagged for reviewers and never merged or
revealed to the customer (FR-TTL-06).
"""

from __future__ import annotations

import json
import secrets
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy import Connection, text
from sqlalchemy.exc import IntegrityError

from proptech_api.asset import schemas as a
from proptech_api.asset.domain import (
    Fingerprint, InvalidLtd, canonical_ltd, classify, consistency_warnings, display_ltd,
)
from proptech_api.shared_kernel import idempotency as idem
from proptech_api.shared_kernel.codes import ALPHABET
from proptech_api.identity.access import Caller, _person_party_id, _require_consents, caller, transaction
from proptech_api.reference.db import get_connection

router = APIRouter(prefix="/api/v1", tags=["assets"])

DUPLICATE_LTD = {"code": "TITLE_ALREADY_REGISTERED",
                 "detail": "This land title number is already registered on BizProp+. If you hold rights on this "
                           "land, contact support with your deed so a reviewer can link you to it."}
DOMAIN_DEFAULT = "UNVERIFIED"


def etag(version: int) -> str:
    return f'"{version}"'


ARCHIVED = {"code": "ASSET_ARCHIVED", "detail": "This asset is archived; restore it before changing it."}


def require_active(conn: Connection, asset_id: uuid.UUID) -> None:
    """WP-0062: an archived asset stays readable but refuses changes (deed, details, documents, valuations).

    WP-0073: FOR SHARE holds until commit, so a write waits for an archive in flight. A caller that locks the row
    FOR UPDATE must do so before this call; locking it after would deadlock with a concurrent copy of itself.
    """
    status = conn.execute(text("SELECT status FROM asset.asset WHERE id = :a FOR SHARE"), {"a": asset_id}).scalar()
    if status == "ARCHIVED":
        raise HTTPException(status_code=409, detail=ARCHIVED)


def require_version(if_match: str | None, current: int, subject: str = "asset") -> None:
    """WP-0062: a write names the version it read (If-Match); missing is 428, stale or unreadable is 412."""
    if if_match is None:
        raise HTTPException(status_code=428, detail={"code": "ASSET_VERSION_REQUIRED",
                                                     "detail": "Send If-Match with the asset's record_version."})
    tag = if_match.strip().removeprefix("W/").strip('"')
    if tag != str(current):
        raise HTTPException(status_code=412, detail={"code": "ASSET_VERSION_CONFLICT", "current_version": current,
                                                     "detail": f"The {subject} changed since you read it; reload and retry."})


# --- who am I acting for -------------------------------------------------------------

def my_parties(conn: Connection, account_id: uuid.UUID) -> list[uuid.UUID]:
    """My person party plus companies I represent, claimed or verified (WP-0125: no admin review needed)."""
    me = _person_party_id(conn, account_id)
    if me is None:
        return []
    orgs = conn.execute(text("""SELECT organization_party_id FROM customer.representative_mandate
                                WHERE person_party_id = :p AND status IN ('CLAIMED', 'VERIFIED')"""),
                        {"p": me}).scalars().all()
    return [me, *orgs]


def _require_holder(conn: Connection, c: Caller, holder: uuid.UUID) -> None:
    me = _person_party_id(conn, c.account.id)
    if me is None:
        raise HTTPException(status_code=409, detail="create your personal profile first")
    if holder == me:
        return
    mandate = conn.execute(text("""SELECT status FROM customer.representative_mandate WHERE organization_party_id = :o
                                   AND person_party_id = :p AND status IN ('CLAIMED', 'VERIFIED')"""),
                           {"o": holder, "p": me}).scalar()
    if mandate is None:                     # a claimed representative may register for the company (WP-0125)
        raise HTTPException(status_code=404, detail="party not found")


def related_asset_ids(conn: Connection, account_id: uuid.UUID) -> list[uuid.UUID]:
    parties = my_parties(conn, account_id)
    if not parties:
        return []
    return conn.execute(text("""SELECT DISTINCT asset_id FROM asset.party_relationship
                                WHERE party_id = ANY(:p) AND status IN ('CLAIMED', 'VERIFIED')"""),
                        {"p": parties}).scalars().all()


def _require_asset(conn: Connection, c: Caller, asset_id: uuid.UUID) -> None:
    if asset_id not in related_asset_ids(conn, c.account.id):
        raise HTTPException(status_code=404, detail="asset not found")  # never confirm existence


# --- writing a deed --------------------------------------------------------------------

def _check_location(conn: Connection, loc) -> None:
    if (loc.village_id is None) != (loc.village_missing_reason is not None):
        raise HTTPException(status_code=422, detail="give a village, or village_missing_reason when none exists")
    if (loc.point is None) != (loc.point_source is None):
        raise HTTPException(status_code=422, detail="point and point_source go together")
    if loc.village_missing_reason and conn.execute(text(
            "SELECT 1 FROM reference.admin_village WHERE district_id = :d AND valid_to IS NULL LIMIT 1"),
            {"d": loc.district_id}).first():
        raise HTTPException(status_code=422, detail="this district has village data: choose a village")


def _reference_codes(conn: Connection, loc) -> tuple[str | None, str | None, str | None]:
    row = conn.execute(text("""
        SELECT p.province_code, d.district_code, v.village_code
        FROM reference.admin_province p JOIN reference.admin_district d ON d.province_id = p.id
        LEFT JOIN reference.admin_village v ON v.id = :v
        WHERE p.id = :p AND d.id = :d
    """), {"p": loc.province_id, "d": loc.district_id, "v": loc.village_id}).first()
    return (row.province_code, row.district_code, row.village_code) if row else (None, None, None)


def _fingerprint(conn: Connection, title_id: uuid.UUID) -> Fingerprint:
    r = conn.execute(text("""
        SELECT t.barcode, p.cadastral_ref, t.issue_number, t.issue_date, p.plot_no, p.district_id, p.village_id,
               p.deed_area_sqm, (SELECT name_lo FROM registry.title_party WHERE title_id = t.id AND role = 'TITLEHOLDER')
                   AS holder
        FROM registry.land_title t JOIN registry.land_parcel p ON p.id = t.parcel_id WHERE t.id = :t
    """), {"t": title_id}).one()
    return Fingerprint(r.barcode, r.cadastral_ref, r.issue_number, r.issue_date, r.plot_no, r.district_id,
                       r.village_id, r.deed_area_sqm, r.holder)


def _flag_duplicates(conn: Connection, c: Caller, title_id: uuid.UUID) -> list[dict]:
    conn.execute(text("DELETE FROM registry.title_duplicate_flag WHERE title_id = :t"), {"t": title_id})
    mine = _fingerprint(conn, title_id)
    candidates = conn.execute(text("""
        SELECT t.id FROM registry.land_title t JOIN registry.land_parcel p ON p.id = t.parcel_id
        WHERE t.id <> :t AND t.record_status = 'CURRENT'
          AND (p.district_id = :d OR (t.barcode IS NOT NULL AND t.barcode = :bc))
    """), {"t": title_id, "d": mine.district_id, "bc": mine.barcode}).scalars().all()
    flags = []
    for other in candidates:
        hit = classify(mine, _fingerprint(conn, other))
        if hit:
            conn.execute(text("""INSERT INTO registry.title_duplicate_flag (title_id, matched_title_id, match_class, matched_on)
                                 VALUES (:t, :o, :c, :on)"""), {"t": title_id, "o": other, "c": hit[0], "on": hit[1]})
            flags.append({"matched_title_id": str(other), "match_class": hit[0], "matched_on": hit[1]})
    if flags:
        c.audit(conn, "TITLE_DUPLICATE_FLAGGED", "title", title_id, after={"flags": flags})
    return flags


# WP-0068: the stored columns behind each verification domain; a correction resets only the domains it changes.
DOMAIN_COLUMNS = {
    "TITLE_IDENTITY": "t.ltd_number, t.barcode, p.cadastral_ref",
    "LOCATION": "p.province_id, p.district_id, p.village_id, p.village_missing_reason",
    "ISSUE_AUTHORITY": "t.issue_number, t.issue_revision, t.issue_date, t.issue_place_lo, t.authority_name_lo, "
                       "t.department_name_lo, t.office_name_lo",
    "RIGHTS": "r.right_type, r.acquisition_method, r.acquired_on, r.term_end",
    "PARCEL_REGISTRY": "p.registration_book_no, p.sheet_no, p.land_map_no, p.plot_no, p.land_type_printed_lo, "
                       "p.deed_area_sqm",
    "SURVEY": "p.survey_area_sqm, p.map_scale_denominator, p.boundary_description_lo",
    "CERTIFICATION": "t.certification_date, t.certifying_officer_name_lo",
}


def _domain_snapshot(conn: Connection, title_id: uuid.UUID) -> dict[str, object]:
    """What each domain holds right now, read back from the tables so typing and trimming compare as stored."""
    cols = ", ".join(f'ROW({c})::text AS "{d}"' for d, c in DOMAIN_COLUMNS.items())
    snap: dict[str, object] = dict(conn.execute(text(f"""
        SELECT {cols} FROM registry.land_title t JOIN registry.land_parcel p ON p.id = t.parcel_id
        LEFT JOIN registry.land_right r ON r.title_id = t.id WHERE t.id = :t"""), {"t": title_id}).one()._mapping)
    parties = [tuple(r) for r in conn.execute(text("""SELECT role, name_lo, name_en, party_id, share_pct
        FROM registry.title_party WHERE title_id = :t ORDER BY position"""), {"t": title_id})]
    snap["TITLEHOLDER"] = [p for p in parties if p[0] == "TITLEHOLDER"]
    snap["SPOUSE_CO_OWNERS"] = [p for p in parties if p[0] != "TITLEHOLDER"]
    return snap


def _write_title(conn: Connection, c: Caller, *, ltd: str, body: a.TitleIn, loc, holder: uuid.UUID,
                 existing: uuid.UUID | None) -> uuid.UUID:
    """Insert or (while unverified) rewrite the deed: parcel + title + parties + rights + domain states."""
    warnings = consistency_warnings(ltd, *_reference_codes(conn, loc))
    parcel_values = {"prov": loc.province_id, "dist": loc.district_id, "vil": loc.village_id,
                     "vmr": loc.village_missing_reason, "cad": body.cadastral_ref, "book": body.registration_book_no,
                     "sheet": body.sheet_no, "map": body.land_map_no, "plot": body.plot_no,
                     "ltype": body.land_type_printed_lo, "deed": body.deed_area_sqm, "survey": body.survey_area_sqm,
                     "scale": body.map_scale_denominator, "bnd": body.boundary_description_lo}
    title_values = {"ltd": ltd, "bc": body.barcode, "inum": body.issue_number, "irev": body.issue_revision,
                    "idate": body.issue_date, "iplace": body.issue_place_lo, "auth": body.authority_name_lo,
                    "dept": body.department_name_lo, "office": body.office_name_lo, "cdate": body.certification_date,
                    "officer": body.certifying_officer_name_lo, "warn": warnings, "acct": c.account.id}
    if existing is None:
        parcel_id = conn.execute(text("""
            INSERT INTO registry.land_parcel (province_id, district_id, village_id, village_missing_reason, cadastral_ref,
                registration_book_no, sheet_no, land_map_no, plot_no, land_type_printed_lo, deed_area_sqm,
                survey_area_sqm, map_scale_denominator, boundary_description_lo)
            VALUES (:prov, :dist, :vil, :vmr, :cad, :book, :sheet, :map, :plot, :ltype, :deed, :survey, :scale, :bnd)
            RETURNING id"""), parcel_values).scalar()
        title_id = conn.execute(text("""
            INSERT INTO registry.land_title (ltd_number, parcel_id, barcode, issue_number, issue_revision, issue_date,
                issue_place_lo, authority_name_lo, department_name_lo, office_name_lo, certification_date,
                certifying_officer_name_lo, consistency_warnings, created_by_account)
            VALUES (:ltd, :parcel, :bc, :inum, :irev, :idate, :iplace, :auth, :dept, :office, :cdate, :officer,
                    :warn, :acct) RETURNING id"""), {**title_values, "parcel": parcel_id}).scalar()
    else:
        title_id = existing
        before = _domain_snapshot(conn, title_id)
        parcel_id = conn.execute(text("SELECT parcel_id FROM registry.land_title WHERE id = :t"), {"t": title_id}).scalar()
        conn.execute(text("""
            UPDATE registry.land_parcel SET province_id = :prov, district_id = :dist, village_id = :vil,
                village_missing_reason = :vmr, cadastral_ref = :cad, registration_book_no = :book, sheet_no = :sheet,
                land_map_no = :map, plot_no = :plot, land_type_printed_lo = :ltype, deed_area_sqm = :deed,
                survey_area_sqm = :survey, map_scale_denominator = :scale, boundary_description_lo = :bnd
            WHERE id = :parcel"""), {**parcel_values, "parcel": parcel_id})
        conn.execute(text("""
            UPDATE registry.land_title SET ltd_number = :ltd, barcode = :bc, issue_number = :inum, issue_revision = :irev,
                issue_date = :idate, issue_place_lo = :iplace, authority_name_lo = :auth, department_name_lo = :dept,
                office_name_lo = :office, certification_date = :cdate, certifying_officer_name_lo = :officer,
                consistency_warnings = :warn, updated_at = now(), record_version = record_version + 1
            WHERE id = :t"""), {**title_values, "t": title_id})
        for table in ("title_party", "land_right"):
            conn.execute(text(f"DELETE FROM registry.{table} WHERE title_id = :t"), {"t": title_id})

    named = [("TITLEHOLDER", body.titleholder), *[(p.role, p) for p in body.others]]
    for position, (role, p) in enumerate(named):
        conn.execute(text("""INSERT INTO registry.title_party (title_id, role, position, name_lo, name_en, party_id, share_pct)
                             VALUES (:t, :role, :pos, :lo, :en, :party, :share)"""),
                     {"t": title_id, "role": role, "pos": position, "lo": p.name_lo.strip(), "en": p.name_en,
                      "party": holder if p.is_registrant else None, "share": p.share_pct})
    conn.execute(text("""INSERT INTO registry.land_right (title_id, right_type, acquisition_method, acquired_on, term_end)
                         VALUES (:t, :rt, :am, :on, :end)"""),
                 {"t": title_id, "rt": body.right_type, "am": body.acquisition_method, "on": body.acquired_on,
                  "end": body.term_end})
    after = _domain_snapshot(conn, title_id) if existing else None
    for domain in a.DOMAINS:
        if existing and before[domain] == after[domain]:  # type: ignore[index]
            continue  # unchanged: a reviewer's REJECTED or REVIEW_REQUIRED stays
        # Customer-entered data starts UNVERIFIED; a number that disagrees with its location needs review.
        status = "REVIEW_REQUIRED" if domain == "TITLE_IDENTITY" and warnings else DOMAIN_DEFAULT
        conn.execute(text("""INSERT INTO registry.title_field_verification (title_id, domain, status) VALUES (:t, :d, :s)
                             ON CONFLICT (title_id, domain) DO UPDATE SET status = EXCLUDED.status,
                                 decided_by_account = NULL, updated_at = now()"""),
                     {"t": title_id, "d": domain, "s": status})
    _flag_duplicates(conn, c, title_id)
    return title_id


def _ltd_or_422(raw: str) -> str:
    try:
        return canonical_ltd(raw)
    except InvalidLtd as e:
        raise HTTPException(status_code=422, detail={"code": "INVALID_LTD", "detail": str(e)}) from None


def _ltd_taken(conn: Connection, ltd: str, except_title: uuid.UUID | None = None) -> bool:
    return conn.execute(text("SELECT 1 FROM registry.land_title WHERE ltd_number = :l AND id IS DISTINCT FROM :t"),
                        {"l": ltd, "t": except_title}).first() is not None


def _new_asset_code(conn: Connection) -> str:
    while True:
        code = "PT-" + "".join(secrets.choice(ALPHABET) for _ in range(8))
        if not conn.execute(text("SELECT 1 FROM asset.asset WHERE asset_code = :c"), {"c": code}).first():
            return code


# --- endpoints ---------------------------------------------------------------------------

@router.post("/assets", response_model=a.AssetDetail, status_code=201, responses=idem.RESPONSES)
def create_asset(body: a.AssetIn, response: Response, idempotency_key: idem.IdempotencyKey = None,
                 c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    if c.account.status != "ACTIVE":
        raise HTTPException(status_code=403, detail="verify your email or phone before registering an asset")
    ltd = _ltd_or_422(body.title.ltd_number) if body.title else None
    duplicate = False
    request_digest = idem.digest(body.model_dump_json())
    with transaction(conn):
        if replay := idem.replayed(conn, c.account.id, idempotency_key, "create_asset", request_digest):
            _require_asset(conn, c, replay)
            idem.mark_replayed(response)
            return load_asset(conn, c, replay)
        _require_consents(conn, c)
        _require_holder(conn, c, body.holder_party_id)
        _check_location(conn, body.location)
        if ltd and _ltd_taken(conn, ltd):
            # AB-02: same deed registered twice. Audited as a fraud signal; nothing about the other record leaks.
            c.audit(conn, "TITLE_DUPLICATE_ATTEMPT", "title", None, after={"ltd_number": ltd})
            duplicate = True
        else:
            loc = body.location
            try:
                with conn.begin_nested():
                    asset_id = conn.execute(text("""
                        INSERT INTO asset.asset (asset_code, asset_type, nickname, onboarding_source, province_id,
                            district_id, village_id, village_missing_reason, location, location_source, created_by_account,
                            source_url, source_note, asking_price, asking_currency)
                        VALUES (:code, :type, :nick, :src, :prov, :dist, :vil, :vmr,
                                CASE WHEN CAST(:lon AS float8) IS NULL THEN NULL
                                     ELSE ST_SetSRID(ST_MakePoint(:lon, :lat), 4326) END, :lsrc, :acct, :surl, :snote,
                                :ask, :askcur)
                        RETURNING id"""), {
                        "surl": body.source_url, "snote": body.source_note,
                        "ask": body.asking_price, "askcur": body.asking_currency or "LAK",
                        "code": _new_asset_code(conn), "type": body.asset_type, "nick": body.nickname,
                        "src": "LTD_ID" if body.title else "MANUAL", "prov": loc.province_id, "dist": loc.district_id,
                        "vil": loc.village_id, "vmr": loc.village_missing_reason,
                        "lon": loc.point.lon if loc.point else None, "lat": loc.point.lat if loc.point else None,
                        "lsrc": loc.point_source or "DROPDOWN", "acct": c.account.id}).scalar()
            except IntegrityError as exc:
                raise HTTPException(status_code=422, detail="province, district and village do not match") from exc
            if body.title:
                try:
                    with conn.begin_nested():
                        title_id = _write_title(conn, c, ltd=ltd, body=body.title, loc=loc,
                                                holder=body.holder_party_id, existing=None)
                except IntegrityError as exc:
                    if "ltd_number" in str(exc.orig):  # lost a race with a concurrent registration of the same deed
                        raise HTTPException(status_code=409, detail=DUPLICATE_LTD) from exc
                    raise
                parcel = conn.execute(text("SELECT parcel_id FROM registry.land_title WHERE id = :t"),
                                      {"t": title_id}).scalar()
                conn.execute(text("INSERT INTO asset.asset_parcel (asset_id, parcel_id) VALUES (:a, :p)"),
                             {"a": asset_id, "p": parcel})
                c.audit(conn, "TITLE_CAPTURED", "title", title_id,
                        after={"asset_id": str(asset_id), "ltd_number": ltd})
            rel = conn.execute(text("""
                INSERT INTO asset.party_relationship (asset_id, party_id, role, created_by_account)
                VALUES (:a, :p, :r, :acct) RETURNING id"""),
                {"a": asset_id, "p": body.holder_party_id, "r": body.my_role, "acct": c.account.id}).scalar()
            c.audit(conn, "ASSET_CREATED", "asset", asset_id,
                    after={"asset_type": body.asset_type, "onboarding_source": "LTD_ID" if body.title else "MANUAL"})
            c.audit(conn, "ASSET_RELATIONSHIP_CLAIMED", "asset_relationship", rel,
                    after={"asset_id": str(asset_id), "party_id": str(body.holder_party_id), "role": body.my_role,
                           "status": "CLAIMED"})
            idem.record(conn, c.account.id, idempotency_key, "create_asset", request_digest, asset_id)
    if duplicate:
        return JSONResponse(status_code=409, content={"detail": DUPLICATE_LTD})  # attempt audit committed above
    return load_asset(conn, c, asset_id)


@router.get("/assets", response_model=list[a.AssetSummary])
def list_assets(status: Literal["ACTIVE", "ARCHIVED"] = "ACTIVE", c: Caller = Depends(caller),
                conn: Connection = Depends(get_connection)):
    """My assets; archived ones only when asked for (WP-0062)."""
    ids = related_asset_ids(conn, c.account.id)
    return _summaries(conn, c, _ordered(conn, ids, status))


@router.get("/assets/{asset_id}", response_model=a.AssetDetail)
def get_asset(asset_id: uuid.UUID, response: Response, c: Caller = Depends(caller),
              conn: Connection = Depends(get_connection)):
    _require_asset(conn, c, asset_id)
    detail = load_asset(conn, c, asset_id)
    response.headers["ETag"] = etag(detail.record_version)
    return detail


@router.patch("/assets/{asset_id}", response_model=a.AssetDetail,
              responses={409: {"description": "ASSET_ARCHIVED or ASSET_HAS_BUILDINGS"},
                         412: {"description": "ASSET_VERSION_CONFLICT: If-Match is stale"},
                         428: {"description": "ASSET_VERSION_REQUIRED: If-Match is missing"}})
def update_asset(asset_id: uuid.UUID, body: a.AssetUpdate, response: Response,
                 if_match: str | None = Header(default=None, alias="If-Match"),
                 c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    """A related party edits the asset's type, name and capture source; every change is audited and version-checked."""
    with transaction(conn):
        _require_asset(conn, c, asset_id)
        row = conn.execute(text("""SELECT asset_type, nickname, source_url, source_note, asking_price, asking_currency, record_version FROM asset.asset
                                   WHERE id = :a FOR UPDATE"""), {"a": asset_id}).one()._asdict()
        require_version(if_match, row.pop("record_version"))
        require_active(conn, asset_id)
        before, after = row, body.model_dump()
        # A client that predates the asking price (the mobile app) leaves it as it was instead of clearing it.
        for k in ("asking_price", "asking_currency"):
            if k not in body.model_fields_set or (k == "asking_currency" and after[k] is None):
                after[k] = before[k]
        if after["asset_type"] == "LAND" and before["asset_type"] != "LAND" and conn.execute(text(
                "SELECT 1 FROM asset.building WHERE asset_id = :a AND status = 'ACTIVE'"), {"a": asset_id}).first():
            raise HTTPException(status_code=409, detail={"code": "ASSET_HAS_BUILDINGS",
                                "detail": "Remove the buildings before changing the asset type to land."})
        if after != before:
            conn.execute(text("""UPDATE asset.asset SET asset_type = :asset_type, nickname = :nickname,
                                 source_url = :source_url, source_note = :source_note,
                                 asking_price = :asking_price, asking_currency = :asking_currency,
                                 record_version = record_version + 1, updated_at = now() WHERE id = :a"""),
                         {**after, "a": asset_id})
            # The asking price is a Decimal; the audit row is JSON.
            c.audit(conn, "ASSET_UPDATED", "asset", asset_id, before=jsonable_encoder(before), after=jsonable_encoder(after))
    detail = load_asset(conn, c, asset_id)
    response.headers["ETag"] = etag(detail.record_version)
    return detail


def _set_status(asset_id: uuid.UUID, body: a.AssetLifecycleIn, response: Response, if_match: str | None,
                c: Caller, conn: Connection, to: str) -> a.AssetDetail:
    with transaction(conn):
        _require_asset(conn, c, asset_id)
        # Only an owner may take an asset out of everyone's list (a borrower or representative may not).
        if not conn.execute(text("""SELECT 1 FROM asset.party_relationship WHERE asset_id = :a AND party_id = ANY(:p)
                                    AND status IN ('CLAIMED', 'VERIFIED') AND role = ANY(:roles)"""),
                            {"a": asset_id, "p": my_parties(conn, c.account.id), "roles": sorted(a.OWNERSHIP_ROLES)}).first():
            raise HTTPException(status_code=403, detail={"code": "OWNERS_ONLY",
                                "detail": "Only an owner of the asset can archive or restore it."})
        row = conn.execute(text("SELECT status, record_version FROM asset.asset WHERE id = :a FOR UPDATE"),
                           {"a": asset_id}).one()
        require_version(if_match, row.record_version)
        if row.status == to:
            raise HTTPException(status_code=409, detail=ARCHIVED if to == "ARCHIVED" else
                                {"code": "ASSET_NOT_ARCHIVED", "detail": "This asset is not archived."})
        if to == "ARCHIVED" and conn.execute(text("""
                SELECT 1 FROM valuation.evaluation e WHERE e.asset_id = :a AND e.outcome = 'REVIEW_REQUIRED'
                AND NOT EXISTS (SELECT 1 FROM valuation.evaluation n WHERE n.supersedes_id = e.id)"""),
                {"a": asset_id}).first():
            raise HTTPException(status_code=409, detail={"code": "ASSET_HAS_OPEN_VALUATION",
                                "detail": "A valuation of this asset is waiting for review; archive it after the review."})
        conn.execute(text("""UPDATE asset.asset SET status = :s, record_version = record_version + 1, updated_at = now()
                             WHERE id = :a"""), {"s": to, "a": asset_id})
        c.audit(conn, "ASSET_ARCHIVED" if to == "ARCHIVED" else "ASSET_RESTORED", "asset", asset_id,
                before={"status": row.status}, after={"status": to, "reason": body.reason})
    detail = load_asset(conn, c, asset_id)
    response.headers["ETag"] = etag(detail.record_version)
    return detail


VERSIONED = {403: {"description": "OWNERS_ONLY: archive and restore are for owners"},
             409: {"description": "ASSET_ARCHIVED, ASSET_NOT_ARCHIVED or ASSET_HAS_OPEN_VALUATION"},
             412: {"description": "ASSET_VERSION_CONFLICT: If-Match is stale"},
             428: {"description": "ASSET_VERSION_REQUIRED: If-Match is missing"}}


@router.post("/assets/{asset_id}/archive", response_model=a.AssetDetail, responses=VERSIONED)
def archive_asset(asset_id: uuid.UUID, body: a.AssetLifecycleIn, response: Response,
                  if_match: str | None = Header(default=None, alias="If-Match"),
                  c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    """A related party archives the asset: it leaves the default list and becomes read-only (WP-0062)."""
    return _set_status(asset_id, body, response, if_match, c, conn, "ARCHIVED")


@router.post("/assets/{asset_id}/restore", response_model=a.AssetDetail, responses=VERSIONED)
def restore_asset(asset_id: uuid.UUID, body: a.AssetLifecycleIn, response: Response,
                  if_match: str | None = Header(default=None, alias="If-Match"),
                  c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    """A related party restores an archived asset (WP-0062)."""
    return _set_status(asset_id, body, response, if_match, c, conn, "ACTIVE")


@router.put("/assets/{asset_id}/site-facts", response_model=a.AssetDetail, responses=VERSIONED)
def put_site_facts(asset_id: uuid.UUID, body: a.SiteFacts, response: Response,
                   if_match: str | None = Header(default=None, alias="If-Match"),
                   c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    """A related party records the plot's site facts (WP-0062). The whole set is sent; null means unknown."""
    cols = ", ".join(a.SITE_FACTS)
    with transaction(conn):
        _require_asset(conn, c, asset_id)
        row = conn.execute(text(f"SELECT {cols}, record_version FROM asset.asset WHERE id = :a FOR UPDATE"),
                           {"a": asset_id}).one()._asdict()
        require_version(if_match, row.pop("record_version"))
        require_active(conn, asset_id)
        before, after = row, body.model_dump()
        if after != before:
            sets = ", ".join(f"{k} = :{k}" for k in a.SITE_FACTS)
            conn.execute(text(f"""UPDATE asset.asset SET {sets}, record_version = record_version + 1, updated_at = now()
                                  WHERE id = :a"""), {**after, "a": asset_id})
            c.audit(conn, "ASSET_SITE_FACTS_UPDATED", "asset", asset_id,
                    before=json.loads(a.SiteFacts(**before).model_dump_json()),
                    after=json.loads(body.model_dump_json()))
    detail = load_asset(conn, c, asset_id)
    response.headers["ETag"] = etag(detail.record_version)
    return detail


# WP-0154: an answer given in a valuation fills the matching site fact while it is still unknown, so the owner is not
# asked again; a known fact is never overwritten here (the site facts panel is where a fact is changed).
ANSWER_FACTS = {"ROAD_ACCESS": "road_access", "CORNER_PLOT": "corner_plot", "LAND_LEVEL": "land_level",
                "FLOOD_EXPOSURE": "flood_exposure", "PLOT_SHAPE": "plot_shape"}
UTILITY_FACTS = {"FULL": "YES", "NONE": "NO"}          # PARTIAL does not say which of the two is missing


def fill_site_facts(conn: Connection, c: Caller, asset_id: uuid.UUID, criteria: dict[str, str]) -> None:
    fill = {col: criteria[code] for code, col in ANSWER_FACTS.items()}
    if utility := UTILITY_FACTS.get(criteria["UTILITIES"]):
        fill |= {"utility_electricity": utility, "utility_water": utility}
    before = conn.execute(text(f"SELECT {', '.join(fill)} FROM asset.asset WHERE id = :a FOR UPDATE"),
                          {"a": asset_id}).one()._asdict()
    new = {k: v for k, v in fill.items() if before[k] is None}
    if not new:
        return
    conn.execute(text(f"""UPDATE asset.asset SET {", ".join(f"{k} = :{k}" for k in new)},
                          record_version = record_version + 1, updated_at = now() WHERE id = :a"""), {**new, "a": asset_id})
    c.audit(conn, "ASSET_SITE_FACTS_UPDATED", "asset", asset_id, before={k: None for k in new}, after=new)


@router.put("/assets/{asset_id}/location", response_model=a.AssetDetail,
            responses={404: {"description": "asset not found (or not related to the caller)"},
                       409: {"description": "ASSET_ARCHIVED or LOCATION_LOCKED"},
                       412: {"description": "ASSET_VERSION_CONFLICT: If-Match is stale"},
                       422: {"description": "province, district and village do not match"},
                       428: {"description": "ASSET_VERSION_REQUIRED: If-Match is missing"}})
def put_location(asset_id: uuid.UUID, body: a.AddressIn, response: Response,
                 if_match: str | None = Header(default=None, alias="If-Match"),
                 c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    """WP-0128: a related party corrects where the asset is, with before and after audited. The deed's parcel
    follows; its number is re-checked against the new place and the deed's LOCATION goes back to unverified.
    Once a reviewer verified the deed's LOCATION or TITLE_IDENTITY, the place is theirs to change."""
    with transaction(conn):
        _require_asset(conn, c, asset_id)
        row = conn.execute(text("""SELECT province_id, district_id, village_id, village_missing_reason, location_source,
                                          ST_Y(location) AS lat, ST_X(location) AS lon, record_version
                                   FROM asset.asset WHERE id = :a FOR UPDATE"""), {"a": asset_id}).one()
        require_version(if_match, row.record_version)
        require_active(conn, asset_id)
        _check_location(conn, body)
        title_id = current_title_id(conn, asset_id)
        if title_id and conn.execute(text("""SELECT 1 FROM registry.title_field_verification WHERE title_id = :t
                                             AND domain IN ('LOCATION', 'TITLE_IDENTITY') AND status = 'VERIFIED'"""),
                                     {"t": title_id}).first():
            raise HTTPException(status_code=409, detail={"code": "LOCATION_LOCKED",
                                "detail": "a reviewer verified this deed's location; ask them to change it"})
        before = {"province_id": str(row.province_id), "district_id": str(row.district_id),
                  "village_id": str(row.village_id) if row.village_id else None,
                  "village_missing_reason": row.village_missing_reason, "location_source": row.location_source,
                  "point": {"lat": row.lat, "lon": row.lon} if row.lat is not None else None}
        after = {"province_id": str(body.province_id), "district_id": str(body.district_id),
                 "village_id": str(body.village_id) if body.village_id else None,
                 "village_missing_reason": body.village_missing_reason, "location_source": body.point_source or "DROPDOWN",
                 "point": body.point.model_dump() if body.point else None}
        if after != before:
            try:
                with conn.begin_nested():
                    conn.execute(text("""
                        UPDATE asset.asset SET province_id = :prov, district_id = :dist, village_id = :vil,
                            village_missing_reason = :vmr, location_source = :lsrc,
                            location = CASE WHEN CAST(:lon AS float8) IS NULL THEN NULL
                                            ELSE ST_SetSRID(ST_MakePoint(:lon, :lat), 4326) END,
                            record_version = record_version + 1, updated_at = now()
                        WHERE id = :a"""), {
                        "prov": body.province_id, "dist": body.district_id, "vil": body.village_id,
                        "vmr": body.village_missing_reason, "lsrc": after["location_source"],
                        "lon": body.point.lon if body.point else None, "lat": body.point.lat if body.point else None,
                        "a": asset_id})
                    if title_id:
                        ltd = conn.execute(text("SELECT ltd_number FROM registry.land_title WHERE id = :t"),
                                           {"t": title_id}).scalar()
                        warnings = consistency_warnings(ltd, *_reference_codes(conn, body))
                        conn.execute(text("""
                            UPDATE registry.land_parcel SET province_id = :prov, district_id = :dist, village_id = :vil,
                                village_missing_reason = :vmr
                            WHERE id = (SELECT parcel_id FROM registry.land_title WHERE id = :t)"""),
                                     {"prov": body.province_id, "dist": body.district_id, "vil": body.village_id,
                                      "vmr": body.village_missing_reason, "t": title_id})
                        conn.execute(text("""UPDATE registry.land_title SET consistency_warnings = :w, updated_at = now(),
                                                 record_version = record_version + 1 WHERE id = :t"""),
                                     {"w": warnings, "t": title_id})
                        # Whatever was decided about the old place no longer applies to the new one.
                        changed = [("LOCATION", DOMAIN_DEFAULT)] + ([("TITLE_IDENTITY", "REVIEW_REQUIRED")] if warnings else [])
                        for domain, status in changed:
                            conn.execute(text("""INSERT INTO registry.title_field_verification (title_id, domain, status)
                                                 VALUES (:t, :d, :s) ON CONFLICT (title_id, domain) DO UPDATE
                                                 SET status = EXCLUDED.status, decided_by_account = NULL, updated_at = now()"""),
                                         {"t": title_id, "d": domain, "s": status})
            except IntegrityError as exc:
                raise HTTPException(status_code=422, detail="province, district and village do not match") from exc
            c.audit(conn, "ASSET_LOCATION_UPDATED", "asset", asset_id, before=before, after=after)
    detail = load_asset(conn, c, asset_id)
    response.headers["ETag"] = etag(detail.record_version)
    return detail


@router.put("/assets/{asset_id}/title", response_model=a.AssetDetail,
            responses={409: {"description": "ASSET_ARCHIVED, TITLE_LOCKED or TITLE_ALREADY_REGISTERED"},
                       412: {"description": "ASSET_VERSION_CONFLICT: If-Match is stale"},
                       428: {"description": "ASSET_VERSION_REQUIRED: If-Match is missing"}})
def put_title(asset_id: uuid.UUID, body: a.TitleIn, response: Response,
              if_match: str | None = Header(default=None, alias="If-Match"),
              c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    """The deed is part of the asset, so a save names the asset's record_version it read (WP-0068)."""
    ltd = _ltd_or_422(body.ltd_number)
    duplicate = False
    with transaction(conn):
        _require_asset(conn, c, asset_id)
        asset = conn.execute(text("""SELECT province_id, district_id, village_id, village_missing_reason, record_version
                                     FROM asset.asset WHERE id = :a FOR UPDATE"""), {"a": asset_id}).one()
        require_version(if_match, asset.record_version)
        require_active(conn, asset_id)
        existing = current_title_id(conn, asset_id)
        if existing and conn.execute(text("""SELECT 1 FROM registry.title_field_verification
                                             WHERE title_id = :t AND status = 'VERIFIED' LIMIT 1"""),
                                     {"t": existing}).first():
            raise HTTPException(status_code=409, detail={"code": "TITLE_LOCKED",
                                "detail": "parts of this deed are verified; ask a reviewer to change it"})
        holder = conn.execute(text("""SELECT party_id FROM asset.party_relationship WHERE asset_id = :a
                                      AND party_id = ANY(:p) AND status IN ('CLAIMED', 'VERIFIED')
                                      ORDER BY created_at LIMIT 1"""),
                              {"a": asset_id, "p": my_parties(conn, c.account.id)}).scalar()
        if _ltd_taken(conn, ltd, existing):
            c.audit(conn, "TITLE_DUPLICATE_ATTEMPT", "title", existing, after={"ltd_number": ltd})
            duplicate = True
        else:
            before = load_asset(conn, c, asset_id).title
            with conn.begin_nested():
                title_id = _write_title(conn, c, ltd=ltd, body=body, loc=asset, holder=holder, existing=existing)
            if existing is None:
                parcel = conn.execute(text("SELECT parcel_id FROM registry.land_title WHERE id = :t"),
                                      {"t": title_id}).scalar()
                conn.execute(text("INSERT INTO asset.asset_parcel (asset_id, parcel_id) VALUES (:a, :p)"),
                             {"a": asset_id, "p": parcel})
            conn.execute(text("UPDATE asset.asset SET record_version = record_version + 1, updated_at = now() WHERE id = :a"),
                         {"a": asset_id})
            c.audit(conn, "TITLE_CAPTURED" if existing is None else "TITLE_CORRECTED", "title", title_id,
                    before=json.loads(before.model_dump_json()) if before else None,
                    after=json.loads(body.model_dump_json()))
    if duplicate:
        return JSONResponse(status_code=409, content={"detail": DUPLICATE_LTD})
    detail = load_asset(conn, c, asset_id)
    response.headers["ETag"] = etag(detail.record_version)
    return detail


# --- reading -------------------------------------------------------------------------

def current_title_id(conn: Connection, asset_id: uuid.UUID) -> uuid.UUID | None:
    return conn.execute(text("""
        SELECT t.id FROM asset.asset_parcel ap JOIN registry.land_title t ON t.parcel_id = ap.parcel_id
        WHERE ap.asset_id = :a AND ap.relationship = 'PRIMARY' AND ap.effective_to IS NULL AND t.record_status = 'CURRENT'
    """), {"a": asset_id}).scalar()


def _ordered(conn: Connection, ids: list[uuid.UUID], status: str = "ACTIVE") -> list[uuid.UUID]:
    if not ids:
        return []
    return conn.execute(text("SELECT id FROM asset.asset WHERE id = ANY(:i) AND status = :s ORDER BY created_at DESC"),
                        {"i": ids, "s": status}).scalars().all()


def _relationships(conn: Connection, asset_ids: list[uuid.UUID],
                   only: list[uuid.UUID] | None = None) -> dict[uuid.UUID, list[a.Relationship]]:
    rows = conn.execute(text("""
        SELECT r.asset_id, r.id, r.party_id, COALESCE(pe.name_lo, o.legal_name_lo) AS party_name_lo, r.role, r.status
        FROM asset.party_relationship r
        LEFT JOIN customer.person pe ON pe.party_id = r.party_id
        LEFT JOIN customer.organization o ON o.party_id = r.party_id
        WHERE r.asset_id = ANY(:a) AND r.status IN ('CLAIMED', 'VERIFIED') AND (CAST(:only AS uuid[]) IS NULL OR r.party_id = ANY(:only))
        ORDER BY r.created_at
    """), {"a": asset_ids, "only": only})
    found: dict[uuid.UUID, list[a.Relationship]] = {i: [] for i in asset_ids}
    for r in rows:
        found[r.asset_id].append(a.Relationship(id=r.id, party_id=r.party_id, party_name_lo=r.party_name_lo,
                                                role=r.role, status=r.status))
    return found


def _summary_rows(conn: Connection, asset_ids: list[uuid.UUID], parties: list[uuid.UUID]):
    return conn.execute(text("""
        SELECT x.id, x.asset_code, x.asset_type, x.nickname, x.onboarding_source, x.created_at, x.status, x.record_version,
               x.frontage_m, x.depth_m, x.road_access, x.road_width_m, x.utility_electricity, x.utility_water,
               x.utility_drainage, x.utility_internet, x.land_use, x.corner_plot, x.land_level, x.flood_exposure, x.plot_shape,
               x.source_url, x.source_note, x.asking_price, x.asking_currency,
               x.village_missing_reason, x.location_source, ST_Y(x.location) AS lat, ST_X(x.location) AS lon,
               EXISTS (SELECT 1 FROM asset.pledge g WHERE g.asset_id = x.id) AS pledged,
               (SELECT count(*) FROM evidence.document_link k WHERE k.subject_type = 'TITLE' AND k.subject_id = t.id) AS deed_files,
               (SELECT e.outcome FROM valuation.evaluation e WHERE e.asset_id = x.id AND e.requesting_party_id = ANY(:p)
                ORDER BY e.created_at DESC, e.id LIMIT 1) AS latest_valuation,
               t.ltd_number, lp.deed_area_sqm,
               p.id AS p_id, p.name_lo AS p_lo, p.name_en AS p_en, d.id AS d_id, d.name_lo AS d_lo, d.name_en AS d_en,
               v.id AS v_id, v.name_lo AS v_lo, v.name_en AS v_en
        FROM asset.asset x
        JOIN reference.admin_province p ON p.id = x.province_id
        JOIN reference.admin_district d ON d.id = x.district_id
        LEFT JOIN reference.admin_village v ON v.id = x.village_id
        LEFT JOIN asset.asset_parcel ap ON ap.asset_id = x.id AND ap.relationship = 'PRIMARY' AND ap.effective_to IS NULL
        LEFT JOIN registry.land_parcel lp ON lp.id = ap.parcel_id
        LEFT JOIN registry.land_title t ON t.parcel_id = lp.id AND t.record_status = 'CURRENT'
        WHERE x.id = ANY(:a)
    """), {"a": asset_ids, "p": parties}).all()


def _unit(i, lo, en) -> dict:
    return {"id": str(i), "name_lo": lo, "name_en": en}


def _summaries(conn: Connection, c: Caller, asset_ids: list[uuid.UUID]) -> list[a.AssetSummary]:
    """In the order given, with the same few queries for one asset or a hundred (WP-0164)."""
    parties = my_parties(conn, c.account.id)
    rows = {r.id: r for r in _summary_rows(conn, asset_ids, parties)}
    mine = _relationships(conn, asset_ids, parties)
    return [_summary(rows[i], mine[i]) for i in asset_ids]


def _summary(r, my_relationships: list[a.Relationship]) -> a.AssetSummary:
    return a.AssetSummary(
        id=r.id, asset_code=r.asset_code, asset_type=r.asset_type, nickname=r.nickname,
        onboarding_source=r.onboarding_source, created_at=r.created_at,
        source_url=r.source_url, source_note=r.source_note, status=r.status, pledged=r.pledged,
        asking_price=r.asking_price, asking_currency=r.asking_currency,
        ltd_display=display_ltd(r.ltd_number) if r.ltd_number else None, deed_area_sqm=r.deed_area_sqm,
        province=_unit(r.p_id, r.p_lo, r.p_en), district=_unit(r.d_id, r.d_lo, r.d_en),
        village=_unit(r.v_id, r.v_lo, r.v_en) if r.v_id else None, my_relationships=my_relationships,
        point={"lat": r.lat, "lon": r.lon} if r.lat is not None else None,
        site_facts=a.SiteFacts(**{k: getattr(r, k) for k in a.SITE_FACTS}),
        deed_files=r.deed_files, latest_valuation=r.latest_valuation)


def load_title(conn: Connection, title_id: uuid.UUID) -> a.Title:
    t = conn.execute(text("""
        SELECT t.*, p.cadastral_ref, p.registration_book_no, p.sheet_no, p.land_map_no, p.plot_no,
               p.land_type_printed_lo, p.deed_area_sqm, p.survey_area_sqm, p.map_scale_denominator,
               p.boundary_description_lo, r.right_type, r.acquisition_method, r.acquired_on, r.term_end
        FROM registry.land_title t JOIN registry.land_parcel p ON p.id = t.parcel_id
        LEFT JOIN registry.land_right r ON r.title_id = t.id
        WHERE t.id = :t"""), {"t": title_id}).one()
    parties = conn.execute(text("""SELECT role, name_lo, name_en, share_pct, party_id IS NOT NULL AS is_registrant
                                   FROM registry.title_party WHERE title_id = :t ORDER BY position"""), {"t": title_id})
    verification = dict(conn.execute(text("""SELECT domain, status FROM registry.title_field_verification
                                             WHERE title_id = :t"""), {"t": title_id}).all())
    m = t._mapping
    skip = ("id", "parties", "verification", "ltd_display", "consistency_warnings")
    fields = {k: m[k] for k in a.Title.model_fields if k in m and k not in skip}
    return a.Title(id=t.id, **fields, ltd_display=display_ltd(t.ltd_number),
                   parties=[a.TitleParty(**p._mapping) for p in parties], verification=verification,
                   consistency_warnings=list(t.consistency_warnings))


def load_asset(conn: Connection, c: Caller, asset_id: uuid.UUID) -> a.AssetDetail:
    parties = my_parties(conn, c.account.id)
    r = _summary_rows(conn, [asset_id], parties)[0]
    summary = _summary(r, _relationships(conn, [asset_id], parties)[asset_id])
    title_id = current_title_id(conn, asset_id)
    return a.AssetDetail(**summary.model_dump(),
                         location_source=r.location_source, village_missing_reason=r.village_missing_reason,
                         record_version=r.record_version,
                         relationships=_relationships(conn, [asset_id])[asset_id],
                         title=load_title(conn, title_id) if title_id else None)

