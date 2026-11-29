"""Loaders for reference geography (WP-0010, S-E3-02).

All loaders are idempotent: re-running with the same source version inserts
nothing new. Rows are written UNVERIFIED unless the dataset's provenance says
otherwise; promotion to VERIFIED is a separate, audited admin decision
(FR-AUD-02), never a side effect of import.

- `load_admin_seed`: NGD provinces + districts (database/seed/geo). Province
  boundaries are derived as the union of their NGD districts, so no OSM
  geometry enters the administrative tables (RN-0002 §3).
- `import_villages`: any village GeoJSON (points or polygons); each village is
  assigned to the district that spatially contains it — never by name match.
- `import_osm`: Overpass API JSON (`out center;` / `out geom;`) → POIs + main
  roads, stored with licence ODbL-1.0 in their own tables.
"""

from __future__ import annotations

import json
from datetime import date
from typing import Any

from sqlalchemy import Connection, text

OSM_LICENSE = "ODbL-1.0"

# OSM tag → PropTech POI category. Categories mirror criteria.POI_RADIUS_M.
OSM_POI_TAGS: dict[tuple[str, str], str] = {
    ("amenity", "marketplace"): "MARKET",
    ("amenity", "school"): "SCHOOL",
    ("amenity", "college"): "SCHOOL",
    ("amenity", "university"): "SCHOOL",
    ("amenity", "hospital"): "HOSPITAL_OR_CLINIC",
    ("amenity", "clinic"): "HOSPITAL_OR_CLINIC",
    ("amenity", "doctors"): "HOSPITAL_OR_CLINIC",
    ("amenity", "bank"): "BANK",
    ("amenity", "townhall"): "GOVERNMENT_OFFICE",
    ("office", "government"): "GOVERNMENT_OFFICE",
}
OSM_ROAD_CLASSES = {"trunk": "TRUNK", "primary": "PRIMARY", "secondary": "SECONDARY"}


def load_admin_seed(
    conn: Connection, provinces: dict[str, Any], districts: dict[str, Any], valid_from: date
) -> dict[str, int]:
    source_version = f"{districts['source']} ({districts['source_year']})"
    inserted_p = 0
    for p in provinces["provinces"]:
        result = conn.execute(
            text("""
                INSERT INTO reference.admin_province
                    (iso_3166_2, province_code, name_lo, name_en, valid_from,
                     source_id, source_version, source_feature_id, verification_status)
                VALUES (:iso, :code, :lo, :en, :vf, 'PROPTECH-PROVINCE-SEED', :sv, :iso, 'UNVERIFIED')
                ON CONFLICT (iso_3166_2) WHERE valid_to IS NULL DO NOTHING
            """),
            {"iso": p["iso_3166_2"], "code": p["province_code"], "lo": p["name_lo"],
             "en": p["name_en"], "vf": valid_from, "sv": provinces["version"]},
        )
        inserted_p += result.rowcount

    inserted_d = 0
    for f in districts["features"]:
        props = f["properties"]
        result = conn.execute(
            text("""
                INSERT INTO reference.admin_district
                    (province_id, name_lo, name_en, boundary, valid_from,
                     source_id, source_version, source_feature_id, verification_status)
                SELECT p.id, :lo, :en,
                       ST_Multi(ST_CollectionExtract(ST_MakeValid(
                           ST_SetSRID(ST_GeomFromGeoJSON(:geom), 4326)), 3)),
                       :vf, 'NGD-COD-AB', :sv, :fid, 'UNVERIFIED'
                FROM reference.admin_province p
                WHERE p.iso_3166_2 = :iso AND p.valid_to IS NULL
                ON CONFLICT (source_id, source_feature_id) WHERE valid_to IS NULL DO NOTHING
            """),
            # name_lo: the official Lao name from OCHA COD-AB when the seed carries it (WP-0041); still UNVERIFIED
            # until a second administrator verifies it through the reference-data workflow (WP-0033).
            {"en": props["name_en"], "lo": props.get("name_lo"), "geom": json.dumps(f["geometry"]), "vf": valid_from,
             "sv": source_version, "fid": props["source_feature_id"], "iso": props["province_iso"]},
        )
        if result.rowcount == 0 and not _district_exists(conn, props["source_feature_id"]):
            raise ValueError(f"no current province {props['province_iso']} for {props['name_en']}")
        inserted_d += result.rowcount

    conn.execute(text("""
        UPDATE reference.admin_province p
        SET boundary = u.geom
        FROM (
            SELECT province_id,
                   ST_Multi(ST_CollectionExtract(ST_UnaryUnion(ST_Collect(boundary)), 3)) AS geom
            FROM reference.admin_district WHERE valid_to IS NULL GROUP BY province_id
        ) u
        WHERE p.id = u.province_id AND p.valid_to IS NULL
          AND (p.boundary IS NULL OR NOT ST_Equals(p.boundary, u.geom))
    """))
    return {"provinces": inserted_p, "districts": inserted_d}


def _district_exists(conn: Connection, feature_id: str) -> bool:
    return conn.execute(
        text("""SELECT 1 FROM reference.admin_district
                WHERE source_id = 'NGD-COD-AB' AND source_feature_id = :fid AND valid_to IS NULL"""),
        {"fid": feature_id},
    ).first() is not None


