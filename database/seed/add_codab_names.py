"""Add the official Lao district names to the district seed (WP-0041, EF-12 partial).

Input:
  SEED:  geo/lao-districts-ngd-2019.geojson - the committed district seed (geoBoundaries mirror of the NGD
         boundaries; English names only).
  CODAB: lao_admin_boundaries.xlsx - OCHA COD-AB "cod-ab-lao" v01, source National Geographic Department (NGD),
         CC BY 3.0 IGO, https://data.humdata.org/dataset/cod-ab-lao (sheet lao_admin2: adm2_name = English,
         adm2_name1 = Lao, lang1 = "lo", adm2_pcode, center_lat/lon). Downloaded by the operator or a pipeline,
         never committed raw.

Matching is spatial, not by spelling (the two releases romanise differently: "Bolikhanh" / "Bolikhamxai"):
each COD-AB district's centre point must fall inside exactly one seed polygon (or lie within 0.02 degrees of
one, for simplified edges), every seed district must receive exactly one COD-AB row, the English names of each
pair must agree (similarity >= 0.8) and every seed province must map to exactly one COD-AB province. Any
failure stops the build: no name is guessed.

The Lao names keep the source spelling; only the "ມ. " prefix (abbreviation of ເມືອງ, "district") is removed,
because the picker already labels the field ເມືອງ and the English names carry no "District". The COD-AB pcode
is kept as provenance (codab_pcode); it is not loaded as a district code until title-ID parsing is reconciled.

Run:  uv run --with shapely==2.0.6 --with openpyxl==3.1.5 python -I add_codab_names.py SEED CODAB OUT
"""

import collections
import difflib
import hashlib
import json
import sys

from openpyxl import load_workbook
from shapely.geometry import Point, shape

PREFIX = "ມ. "
NEAR_DEGREES = 0.02
MIN_NAME_SIMILARITY = 0.8


def _norm(s: str) -> str:
    return s.lower().replace(" ", "").replace("-", "")


def codab_districts(path: str) -> list[dict]:
    rows = list(load_workbook(path, read_only=True, data_only=True)["lao_admin2"].iter_rows(values_only=True))
    out = [dict(zip(rows[0], r)) for r in rows[1:]]
    bad = [r for r in out if r["lang1"] != "lo" or not str(r["adm2_name1"] or "").startswith(PREFIX)]
    if bad:
        raise SystemExit(f"unexpected COD-AB rows (lang1 != lo or no '{PREFIX}' prefix): {bad[:3]}")
    return out


def match(seed: dict, codab: list[dict]) -> dict[str, dict]:
    polys = [(f["properties"], shape(f["geometry"])) for f in seed["features"]]
    by_feature: dict[str, list[dict]] = collections.defaultdict(list)
    for row in codab:
        pt = Point(float(row["center_lon"]), float(row["center_lat"]))
        hits = [p for p, g in polys if g.contains(pt)]
        if not hits:
            nearest = min(polys, key=lambda pg: pg[1].distance(pt))
            hits = [nearest[0]] if nearest[1].distance(pt) < NEAR_DEGREES else []
        if len(hits) != 1:
            raise SystemExit(f"COD-AB {row['adm2_pcode']} {row['adm2_name']}: {len(hits)} seed districts")
        by_feature[hits[0]["source_feature_id"]].append(row)
    provinces: dict[str, set[str]] = collections.defaultdict(set)
    for props, _ in polys:
        rows = by_feature.get(props["source_feature_id"], [])
        if len(rows) != 1:
            raise SystemExit(f"seed district {props['name_en']} ({props['province_iso']}): {len(rows)} COD-AB rows")
        sim = difflib.SequenceMatcher(None, _norm(props["name_en"]), _norm(rows[0]["adm2_name"])).ratio()
        if sim < MIN_NAME_SIMILARITY:
            raise SystemExit(f"names disagree: {props['name_en']} vs {rows[0]['adm2_name']} ({sim:.2f})")
        provinces[props["province_iso"]].add(rows[0]["adm1_pcode"])
    split = {iso: codes for iso, codes in provinces.items() if len(codes) != 1}
    if split:
        raise SystemExit(f"provinces map to several COD-AB provinces: {split}")
    return {fid: rows[0] for fid, rows in by_feature.items()}


def main(seed_path: str, codab_path: str, out_path: str) -> None:
    seed = json.load(open(seed_path, encoding="utf-8"))
    matched = match(seed, codab_districts(codab_path))
    for f in seed["features"]:
        row = matched[f["properties"]["source_feature_id"]]
        f["properties"]["name_lo"] = row["adm2_name1"][len(PREFIX):].strip()
        f["properties"]["codab_pcode"] = row["adm2_pcode"]
    digest = hashlib.sha256(open(codab_path, "rb").read()).hexdigest()
    seed["name_lo_source"] = (
        "OCHA COD-AB cod-ab-lao v01 (National Geographic Department), CC BY 3.0 IGO, lao_admin_boundaries.xlsx "
        f"sha256 {digest}, sheet lao_admin2 adm2_name1 (lang lo) with the '{PREFIX.strip()}' prefix removed; "
        "matched spatially 148/148 (WP-0041)"
    )
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(seed, fh, ensure_ascii=False, separators=(",", ":"))   # same layout as build_lao_admin_seed.py
    print(f"{len(seed['features'])} districts named from COD-AB")


if __name__ == "__main__":
    main(*sys.argv[1:4])
