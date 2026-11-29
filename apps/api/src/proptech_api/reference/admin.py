"""Reference-data administration (WP-0033, FR-AUD-02): platform admins govern the administrative units.

- Correct a province, district or village (names, code; a village's location). The unit keeps its id —
  assets, addresses and market price evidence point at it — and the change lands in the permanent
  revision history (written by the database trigger, migration 0014, from the actor and reason set here).
- Add a village to a district (the NGD seed has none); retire a village (valid_to), never delete it.
- Verify or reject a unit. The person who made the latest change cannot verify it: a second
  administrator confirms names before customers rely on them. Rejected villages leave customer lists.
"""

from __future__ import annotations

import json
import uuid
from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import Connection, text

from proptech_api.identity.access import Caller, _require_admin, caller, transaction
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.reference.db import get_connection

router = APIRouter(prefix="/api/v1/admin/reference", tags=["admin-reference"])

Level = Literal["provinces", "districts", "villages"]
TABLE = {"provinces": "admin_province", "districts": "admin_district", "villages": "admin_village"}
CODE = {"provinces": "province_code", "districts": "district_code", "villages": "village_code"}
ADMIN_SOURCE = "PROPTECH-ADMIN"


class ReferencePoint(Strict):
    lon: float = Field(ge=100.0, le=107.7)          # Lao PDR bounding box (WGS 84)
    lat: float = Field(ge=13.9, le=22.5)


class ReferenceCorrection(Strict):
    name_lo: str | None = Field(default=None, min_length=1, max_length=200)
    name_en: str | None = Field(default=None, min_length=1, max_length=200)
    code: str | None = Field(default=None, min_length=1, max_length=40)
    location: ReferencePoint | None = None                    # villages only
    reason: str = Field(min_length=3, max_length=1000)

    @model_validator(mode="after")
    def _something(self) -> "ReferenceCorrection":
        if self.name_lo is None and self.name_en is None and self.code is None and self.location is None:
            raise ValueError("change at least one field")
        return self


class VillageIn(Strict):
    name_lo: str = Field(min_length=1, max_length=200)
    name_en: str | None = Field(default=None, min_length=1, max_length=200)
    code: str | None = Field(default=None, min_length=1, max_length=40)
    location: ReferencePoint | None = None
    reason: str = Field(min_length=3, max_length=1000)


class VillageRetireIn(Strict):
    valid_to: date
    reason: str = Field(min_length=3, max_length=1000)


class ReferenceVerificationIn(Strict):
    status: Literal["VERIFIED", "REJECTED"]
    reason: str = Field(min_length=3, max_length=1000)


class ReferenceRevision(BaseModel):
    record_version: int
    action: str
    before: dict | None
    after: dict
    reason: str
    changed_by_name_lo: str | None
    changed_by_me: bool
    changed_at: datetime


class ReferenceUnitState(BaseModel):
    id: uuid.UUID
    level: Level
    code: str | None
    name_lo: str | None
    name_en: str | None
    verification_status: str
    valid_from: date
    valid_to: date | None
    source_id: str
    record_version: int
    last_changed_by_me: bool                          # the UI hides "verify" from the author of the latest change


def _governed(conn: Connection, c: Caller, action: str, reason: str) -> None:
    """Who and why, for this transaction only: the trigger refuses governed changes without them."""
    conn.execute(text("""SELECT set_config('proptech.actor', :a, true), set_config('proptech.reason', :r, true),
                                set_config('proptech.action', :x, true)"""),
                 {"a": str(c.account.id), "r": reason, "x": action})


def _ungoverned(conn: Connection) -> None:
    conn.execute(text("""SELECT set_config('proptech.actor', '', true), set_config('proptech.reason', '', true),
                                set_config('proptech.action', '', true)"""))


def _last_author(conn: Connection, level: Level, unit_id: uuid.UUID) -> uuid.UUID | None:
    return conn.execute(text("""SELECT changed_by_account FROM reference.admin_unit_revision
                                WHERE unit_level = :l AND unit_id = :u AND action IN ('CREATED', 'CORRECTED')
                                ORDER BY record_version DESC LIMIT 1"""),
                        {"l": level.rstrip("s"), "u": unit_id}).scalar()


def _state(conn: Connection, c: Caller, level: Level, unit_id: uuid.UUID, lock: bool = False) -> ReferenceUnitState:
    row = conn.execute(text(f"""
        SELECT id, {CODE[level]} AS code, name_lo, name_en, verification_status, valid_from, valid_to, source_id,
               record_version
        FROM reference.{TABLE[level]} WHERE id = :u {"FOR UPDATE" if lock else ""}
    """), {"u": unit_id}).first()
    if row is None:
        raise HTTPException(status_code=404, detail=f"{level.rstrip('s')} not found")
    return ReferenceUnitState(**row._mapping, level=level, last_changed_by_me=_last_author(conn, level, unit_id) == c.account.id)


