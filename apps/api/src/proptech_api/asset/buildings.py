"""Buildings on an asset (WP-0062 slice 5, BPP-DEV-001 PROP-02).

A related party adds, edits and removes the buildings of a LAND_AND_BUILDING or CONDO asset.
Unknown measurements stay null; removal sets status REMOVED so the history stays readable. Every
write is audited, refused on an archived asset, and an edit or removal names the building's
record_version in If-Match.
"""

from __future__ import annotations

import json
import uuid
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import Connection, text

from proptech_api.asset.router import _require_asset, etag, require_active, require_version
from proptech_api.asset.schemas import AssetLifecycleIn
from proptech_api.identity.access import Caller, caller, transaction
from proptech_api.shared_kernel import idempotency as idem
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.reference.db import get_connection

router = APIRouter(prefix="/api/v1", tags=["assets"])

BuildingType = Literal["HOUSE", "SHOPHOUSE", "APARTMENT", "OFFICE", "WAREHOUSE", "FACTORY", "OUTBUILDING", "OTHER"]
Condition = Literal["NEW", "GOOD", "FAIR", "POOR", "DERELICT"]
FIELDS = ("building_type", "name", "construction_year", "renovation_year", "floor_count", "gross_floor_area_sqm",
          "usable_area_sqm", "footprint_area_sqm", "completion_percent", "condition")
WITH_BUILDINGS = ("LAND_AND_BUILDING", "CONDO")
NOT_FOUND = HTTPException(status_code=404, detail="building not found")


class BuildingIn(Strict):
    """Null is unknown, never zero."""
    building_type: BuildingType
    name: str | None = Field(default=None, max_length=120)
    construction_year: int | None = Field(default=None, ge=1900, le=2100)
    renovation_year: int | None = Field(default=None, ge=1900, le=2100)
    floor_count: int | None = Field(default=None, ge=1, le=200)
    gross_floor_area_sqm: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    usable_area_sqm: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    footprint_area_sqm: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    completion_percent: Decimal | None = Field(default=None, ge=0, le=100, max_digits=5, decimal_places=2)
    condition: Condition | None = None

    @model_validator(mode="after")
    def _consistent(self) -> BuildingIn:
        if self.renovation_year and self.construction_year and self.renovation_year < self.construction_year:
            raise ValueError("renovation_year cannot be before construction_year")
        if self.usable_area_sqm and self.gross_floor_area_sqm and self.usable_area_sqm > self.gross_floor_area_sqm:
            raise ValueError("usable_area_sqm cannot exceed gross_floor_area_sqm")
        return self


class Building(BaseModel):
    id: uuid.UUID
    building_type: str
    name: str | None
    construction_year: int | None
    renovation_year: int | None
    floor_count: int | None
    gross_floor_area_sqm: Decimal | None
    usable_area_sqm: Decimal | None
    footprint_area_sqm: Decimal | None
    completion_percent: Decimal | None
    condition: str | None
    status: str
    record_version: int


COLUMNS = "id, " + ", ".join(FIELDS) + ", status, record_version"
WRITES = {409: {"description": "ASSET_ARCHIVED"}, 412: {"description": "ASSET_VERSION_CONFLICT: If-Match is stale"},
          422: {"description": "ASSET_TYPE_HAS_NO_BUILDINGS, or invalid values"},
          428: {"description": "ASSET_VERSION_REQUIRED: If-Match is missing"}}


def _snapshot(b: BuildingIn | Building) -> dict:
    return {k: v for k, v in json.loads(b.model_dump_json()).items() if k in FIELDS}


def _locked(conn: Connection, asset_id: uuid.UUID, building_id: uuid.UUID) -> Building:
    row = conn.execute(text(f"""SELECT {COLUMNS} FROM asset.building WHERE id = :b AND asset_id = :a
                                AND status = 'ACTIVE' FOR UPDATE"""), {"b": building_id, "a": asset_id}).first()
    if row is None:
        raise NOT_FOUND
    return Building(**row._mapping)


@router.get("/assets/{asset_id}/buildings", response_model=list[Building])
def list_buildings(asset_id: uuid.UUID, include_removed: bool = False, c: Caller = Depends(caller),
                   conn: Connection = Depends(get_connection)):
    """The asset's buildings, oldest first; removed ones only when asked for."""
    _require_asset(conn, c, asset_id)
    rows = conn.execute(text(f"""SELECT {COLUMNS} FROM asset.building WHERE asset_id = :a
                                 AND (:all OR status = 'ACTIVE') ORDER BY created_at, id"""),
                        {"a": asset_id, "all": include_removed})
    return [Building(**r._mapping) for r in rows]


