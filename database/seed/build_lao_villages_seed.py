"""Build the Lao village seed from the National Geographic Department village points (WP-0145).

Source: "Village point (Laos, 2015)", National Geographic Department (NGD), published by
Decide Info (K4D) at
  https://gis.cde.unibe.ch/gis/rest/services/Hosted/laos_2015_village_point/FeatureServer/0
Licence (item 935b85e495444337ac61bc188aa0a544): "With proper citation of the data sources,
the data can be used freely." Cite: National Geographic Department, Lao PDR (2015), via Decide Info.

Download the pages as WGS84 GeoJSON (the service returns at most 2000 rows a call), then run:
  for o in 0 2000 4000 6000 8000; do curl -s "$URL/query?where=1%3D1&outFields=*&outSR=4326&orderByFields=objectid&resultOffset=$o&resultRecordCount=2000&f=geojson" -o p$o.json; done
  python build_lao_villages_seed.py OUT p0.json p2000.json ...

Each feature keeps NGD's own fields (vcode, l_vname, vname, dcode) and adds name_lo / name_en
without the "ບ." / "B." (Ban, village) prefix, which the lists do not need.
"""

import json
import re
import sys

COORD_DECIMALS = 5  # ~1 m
_LO_PREFIX = re.compile(r"^\s*(?:ບ[\u200b\s]*\.\s*)+")  # one source name repeats it: "ບ. ບ.ນາ"
_EN_PREFIX = re.compile(r"^\s*B\.\s*")


def clean(name: str, prefix: re.Pattern[str]) -> str:
    return prefix.sub("", name.replace("\u200b", "")).strip()


def main(out: str, pages: list[str]) -> None:
    features = []
    for page in pages:
        with open(page, encoding="utf-8") as fh:
            for f in json.load(fh)["features"]:
                p = f["properties"]
                x, y = f["geometry"]["coordinates"][:2]
                features.append({"type": "Feature", "properties": {
                    "vcode": str(p["vcode"]), "dcode": p["dcode"], "l_vname": p["l_vname"], "vname": p["vname"],
                    "name_lo": clean(p["l_vname"], _LO_PREFIX), "name_en": clean(p["vname"], _EN_PREFIX)},
                    "geometry": {"type": "Point", "coordinates": [round(x, COORD_DECIMALS), round(y, COORD_DECIMALS)]}})
    features.sort(key=lambda f: int(f["properties"]["vcode"]))
    codes = [f["properties"]["vcode"] for f in features]
    assert len(codes) == len(set(codes)), "duplicate village codes"
    doc = {"type": "FeatureCollection",
           "source": "Village point (Laos, 2015), National Geographic Department, via Decide Info (K4D)",
           "license": "Free use with citation of the data source", "source_year": 2015, "features": features}
    with open(out, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(doc, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write("\n")
    print(f"{len(features)} villages written to {out}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