@router.get("/{level}/{unit_id}", response_model=ReferenceUnitState)
def get_unit(level: Level, unit_id: uuid.UUID, c: Caller = Depends(caller),
             conn: Connection = Depends(get_connection)) -> ReferenceUnitState:
    _require_admin(c)
    return _state(conn, c, level, unit_id)


@router.get("/{level}/{unit_id}/revisions", response_model=list[ReferenceRevision])
def revisions(level: Level, unit_id: uuid.UUID, c: Caller = Depends(caller),
              conn: Connection = Depends(get_connection)) -> list[ReferenceRevision]:
    _require_admin(c)
    _state(conn, c, level, unit_id)
    rows = conn.execute(text("""
        SELECT r.record_version, r.action, r.before, r.after, r.reason, r.changed_at, p.name_lo AS changed_by_name_lo,
               r.changed_by_account = :me AS changed_by_me
        FROM reference.admin_unit_revision r LEFT JOIN customer.person p ON p.account_id = r.changed_by_account
        WHERE r.unit_level = :l AND r.unit_id = :u ORDER BY r.record_version
    """), {"l": level.rstrip("s"), "u": unit_id, "me": c.account.id})
    return [ReferenceRevision(**r._mapping) for r in rows]


@router.patch("/{level}/{unit_id}", response_model=ReferenceUnitState)
def correct(level: Level, unit_id: uuid.UUID, body: ReferenceCorrection, c: Caller = Depends(caller),
            conn: Connection = Depends(get_connection)) -> ReferenceUnitState:
    _require_admin(c)
    if body.location is not None and level != "villages":
        raise HTTPException(status_code=422, detail={"code": "LOCATION_VILLAGES_ONLY",
                                                     "detail": "only a village has a point location"})
    with transaction(conn):
        unit = _state(conn, c, level, unit_id, lock=True)
        if unit.valid_to is not None:
            raise HTTPException(status_code=409, detail={"code": "UNIT_RETIRED", "detail": "this unit is no longer current"})
        _governed(conn, c, "CORRECTED", body.reason)
        conn.execute(text(f"""
            UPDATE reference.{TABLE[level]} SET
                name_lo = coalesce(:lo, name_lo), name_en = coalesce(:en, name_en), {CODE[level]} = coalesce(:code, {CODE[level]}),
                {"location = CASE WHEN CAST(:lon AS float8) IS NULL THEN location ELSE ST_SetSRID(ST_MakePoint(:lon, :lat), 4326) END,"
                 if level == "villages" else ""}
                verification_status = 'UNVERIFIED',          -- a corrected unit is confirmed again by a second admin
                record_version = record_version + 1
            WHERE id = :u
        """), {"lo": body.name_lo, "en": body.name_en, "code": body.code, "u": unit_id,
               "lon": body.location.lon if body.location else None, "lat": body.location.lat if body.location else None})
        _ungoverned(conn)
        c.audit(conn, "REFERENCE_UNIT_CORRECTED", TABLE[level], unit_id,
                after=body.model_dump(exclude={"reason"}, exclude_none=True), reason=body.reason)
    return _state(conn, c, level, unit_id)


VillageState = Literal["all", "current", "rejected", "retired"]
_STATE_FILTER = {
    "all": "TRUE",
    "current": "v.valid_to IS NULL AND v.verification_status <> 'REJECTED'",   # what customers see
    "rejected": "v.valid_to IS NULL AND v.verification_status = 'REJECTED'",
    "retired": "v.valid_to IS NOT NULL",
}


@router.get("/districts/{district_id}/villages", response_model=list[ReferenceUnitState])
def list_district_villages(district_id: uuid.UUID, state: VillageState = "all", c: Caller = Depends(caller),
                           conn: Connection = Depends(get_connection)) -> list[ReferenceUnitState]:
    """Every village of a district for administrators, including the rejected and retired ones customers no
    longer see (WP-0035). A rejected village can be corrected (back to UNVERIFIED) or verified by another
    administrator; a retired one is read-only and keeps its history."""
    _require_admin(c)
    _state(conn, c, "districts", district_id)
    rows = conn.execute(text(f"""
        SELECT v.id, v.village_code AS code, v.name_lo, v.name_en, v.verification_status, v.valid_from, v.valid_to,
               v.source_id, v.record_version, coalesce(last.changed_by_account = :me, false) AS last_changed_by_me
        FROM reference.admin_village v
        LEFT JOIN LATERAL (
            SELECT r.changed_by_account FROM reference.admin_unit_revision r
            WHERE r.unit_level = 'village' AND r.unit_id = v.id AND r.action IN ('CREATED', 'CORRECTED')
            ORDER BY r.record_version DESC LIMIT 1
        ) last ON TRUE
        WHERE v.district_id = :d AND {_STATE_FILTER[state]}
        ORDER BY coalesce(v.name_en, v.name_lo), v.id
        LIMIT 1000
    """), {"d": district_id, "me": c.account.id})
    return [ReferenceUnitState(**r._mapping, level="villages") for r in rows]