@router.post("/assets/{asset_id}/buildings", response_model=Building, status_code=201,
             responses={**WRITES, 409: {"description": "ASSET_ARCHIVED, or IDEMPOTENCY_KEY_IN_USE"},
                        422: {"description": "ASSET_TYPE_HAS_NO_BUILDINGS, IDEMPOTENCY_KEY_REUSED, or invalid values"}})
def add_building(asset_id: uuid.UUID, body: BuildingIn, response: Response,
                 idempotency_key: idem.IdempotencyKey = None, c: Caller = Depends(caller),
                 conn: Connection = Depends(get_connection)):
    request_digest = idem.digest(asset_id, body.model_dump_json())
    with transaction(conn):
        _require_asset(conn, c, asset_id)
        if replay := idem.replayed(conn, c.account.id, idempotency_key, "add_building", request_digest):
            row = conn.execute(text(f"SELECT {COLUMNS} FROM asset.building WHERE id = :b AND asset_id = :a"),
                               {"b": replay, "a": asset_id}).one()
            building = Building(**row._mapping)
            idem.mark_replayed(response)
            response.headers["ETag"] = etag(building.record_version)
            return building
        kind = conn.execute(text("SELECT asset_type FROM asset.asset WHERE id = :a FOR UPDATE"), {"a": asset_id}).scalar()
        require_active(conn, asset_id)
        if kind not in WITH_BUILDINGS:
            raise HTTPException(status_code=422, detail={"code": "ASSET_TYPE_HAS_NO_BUILDINGS",
                                "detail": "Change the asset type to land with buildings, or a condominium, first."})
        cols = ", ".join(FIELDS)
        row = conn.execute(text(f"""INSERT INTO asset.building (asset_id, {cols}, created_by_account)
                                    VALUES (:asset, {", ".join(":" + k for k in FIELDS)}, :acct) RETURNING {COLUMNS}"""),
                           {**body.model_dump(), "asset": asset_id, "acct": c.account.id}).one()
        building = Building(**row._mapping)
        c.audit(conn, "BUILDING_ADDED", "building", building.id, before=None, after=_snapshot(body))
        idem.record(conn, c.account.id, idempotency_key, "add_building", request_digest, building.id)
    response.headers["ETag"] = etag(building.record_version)
    return building


@router.put("/assets/{asset_id}/buildings/{building_id}", response_model=Building, responses=WRITES)
def update_building(asset_id: uuid.UUID, building_id: uuid.UUID, body: BuildingIn, response: Response,
                    if_match: str | None = Header(default=None, alias="If-Match"),
                    c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    with transaction(conn):
        _require_asset(conn, c, asset_id)
        current = _locked(conn, asset_id, building_id)
        require_version(if_match, current.record_version, "building")
        require_active(conn, asset_id)
        before, after = _snapshot(current), _snapshot(body)
        # Compare values, not their JSON text: a stored 180.00 and a submitted 180 are the same area.
        if {k: getattr(current, k) for k in FIELDS} != body.model_dump():
            sets = ", ".join(f"{k} = :{k}" for k in FIELDS)
            row = conn.execute(text(f"""UPDATE asset.building SET {sets}, record_version = record_version + 1,
                                        updated_at = now() WHERE id = :b RETURNING {COLUMNS}"""),
                               {**body.model_dump(), "b": building_id}).one()
            current = Building(**row._mapping)
            c.audit(conn, "BUILDING_UPDATED", "building", building_id, before=before, after=after)
    response.headers["ETag"] = etag(current.record_version)
    return current


@router.post("/assets/{asset_id}/buildings/{building_id}/remove", response_model=Building, responses=WRITES)
def remove_building(asset_id: uuid.UUID, building_id: uuid.UUID, body: AssetLifecycleIn, response: Response,
                    if_match: str | None = Header(default=None, alias="If-Match"),
                    c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    """The building leaves the asset (demolished, recorded by mistake); its row and history stay."""
    with transaction(conn):
        _require_asset(conn, c, asset_id)
        current = _locked(conn, asset_id, building_id)
        require_version(if_match, current.record_version, "building")
        require_active(conn, asset_id)
        row = conn.execute(text(f"""UPDATE asset.building SET status = 'REMOVED', record_version = record_version + 1,
                                    updated_at = now() WHERE id = :b RETURNING {COLUMNS}"""), {"b": building_id}).one()
        c.audit(conn, "BUILDING_REMOVED", "building", building_id, before={"status": "ACTIVE"},
                after={"status": "REMOVED", "reason": body.reason})
    removed = Building(**row._mapping)
    response.headers["ETag"] = etag(removed.record_version)
    return removed
