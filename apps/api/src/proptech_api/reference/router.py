"""Reference geography API (TF-001 §8: REST, /api/v1/, OpenAPI 3.1).

Supports the two location-selection paths every asset form needs:

1. Cascading selection: province → district → (optional sub-district) → village.
2. Map pick: a tapped point resolves to its province/district/village
   (`/locate`), and POI distances + the criteria POI level (`/poi-proximity`).

Reference data is public administrative information: these GET endpoints are
unauthenticated, read-only and expose only current rows (valid_to IS NULL); villages a second
administrator rejected are left out (WP-0033).
"""

from __future__ import annotations

import json
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import Connection, text

from proptech_api.identity.router import require_principal
from proptech_api.identity.tokens import Principal
from proptech_api.reference import maps_link
from proptech_api.reference.db import get_connection
from proptech_api.valuation_engine.criteria import (
    CRITERIA_RULESET_VERSION,
    POI_RADIUS_M,
    poi_proximity_level,
)

router = APIRouter(prefix="/api/v1/reference", tags=["reference"])

# Lao PDR bounding box (with a small margin); points outside are rejected
# before any spatial query runs.
LAO_BBOX = {"min_lat": 13.8, "max_lat": 22.6, "min_lon": 100.0, "max_lon": 107.8}
NEAREST_VILLAGE_MAX_M = 3000
POI_SEARCH_MAX_M = 20000


class AdminUnit(BaseModel):
    id: uuid.UUID
    code: str | None
    name_lo: str | None
    name_en: str | None
    verification_status: str


class Village(AdminUnit):
    subdistrict_id: uuid.UUID | None
    has_boundary: bool
    # WP-0146: the village's reference point, so a picker can move the map there; never the asset's own point.
    lat: float | None = None
    lon: float | None = None


class Subdistrict(AdminUnit):
    kind: str


class LocateResult(BaseModel):
    province: AdminUnit
    district: AdminUnit
    village: AdminUnit | None
    village_match: Literal["BOUNDARY", "NEAREST_POINT", "NONE"]
    village_distance_m: float | None


class MapsLinkPoint(BaseModel):
    lat: float
    lon: float


class PoiProximity(BaseModel):
    nearest_distance_m: dict[str, int]
    level: str
    ruleset_version: str
    license_notice: str


def _point(lat: float, lon: float) -> dict[str, float]:
    if not (LAO_BBOX["min_lat"] <= lat <= LAO_BBOX["max_lat"]
            and LAO_BBOX["min_lon"] <= lon <= LAO_BBOX["max_lon"]):
        raise HTTPException(status_code=422, detail="point is outside the Lao PDR")
    return {"lat": lat, "lon": lon}


def _not_found(what: str) -> HTTPException:
    return HTTPException(status_code=404, detail=f"{what} not found")


def _unit(row) -> AdminUnit:
    return AdminUnit(id=row.id, code=row.code, name_lo=row.name_lo, name_en=row.name_en,
                     verification_status=row.verification_status)


@router.get("/provinces", response_model=list[AdminUnit])
def list_provinces(conn: Connection = Depends(get_connection)) -> list[AdminUnit]:
    rows = conn.execute(text("""
        SELECT id, province_code AS code, name_lo, name_en, verification_status
        FROM reference.admin_province WHERE valid_to IS NULL
        ORDER BY province_code NULLS LAST, name_en
    """))
    return [_unit(r) for r in rows]


@router.get("/provinces/{province_id}/districts", response_model=list[AdminUnit])
def list_districts(province_id: uuid.UUID, conn: Connection = Depends(get_connection)) -> list[AdminUnit]:
    if not conn.execute(text("""SELECT 1 FROM reference.admin_province
                                WHERE id = :id AND valid_to IS NULL"""), {"id": province_id}).first():
        raise _not_found("province")
    rows = conn.execute(text("""
        SELECT id, district_code AS code, name_lo, name_en, verification_status
        FROM reference.admin_district WHERE province_id = :id AND valid_to IS NULL
        ORDER BY name_en, id
    """), {"id": province_id})
    return [_unit(r) for r in rows]


def _require_district(conn: Connection, district_id: uuid.UUID) -> None:
    if not conn.execute(text("""SELECT 1 FROM reference.admin_district
                                WHERE id = :id AND valid_to IS NULL"""), {"id": district_id}).first():
        raise _not_found("district")


@router.get("/districts/{district_id}/subdistricts", response_model=list[Subdistrict])
def list_subdistricts(district_id: uuid.UUID, conn: Connection = Depends(get_connection)) -> list[Subdistrict]:
    _require_district(conn, district_id)
    rows = conn.execute(text("""
        SELECT id, subdistrict_code AS code, name_lo, name_en, verification_status, kind
        FROM reference.admin_subdistrict WHERE district_id = :id AND valid_to IS NULL
        ORDER BY coalesce(name_en, name_lo), id
    """), {"id": district_id})
    return [Subdistrict(**_unit(r).model_dump(), kind=r.kind) for r in rows]