class VillageSearchHit(ReferenceUnitState):
    district_id: uuid.UUID
    district_name_lo: str | None
    district_name_en: str | None
    province_id: uuid.UUID
    province_name_lo: str | None
    province_name_en: str | None


def _like(q: str) -> str:
    """Escape LIKE wildcards so a search for '50%' or 'a_b' matches those characters literally."""
    return q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


@router.get("/villages", response_model=list[VillageSearchHit])
def search_villages(q: str = Query(min_length=2, max_length=100, description="Lao or English name, or code"),
                    state: VillageState = "all", c: Caller = Depends(caller),
                    conn: Connection = Depends(get_connection)) -> list[VillageSearchHit]:
    """Find a village by name or code in every district (WP-0036), including rejected and retired ones, with
    its district and province, so an administrator can act on it without knowing where it is filed.
    Exact matches first, then prefix, then anywhere in the name (ranked without the "ບ້ານ"/"Ban" prefix);
    at most 50."""
    _require_admin(c)
    term = " ".join(q.split())                       # collapse runs of spaces typed between Lao words
    if len(term) < 2:
        raise HTTPException(status_code=422, detail="search needs at least two characters")
    rows = conn.execute(text(f"""
        SELECT v.id, v.village_code AS code, v.name_lo, v.name_en, v.verification_status, v.valid_from, v.valid_to,
               v.source_id, v.record_version, coalesce(last.changed_by_account = :me, false) AS last_changed_by_me,
               d.id AS district_id, d.name_lo AS district_name_lo, d.name_en AS district_name_en,
               p.id AS province_id, p.name_lo AS province_name_lo, p.name_en AS province_name_en
        FROM reference.admin_village v
        JOIN reference.admin_district d ON d.id = v.district_id
        JOIN reference.admin_province p ON p.id = d.province_id
        LEFT JOIN LATERAL (
            SELECT r.changed_by_account FROM reference.admin_unit_revision r
            WHERE r.unit_level = 'village' AND r.unit_id = v.id AND r.action IN ('CREATED', 'CORRECTED')
            ORDER BY r.record_version DESC LIMIT 1
        ) last ON TRUE
        -- Rank on the name without the customary "ບ້ານ" / "Ban" prefix, so "ໂພນສະຫວັນ" is an exact match
        -- for "ບ້ານ ໂພນສະຫວັນ" (the stored name is unchanged).
        CROSS JOIN LATERAL (SELECT regexp_replace(coalesce(v.name_lo, ''), '^ບ້ານ\\s*', '') AS lo,
                                   regexp_replace(coalesce(v.name_en, ''), '^ban\\s+', '', 'i') AS en) core
        WHERE ({_STATE_FILTER[state]})
          AND (v.name_lo LIKE '%' || :like || '%' ESCAPE '\\' OR v.name_en ILIKE '%' || :like || '%' ESCAPE '\\'
               OR v.village_code = :term)
        ORDER BY CASE WHEN core.lo = :term OR lower(core.en) = lower(:term) OR v.village_code = :term THEN 0
                      WHEN core.lo LIKE :like || '%' ESCAPE '\\' OR core.en ILIKE :like || '%' ESCAPE '\\' THEN 1
                      ELSE 2 END,
                 coalesce(v.name_en, v.name_lo), v.id
        LIMIT 50
    """), {"like": _like(term), "term": term, "me": c.account.id})
    return [VillageSearchHit(**r._mapping, level="villages") for r in rows]


