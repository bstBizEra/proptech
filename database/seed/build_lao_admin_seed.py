"""Build the Lao administrative seed from geoBoundaries LAO releases (WP-0010).

Inputs (downloaded by the operator or a pipeline, never committed raw):
  ADM2: geoBoundaries-LAO-ADM2_simplified.geojson — districts, source National
        Geographic Department / OCHA ROAP, CC BY 3.0 IGO (this is what we store).
  ADM1: geoBoundaries-LAO-ADM1_simplified.geojson — provinces from OpenStreetMap
        (ODbL). Used ONLY to look up each district's parent province; no OSM
        geometry is written to the output (RN-0002 §3 licence separation).

Output: one GeoJSON FeatureCollection of districts with province_iso assigned.
Province boundaries are later derived in-database as the union of their NGD
districts, so every stored polygon stays under the NGD licence.

Run:  uv run --with shapely==2.0.6 python build_lao_admin_seed.py ADM1 ADM2 OUT
"""

import json
import sys

from shapely.geometry import mapping, shape

COORD_DECIMALS = 5  # ~1 m; ample for administrative selection, keeps the file small


def _round(coords):
    if isinstance(coords[0], (int, float)):
        return [round(c, COORD_DECIMALS) for c in coords]
    return [_round(c) for c in coords]


def main(adm1_path: str, adm2_path: str, out_path: str) -> None:
    provinces = [
        (f["properties"]["shapeISO"], f["properties"]["shapeName"], shape(f["geometry"]))
        for f in json.load(open(adm1_path))["features"]
    ]
    features = []
    for f in json.load(open(adm2_path))["features"]:
        geom = shape(f["geometry"])
        probe = geom.representative_point()
        hits = [(iso, name) for iso, name, poly in provinces if poly.contains(probe)]
        if len(hits) != 1:
            raise SystemExit(f"district {f['properties']['shapeName']}: {len(hits)} parent provinces")
        geo = mapping(geom)
        features.append({
            "type": "Feature",
            "properties": {
                "name_en": f["properties"]["shapeName"],
                "province_iso": hits[0][0],
                "source_feature_id": f["properties"]["shapeID"],
            },
            "geometry": {"type": geo["type"], "coordinates": _round(geo["coordinates"])},
        })
    features.sort(key=lambda x: (x["properties"]["province_iso"], x["properties"]["name_en"],
                                 x["properties"]["source_feature_id"]))
    out = {
        "type": "FeatureCollection",
        "source": "geoBoundaries gbOpen LAO-ADM2-54806243 (National Geographic Department, OCHA ROAP)",
        "license": "CC BY 3.0 IGO",
        "source_year": 2019,
        "features": features,
    }
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main(*sys.argv[1:4])
