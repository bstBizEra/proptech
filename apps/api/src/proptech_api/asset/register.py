"""Staff asset register (WP-0122, slice S5 of docs/design/backoffice/plan.md; API audit 4.2, 4.3, BA-02, BA-06).

GET /admin/assets lists every asset in one set-based query, filtered and sorted on the server and paged by an
opaque keyset cursor. Rows carry no person names, LTD numbers or coordinates (BA-06): code, place, type, lifecycle
and a derived title-verification state. GET /admin/assets/{id} is the record view; it names the related parties,
so each read is audited (ASSET_RECORD_VIEWED). Both are read-only; decisions stay on their own routes. An asset the
admin is related to is flagged `conflicted`, never hidden, so the UI can withhold decisions.
"""

from __future__ import annotations

import base64
import binascii
import json
import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import Connection, text

from proptech_api.asset.admin import _conflicted_assets
from proptech_api.asset.domain import display_ltd
from proptech_api.identity.access import Caller, _require_admin, caller, transaction
from proptech_api.reference.db import get_connection

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])

AssetType = Literal["LAND", "LAND_AND_BUILDING", "CONDO"]
Lifecycle = Literal["ACTIVE", "ARCHIVED"]
TitleState = Literal["NONE", "PENDING", "REVIEW_REQUIRED", "VERIFIED", "REJECTED"]
Sort = Literal["-created_at", "created_at", "asset_code"]


class Place(BaseModel):
    id: uuid.UUID
    name_lo: str | None
    name_en: str


class RegisterRow(BaseModel):
    id: uuid.UUID
    asset_code: str
    asset_type: AssetType
    status: Lifecycle
    province: Place
    district: Place
    title_verification: TitleState
    created_at: datetime
    conflicted: bool


class RegisterPage(BaseModel):
    items: list[RegisterRow]
    next_cursor: str | None


class RecordParty(BaseModel):
    role: str
    status: str
    party_name_lo: str | None
    created_at: datetime


class AssetRecord(RegisterRow):
    nickname: str | None
    village_name_lo: str | None
    title_id: uuid.UUID | None
    ltd_display: str | None
    title_fields: dict[str, str]
    parties: list[RecordParty]


# The worst field status of the asset's current primary title; NONE when it has no title (audit 4.2).
_BASE = """
    SELECT x.id, x.asset_code, x.asset_type, x.status, x.created_at, x.nickname,
           p.id AS p_id, p.name_lo AS p_lo, p.name_en AS p_en, d.id AS d_id, d.name_lo AS d_lo, d.name_en AS d_en,
           v.name_lo AS village_name_lo, tv.title_id, tv.ltd_number, COALESCE(tv.state, 'NONE') AS title_verification
    FROM asset.asset x
    JOIN reference.admin_province p ON p.id = x.province_id
    JOIN reference.admin_district d ON d.id = x.district_id
    LEFT JOIN reference.admin_village v ON v.id = x.village_id
    LEFT JOIN LATERAL (
        SELECT t.id AS title_id, t.ltd_number,
               CASE WHEN bool_or(f.status = 'REJECTED') THEN 'REJECTED'
                    WHEN bool_or(f.status = 'REVIEW_REQUIRED') THEN 'REVIEW_REQUIRED'
                    WHEN bool_or(f.status IN ('UNVERIFIED', 'EXTRACTED')) THEN 'PENDING'
                    ELSE 'VERIFIED' END AS state
        FROM asset.asset_parcel ap
        JOIN registry.land_title t ON t.parcel_id = ap.parcel_id AND t.record_status = 'CURRENT'
        LEFT JOIN registry.title_field_verification f ON f.title_id = t.id
        WHERE ap.asset_id = x.id AND ap.relationship = 'PRIMARY' AND ap.effective_to IS NULL
        GROUP BY t.id
    ) tv ON true
"""

_ORDER = {"-created_at": "x.created_at DESC, x.id DESC", "created_at": "x.created_at ASC, x.id ASC",
          "asset_code": "x.asset_code ASC"}
_AFTER = {"-created_at": "(x.created_at, x.id) < (:c_v, :c_id)", "created_at": "(x.created_at, x.id) > (:c_v, :c_id)",
          "asset_code": "x.asset_code > :c_v"}


def _encode(sort: str, row) -> str:
    value = row.asset_code if sort == "asset_code" else row.created_at.isoformat()
    return base64.urlsafe_b64encode(json.dumps({"s": sort, "v": value, "id": str(row.id)}).encode()).decode()