@router.post("/districts/{district_id}/villages", response_model=ReferenceUnitState, status_code=201)
def add_village(district_id: uuid.UUID, body: VillageIn, c: Caller = Depends(caller),
                conn: Connection = Depends(get_connection)) -> ReferenceUnitState:
    _require_admin(c)
    with transaction(conn):
        district = _state(conn, c, "districts", district_id)
        if district.valid_to is not None:
            raise HTTPException(status_code=409, detail={"code": "UNIT_RETIRED", "detail": "this district is no longer current"})
        clash = conn.execute(text("""SELECT 1 FROM reference.admin_village WHERE district_id = :d AND valid_to IS NULL
                                     AND verification_status <> 'REJECTED' AND name_lo = :lo"""),
                             {"d": district_id, "lo": body.name_lo}).first()
        if clash:
            raise HTTPException(status_code=409, detail={"code": "VILLAGE_EXISTS",
                                                         "detail": "this district already has a current village of that name"})
        village_id = uuid.uuid4()
        conn.execute(text("""
            INSERT INTO reference.admin_village (id, district_id, village_code, name_lo, name_en, location, valid_from,
                                                 source_id, source_version, source_feature_id, verification_status)
            VALUES (:id, :d, :code, :lo, :en,
                    CASE WHEN CAST(:lon AS float8) IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint(:lon, :lat), 4326) END,
                    current_date, :src, 'admin', :fid, 'UNVERIFIED')
        """), {"id": village_id, "d": district_id, "code": body.code, "lo": body.name_lo, "en": body.name_en,
               "lon": body.location.lon if body.location else None, "lat": body.location.lat if body.location else None,
               "src": ADMIN_SOURCE, "fid": f"admin-{village_id}"})
        after = body.model_dump(exclude={"reason"}, exclude_none=True) | {"district_id": str(district_id)}
        conn.execute(text("""INSERT INTO reference.admin_unit_revision
                                 (unit_level, unit_id, record_version, action, before, after, reason, changed_by_account)
                             VALUES ('village', :u, 1, 'CREATED', NULL, CAST(:after AS jsonb), :why, :me)"""),
                     {"u": village_id, "after": _json(after), "why": body.reason, "me": c.account.id})
        c.audit(conn, "REFERENCE_VILLAGE_CREATED", "admin_village", village_id, after=after, reason=body.reason)
    return _state(conn, c, "villages", village_id)


@router.post("/villages/{village_id}/retire", response_model=ReferenceUnitState)
def retire(village_id: uuid.UUID, body: VillageRetireIn, c: Caller = Depends(caller),
           conn: Connection = Depends(get_connection)) -> ReferenceUnitState:
    _require_admin(c)
    with transaction(conn):
        unit = _state(conn, c, "villages", village_id, lock=True)
        if unit.valid_to is not None:
            raise HTTPException(status_code=409, detail={"code": "UNIT_RETIRED", "detail": "this village is already retired"})
        if body.valid_to <= unit.valid_from:
            raise HTTPException(status_code=422, detail={"code": "RETIRE_BEFORE_START",
                                                         "detail": "a village cannot end before it began"})
        _governed(conn, c, "RETIRED", body.reason)
        conn.execute(text("""UPDATE reference.admin_village SET valid_to = :t, record_version = record_version + 1
                             WHERE id = :u"""), {"t": body.valid_to, "u": village_id})
        _ungoverned(conn)
        c.audit(conn, "REFERENCE_VILLAGE_RETIRED", "admin_village", village_id,
                after={"valid_to": body.valid_to.isoformat()}, reason=body.reason)
    return _state(conn, c, "villages", village_id)


@router.post("/{level}/{unit_id}/verification", response_model=ReferenceUnitState)
def verify(level: Level, unit_id: uuid.UUID, body: ReferenceVerificationIn, c: Caller = Depends(caller),
           conn: Connection = Depends(get_connection)) -> ReferenceUnitState:
    _require_admin(c)
    with transaction(conn):
        unit = _state(conn, c, level, unit_id, lock=True)
        if unit.last_changed_by_me:
            raise HTTPException(status_code=403, detail={"code": "MAKER_CHECKER",
                                                         "detail": "a different administrator must verify your change"})
        if unit.valid_to is not None:
            raise HTTPException(status_code=409, detail={"code": "UNIT_RETIRED", "detail": "this unit is no longer current"})
        if unit.verification_status == body.status:
            raise HTTPException(status_code=409, detail={"code": "ALREADY_DECIDED", "detail": f"this unit is {body.status}"})
        _governed(conn, c, body.status, body.reason)
        conn.execute(text(f"""UPDATE reference.{TABLE[level]} SET verification_status = :s, record_version = record_version + 1
                              WHERE id = :u"""), {"s": body.status, "u": unit_id})
        _ungoverned(conn)
        c.audit(conn, f"REFERENCE_UNIT_{body.status}", TABLE[level], unit_id,
                before={"verification_status": unit.verification_status}, after={"verification_status": body.status},
                reason=body.reason)
    return _state(conn, c, level, unit_id)


def _json(d: dict) -> str:
    return json.dumps(d, ensure_ascii=False)
