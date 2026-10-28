"""CLI for reference-data loads (WP-0010). Each run is one transaction: all or nothing.

  python -m proptech_api.reference.load admin   <provinces.json> <districts.geojson> [--valid-from YYYY-MM-DD]
  python -m proptech_api.reference.load osm     <overpass.json> --source-version <extract-date>
  python -m proptech_api.reference.load villages <villages.geojson> --source-id ID --source-version V
                                                 --id-property P [--name-lo-property ..] [--name-en-property ..]
                                                 [--code-property ..]
"""

from __future__ import annotations

import argparse
import json
from datetime import date

from proptech_api.reference.db import engine
from proptech_api.reference.loaders import import_osm, import_villages, load_admin_seed


def main() -> None:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="kind", required=True)
    admin = sub.add_parser("admin")
    admin.add_argument("provinces")
    admin.add_argument("districts")
    osm = sub.add_parser("osm")
    osm.add_argument("overpass")
    osm.add_argument("--source-version", required=True)
    villages = sub.add_parser("villages")
    villages.add_argument("geojson")
    villages.add_argument("--source-id", required=True)
    villages.add_argument("--source-version", required=True)
    villages.add_argument("--id-property", required=True)
    villages.add_argument("--name-lo-property")
    villages.add_argument("--name-en-property")
    villages.add_argument("--code-property")
    for p in (admin, osm, villages):
        p.add_argument("--valid-from", type=date.fromisoformat, default=date(2019, 1, 1))
    args = parser.parse_args()

    with engine().begin() as conn:
        if args.kind == "admin":
            result = load_admin_seed(conn, json.load(open(args.provinces, encoding="utf-8")),
                                     json.load(open(args.districts, encoding="utf-8")), args.valid_from)
        elif args.kind == "osm":
            result = import_osm(conn, json.load(open(args.overpass, encoding="utf-8")),
                                source_version=args.source_version, valid_from=args.valid_from)
        else:
            result = import_villages(
                conn, json.load(open(args.geojson, encoding="utf-8")),
                source_id=args.source_id, source_version=args.source_version,
                valid_from=args.valid_from, id_property=args.id_property,
                name_lo_property=args.name_lo_property, name_en_property=args.name_en_property,
                code_property=args.code_property,
            )
    print(json.dumps(result))


if __name__ == "__main__":
    main()