def _decode(sort: str, cursor: str) -> dict:
    """A cursor is only valid for the sort it was made with; anything else is a client error, never a silent restart."""
    try:
        c = json.loads(base64.urlsafe_b64decode(cursor.encode()))
        if c["s"] != sort:
            raise ValueError("cursor from another sort")
        return {"c_v": c["v"] if sort == "asset_code" else datetime.fromisoformat(c["v"]), "c_id": uuid.UUID(c["id"])}
    except (ValueError, KeyError, TypeError, binascii.Error, json.JSONDecodeError):
        raise HTTPException(status_code=422, detail={"code": "BAD_CURSOR", "message": "cursor is not valid for this list"})


def _place(row, prefix: str) -> Place:
    return Place(id=row._mapping[f"{prefix}_id"], name_lo=row._mapping[f"{prefix}_lo"], name_en=row._mapping[f"{prefix}_en"])


def _row(row, conflicted: set[uuid.UUID]) -> dict:
    return {"id": row.id, "asset_code": row.asset_code, "asset_type": row.asset_type, "status": row.status,
            "province": _place(row, "p"), "district": _place(row, "d"), "title_verification": row.title_verification,
            "created_at": row.created_at, "conflicted": row.id in conflicted}


@router.get("/assets", response_model=RegisterPage)
def list_assets(province_id: uuid.UUID | None = None, district_id: uuid.UUID | None = None,
                asset_type: AssetType | None = None, status: Lifecycle | None = None,
                title_verification: TitleState | None = None, sort: Sort = "-created_at",
                cursor: str | None = Query(default=None, max_length=512), limit: int = Query(default=50, ge=1, le=100),
                c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> RegisterPage:
    _require_admin(c)
    where, params = [], {"limit": limit + 1}
    for column, value in (("x.province_id", province_id), ("x.district_id", district_id),
                          ("x.asset_type", asset_type), ("x.status", status)):
        if value is not None:
            name = column.split(".")[1]
            where.append(f"{column} = :{name}")
            params[name] = value
    if title_verification is not None:
        where.append("COALESCE(tv.state, 'NONE') = :tv")
        params["tv"] = title_verification
    if cursor:
        where.append(_AFTER[sort])
        params.update(_decode(sort, cursor))
    sql = _BASE + (" WHERE " + " AND ".join(where) if where else "") + f" ORDER BY {_ORDER[sort]} LIMIT :limit"
    rows = conn.execute(text(sql), params).all()
    conflicted = _conflicted_assets(conn, c)
    page = rows[:limit]
    return RegisterPage(items=[RegisterRow(**_row(r, conflicted)) for r in page],
                        next_cursor=_encode(sort, page[-1]) if len(rows) > limit else None)


@router.get("/assets/{asset_id}", response_model=AssetRecord, responses={404: {"description": "Asset not found"}})
def asset_record(asset_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> AssetRecord:
    _require_admin(c)
    with transaction(conn):
        row = conn.execute(text(_BASE + " WHERE x.id = :a"), {"a": asset_id}).first()
        if row is None:
            raise HTTPException(status_code=404, detail="asset not found")
        fields = {} if row.title_id is None else dict(conn.execute(text(
            "SELECT domain, status FROM registry.title_field_verification WHERE title_id = :t ORDER BY domain"),
            {"t": row.title_id}).all())
        parties = conn.execute(text("""
            SELECT r.role, r.status, COALESCE(pe.name_lo, o.legal_name_lo) AS party_name_lo, r.created_at
            FROM asset.party_relationship r
            LEFT JOIN customer.person pe ON pe.party_id = r.party_id
            LEFT JOIN customer.organization o ON o.party_id = r.party_id
            WHERE r.asset_id = :a ORDER BY r.created_at
        """), {"a": asset_id}).all()
        # Names of the people behind an asset are personal data: every staff read is on the record (BA-06).
        c.audit(conn, "ASSET_RECORD_VIEWED", "asset", asset_id)
        return AssetRecord(**_row(row, _conflicted_assets(conn, c)), nickname=row.nickname,
                           village_name_lo=row.village_name_lo, title_id=row.title_id,
                           ltd_display=display_ltd(row.ltd_number) if row.ltd_number else None,
                           title_fields=fields, parties=[RecordParty(**p._mapping) for p in parties])