def import_villages(
    conn: Connection,
    collection: dict[str, Any],
    *,
    source_id: str,
    source_version: str,
    valid_from: date,
    id_property: str,
    name_lo_property: str | None = None,
    name_en_property: str | None = None,
    code_property: str | None = None,
) -> dict[str, int]:
    """Import villages; returns counts of inserted, skipped (already current) and unplaced rows."""
    counts = {"inserted": 0, "existing": 0, "unplaced": 0}
    for f in collection["features"]:
        props = f.get("properties") or {}
        geom_type = f["geometry"]["type"]
        if geom_type not in ("Point", "Polygon", "MultiPolygon"):
            raise ValueError(f"unsupported village geometry {geom_type}")
        name_lo = props.get(name_lo_property) if name_lo_property else None
        name_en = props.get(name_en_property) if name_en_property else None
        if not (name_lo or name_en):
            raise ValueError(f"village {props.get(id_property)!r} has no name")
        result = conn.execute(
            text("""
                WITH g AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON(:geom), 4326) AS geom),
                shaped AS (
                    SELECT CASE WHEN GeometryType(geom) = 'POINT' THEN geom
                                ELSE ST_PointOnSurface(geom) END AS location,
                           CASE WHEN GeometryType(geom) = 'POINT' THEN NULL
                                ELSE ST_Multi(ST_CollectionExtract(ST_MakeValid(geom), 3)) END AS boundary
                    FROM g
                ),
                d AS (
                    SELECT dist.id FROM reference.admin_district dist, shaped
                    WHERE dist.valid_to IS NULL AND ST_Covers(dist.boundary, shaped.location)
                    LIMIT 1
                )
                INSERT INTO reference.admin_village
                    (district_id, village_code, name_lo, name_en, location, boundary, valid_from,
                     source_id, source_version, source_feature_id, verification_status)
                SELECT d.id, :code, :lo, :en, shaped.location, shaped.boundary, :vf,
                       :sid, :sv, :fid, 'UNVERIFIED'
                FROM d, shaped
                ON CONFLICT (source_id, source_feature_id)
                    WHERE valid_to IS NULL AND source_feature_id IS NOT NULL DO NOTHING
                RETURNING id
            """),
            {"geom": json.dumps(f["geometry"]), "code": props.get(code_property) if code_property else None,
             "lo": name_lo, "en": name_en, "vf": valid_from, "sid": source_id, "sv": source_version,
             "fid": str(props[id_property])},
        )
        if result.first() is not None:
            counts["inserted"] += 1
        elif conn.execute(
            text("""SELECT 1 FROM reference.admin_village WHERE source_id = :sid
                    AND source_feature_id = :fid AND valid_to IS NULL"""),
            {"sid": source_id, "fid": str(props[id_property])},
        ).first():
            counts["existing"] += 1
        else:
            counts["unplaced"] += 1  # outside every current district: reported, never guessed
    return counts


def _poi_category(tags: dict[str, str]) -> str | None:
    for (key, value), category in OSM_POI_TAGS.items():
        if tags.get(key) == value:
            return category
    return None


def import_osm(
    conn: Connection, overpass: dict[str, Any], *, source_version: str, valid_from: date
) -> dict[str, int]:
    """Import Overpass JSON; unrecognised elements are counted, not stored (data minimization)."""
    counts = {"pois": 0, "roads": 0, "ignored": 0}
    for el in overpass["elements"]:
        tags = el.get("tags") or {}
        feature_id = f"{el['type']}/{el['id']}"
        category = _poi_category(tags)
        road_class = OSM_ROAD_CLASSES.get(tags.get("highway", "")) if el["type"] == "way" else None
        if category:
            point = el if "lat" in el else el.get("center")
            if not point:
                counts["ignored"] += 1
                continue
            result = conn.execute(
                text("""
                    INSERT INTO reference.poi
                        (category, name, location, license, valid_from,
                         source_id, source_version, source_feature_id)
                    VALUES (:cat, :name, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326), :lic, :vf,
                            'OSM', :sv, :fid)
                    ON CONFLICT (source_id, source_feature_id) WHERE valid_to IS NULL DO NOTHING
                """),
                {"cat": category, "name": tags.get("name"), "lon": point["lon"], "lat": point["lat"],
                 "lic": OSM_LICENSE, "vf": valid_from, "sv": source_version, "fid": feature_id},
            )
            counts["pois"] += result.rowcount
        elif road_class and len(el.get("geometry") or []) >= 2:
            line = {"type": "LineString",
                    "coordinates": [[p["lon"], p["lat"]] for p in el["geometry"]]}
            result = conn.execute(
                text("""
                    INSERT INTO reference.main_road
                        (road_class, name, geom, license, valid_from,
                         source_id, source_version, source_feature_id)
                    VALUES (:cls, :name, ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(:geom), 4326)),
                            :lic, :vf, 'OSM', :sv, :fid)
                    ON CONFLICT (source_id, source_feature_id) WHERE valid_to IS NULL DO NOTHING
                """),
                {"cls": road_class, "name": tags.get("name"), "geom": json.dumps(line),
                 "lic": OSM_LICENSE, "vf": valid_from, "sv": source_version, "fid": feature_id},
            )
            counts["roads"] += result.rowcount
        else:
            counts["ignored"] += 1
    return counts