@router.get("/districts/{district_id}/villages", response_model=list[Village])
def list_villages(
    district_id: uuid.UUID,
    subdistrict_id: uuid.UUID | None = None,
    q: str | None = Query(default=None, min_length=1, max_length=100,
                          description="Case-insensitive name filter (Lao or English)"),
    conn: Connection = Depends(get_connection),
) -> list[Village]:
    _require_district(conn, district_id)
    rows = conn.execute(text("""
        SELECT id, village_code AS code, name_lo, name_en, verification_status,
               subdistrict_id, boundary IS NOT NULL AS has_boundary,
               ST_Y(location) AS lat, ST_X(location) AS lon
        FROM reference.admin_village
        WHERE district_id = :id AND valid_to IS NULL AND verification_status <> 'REJECTED'
          AND (CAST(:sub AS uuid) IS NULL OR subdistrict_id = CAST(:sub AS uuid))
          AND (CAST(:q AS text) IS NULL
               OR name_en ILIKE '%' || CAST(:q AS text) || '%'
               OR name_lo LIKE '%' || CAST(:q AS text) || '%')
        ORDER BY coalesce(name_en, name_lo), id
        LIMIT 500
    """), {"id": district_id, "sub": subdistrict_id, "q": q})
    return [Village(**_unit(r).model_dump(), subdistrict_id=r.subdistrict_id,
                    has_boundary=r.has_boundary, lat=r.lat, lon=r.lon) for r in rows]


_BOUNDARY_TABLES = {
    "provinces": "admin_province",
    "districts": "admin_district",
    "villages": "admin_village",
}


@router.get("/{level}/{unit_id}/boundary")
def boundary(
    level: Literal["provinces", "districts", "villages"],
    unit_id: uuid.UUID,
    tolerance: float = Query(default=0.001, ge=0, le=0.05,
                             description="Simplification tolerance in degrees for map display"),
    conn: Connection = Depends(get_connection),
) -> dict:
    """GeoJSON Feature for map display (MapLibre). Simplified — never use for measurement."""
    table = _BOUNDARY_TABLES[level]
    row = conn.execute(text(f"""
        SELECT name_en, name_lo,
               ST_AsGeoJSON(ST_Multi(ST_SimplifyPreserveTopology(boundary, :tol)), 6) AS geom
        FROM reference.{table}
        WHERE id = :id AND valid_to IS NULL AND boundary IS NOT NULL
    """), {"id": unit_id, "tol": tolerance}).first()
    if row is None:
        raise _not_found("boundary")
    return {"type": "Feature", "id": str(unit_id),
            "properties": {"name_en": row.name_en, "name_lo": row.name_lo},
            "geometry": json.loads(row.geom)}


@router.get("/boundaries")
def boundaries(
    level: Literal["provinces", "districts"],
    province_id: uuid.UUID | None = None,
    tolerance: float = Query(default=0.005, ge=0, le=0.05),
    conn: Connection = Depends(get_connection),
) -> dict:
    """GeoJSON FeatureCollection of current outlines for a map layer (one request per layer).

    `districts` requires `province_id`, so a client never pulls all 148 district shapes at once.
    """
    if level == "districts" and province_id is None:
        raise HTTPException(status_code=422, detail="province_id is required for districts")
    if level == "provinces":
        sql = """SELECT id, name_en, name_lo, boundary FROM reference.admin_province
                 WHERE valid_to IS NULL AND boundary IS NOT NULL"""
    else:
        sql = """SELECT id, name_en, name_lo, boundary FROM reference.admin_district
                 WHERE valid_to IS NULL AND boundary IS NOT NULL AND province_id = :pid"""
    rows = conn.execute(text(f"""
        SELECT id, name_en, name_lo,
               ST_AsGeoJSON(ST_Multi(ST_SimplifyPreserveTopology(boundary, :tol)), 5) AS geom
        FROM ({sql}) u ORDER BY name_en, id
    """), {"tol": tolerance, "pid": province_id})
    return {"type": "FeatureCollection", "features": [
        {"type": "Feature", "id": str(r.id),
         "properties": {"id": str(r.id), "name_en": r.name_en, "name_lo": r.name_lo},
         "geometry": json.loads(r.geom)}
        for r in rows
    ]}


@router.get("/maps-link", response_model=MapsLinkPoint,
            responses={503: {"description": "MAPS_LINK_UNAVAILABLE: the short link could not be opened right now"}})
def maps_link_point(url: str = Query(min_length=10, max_length=maps_link.MAX_URL_LEN),
                    _: Principal = Depends(require_principal)) -> MapsLinkPoint:
    """Coordinates from a Google Maps link (WP-0051); short links are followed on the server.

    Signed-in only, because a short link costs an outbound request. 422 MAPS_LINK_UNREADABLE when the
    link is not a Google Maps link or has no coordinates; 503 MAPS_LINK_UNAVAILABLE when a short link
    cannot be followed. Whether the point is in Laos is /locate's job.
    """
    try:
        c = maps_link.resolve(url)
    except maps_link.MapsLinkError:
        raise HTTPException(status_code=422, detail={
            "code": "MAPS_LINK_UNREADABLE",
            "detail": "This is not a Google Maps link with a position. Copy the coordinates instead."}) from None
    except maps_link.MapsLinkUnavailable:
        raise HTTPException(status_code=503, detail={
            "code": "MAPS_LINK_UNAVAILABLE",
            "detail": "The short link could not be opened right now. Try again, or copy the coordinates."}) from None
    return MapsLinkPoint(lat=c.lat, lon=c.lon)


@router.get("/locate", response_model=LocateResult)
def locate(lat: float, lon: float, conn: Connection = Depends(get_connection)) -> LocateResult:
    params = _point(lat, lon)
    hit = conn.execute(text("""
        SELECT d.id AS d_id, d.district_code AS d_code, d.name_lo AS d_lo, d.name_en AS d_en,
               d.verification_status AS d_vs,
               p.id AS p_id, p.province_code AS p_code, p.name_lo AS p_lo, p.name_en AS p_en,
               p.verification_status AS p_vs
        FROM reference.admin_district d
        JOIN reference.admin_province p ON p.id = d.province_id AND p.valid_to IS NULL
        WHERE d.valid_to IS NULL
          AND ST_Covers(d.boundary, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326))
        ORDER BY d.id LIMIT 1
    """), params).first()
    if hit is None:
        raise HTTPException(status_code=404, detail="point is not inside a known Lao district")
    province = AdminUnit(id=hit.p_id, code=hit.p_code, name_lo=hit.p_lo, name_en=hit.p_en,
                         verification_status=hit.p_vs)
    district = AdminUnit(id=hit.d_id, code=hit.d_code, name_lo=hit.d_lo, name_en=hit.d_en,
                         verification_status=hit.d_vs)
    village = conn.execute(text("""
        SELECT id, village_code AS code, name_lo, name_en, verification_status,
               (boundary IS NOT NULL
                AND ST_Covers(boundary, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326))) AS inside,
               ST_Distance(location::geography,
                           ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography) AS dist
        FROM reference.admin_village
        WHERE district_id = :d AND valid_to IS NULL AND location IS NOT NULL AND verification_status <> 'REJECTED'
        ORDER BY inside DESC, dist, id LIMIT 1
    """), {**params, "d": hit.d_id}).first()
    if village is not None and village.inside:
        return LocateResult(province=province, district=district, village=_unit(village),
                            village_match="BOUNDARY", village_distance_m=0.0)
    if village is not None and village.dist <= NEAREST_VILLAGE_MAX_M:
        return LocateResult(province=province, district=district, village=_unit(village),
                            village_match="NEAREST_POINT",
                            village_distance_m=round(float(village.dist), 1))
    return LocateResult(province=province, district=district, village=None,
                        village_match="NONE", village_distance_m=None)


@router.get("/poi-proximity", response_model=PoiProximity)
def poi_proximity(lat: float, lon: float, conn: Connection = Depends(get_connection)) -> PoiProximity:
    """Nearest distance per POI category (metres, straight line) → criteria POI level (FR-VAL-08)."""
    params = {**_point(lat, lon), "max": POI_SEARCH_MAX_M}
    rows = conn.execute(text("""
        SELECT category, min(ST_Distance(location::geography, pt)) AS dist
        FROM reference.poi, (SELECT ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography AS pt) q
        WHERE valid_to IS NULL AND ST_DWithin(location::geography, pt, :max)
        GROUP BY category
    """), params)
    distances = {r.category: int(round(r.dist)) for r in rows}
    road = conn.execute(text("""
        SELECT min(ST_Distance(geom::geography, pt)) AS dist
        FROM reference.main_road, (SELECT ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography AS pt) q
        WHERE valid_to IS NULL AND ST_DWithin(geom::geography, pt, :max)
    """), params).first()
    if road is not None and road.dist is not None:
        distances["MAIN_ROAD"] = int(round(road.dist))
    distances = {k: v for k, v in sorted(distances.items()) if k in POI_RADIUS_M}
    return PoiProximity(
        nearest_distance_m=distances,
        level=poi_proximity_level(distances),
        ruleset_version=CRITERIA_RULESET_VERSION,
        license_notice="POI and road data © OpenStreetMap contributors, ODbL 1.0",
    )
