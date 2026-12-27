"""Reference geography against real PostGIS (WP-0010; FR-PRO-01 address FK, FR-AUD-02, EC-03, FR-VAL-08).

Needs a DEDICATED, migrated, otherwise-empty database in TEST_DATABASE_URL (never the
dev database: rows loaded there, e.g. demo villages, change the expected counts). Without one these tests skip
locally; CI sets REQUIRE_DB=1 so a missing database fails instead of skipping.
Every test runs in a transaction that is rolled back.
"""

import json
import os
from datetime import date
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

ROOT = Path(__file__).resolve().parents[3]
SEED = ROOT / "database" / "seed" / "geo"
FIXTURES = Path(__file__).parent / "fixtures"
DB_URL = os.environ.get("TEST_DATABASE_URL")

if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from fastapi.testclient import TestClient  # noqa: E402

from proptech_api.main import app  # noqa: E402
from proptech_api.reference.db import get_connection  # noqa: E402
from proptech_api.reference.loaders import (  # noqa: E402
    import_osm,
    import_villages,
    load_admin_seed,
)

THAT_LUANG = {"lat": 17.9757, "lon": 102.6331}
VALID_FROM = date(2019, 1, 1)


@pytest.fixture(scope="module")
def engine():
    eng = create_engine(DB_URL)
    yield eng
    eng.dispose()


@pytest.fixture
def conn(engine):
    connection = engine.connect()
    tx = connection.begin()
    load_admin_seed(
        connection,
        json.loads((SEED / "lao-provinces.json").read_text(encoding="utf-8")),
        json.loads((SEED / "lao-districts-ngd-2019.geojson").read_text(encoding="utf-8")),
        VALID_FROM,
    )
    yield connection
    tx.rollback()
    connection.close()


@pytest.fixture
def client(conn):
    app.dependency_overrides[get_connection] = lambda: conn
    yield TestClient(app)
    app.dependency_overrides.clear()


def _villages(conn):
    return import_villages(
        conn, json.loads((FIXTURES / "villages-sample.geojson").read_text(encoding="utf-8")),
        source_id="TEST", source_version="t1", valid_from=VALID_FROM, id_property="vid",
        name_lo_property="name_lo", name_en_property="name_en", code_property="code",
    )


def _province(client, iso_name: str) -> dict:
    return next(p for p in client.get("/api/v1/reference/provinces").json() if p["name_en"] == iso_name)


# --- seed ------------------------------------------------------------------

def test_seed_has_18_provinces_and_148_districts(conn) -> None:
    assert conn.execute(text("SELECT count(*) FROM reference.admin_province WHERE valid_to IS NULL")).scalar() == 18
    assert conn.execute(text("SELECT count(*) FROM reference.admin_district WHERE valid_to IS NULL")).scalar() == 148


def test_seed_is_idempotent(conn) -> None:
    again = load_admin_seed(
        conn,
        json.loads((SEED / "lao-provinces.json").read_text(encoding="utf-8")),
        json.loads((SEED / "lao-districts-ngd-2019.geojson").read_text(encoding="utf-8")),
        VALID_FROM,
    )
    assert again == {"provinces": 0, "districts": 0}


def test_province_boundaries_are_valid_unions_of_districts(conn) -> None:
    bad = conn.execute(text("""
        SELECT count(*) FROM reference.admin_province
        WHERE boundary IS NULL OR NOT ST_IsValid(boundary)
    """)).scalar()
    assert bad == 0


def test_ngd_village_seed_places_all_but_one_and_reloads_as_a_no_op(conn) -> None:
    """WP-0145: the NGD 2015 village points load under the NGD 2019 districts."""
    seed = json.loads((SEED / "lao-villages-ngd-2015.geojson").read_text(encoding="utf-8"))
    args = dict(source_id="NGD-VILLAGE-POINT", source_version="2015", valid_from=date(2015, 1, 1),
                id_property="vcode", name_lo_property="name_lo", name_en_property="name_en", code_property="vcode")
    assert import_villages(conn, seed, **args) == {"inserted": 8498, "existing": 0, "unplaced": 1}
    assert import_villages(conn, seed, **args) == {"inserted": 0, "existing": 8498, "unplaced": 1}
    row = conn.execute(text("""SELECT v.name_lo, v.name_en, d.name_en FROM reference.admin_village v
        JOIN reference.admin_district d ON d.id = v.district_id WHERE v.village_code = '101001'""")).one()
    assert row == ("ໜອງປິງ", "Nongping", "Chanthabuly")
    assert conn.execute(text("SELECT count(*) FROM reference.admin_village WHERE name_lo LIKE 'ບ.%' "
                             "OR name_en LIKE 'B.%'")).scalar() == 0


def test_imported_rows_start_unverified(conn) -> None:
    statuses = conn.execute(text("""
        SELECT DISTINCT verification_status FROM reference.admin_district
    """)).scalars().all()
    assert statuses == ["UNVERIFIED"]


def test_lao_names_round_trip_byte_exact(client) -> None:
    capital = _province(client, "Vientiane Capital")
    assert capital["name_lo"] == "ນະຄອນຫຼວງວຽງຈັນ"


LAO_SCRIPT = __import__("re").compile(r"^[\u0E80-\u0EFF][\u0E80-\u0EFF ]*$")


def test_every_seeded_district_has_its_official_lao_name(conn) -> None:
    # WP-0041: the seed carries OCHA COD-AB (NGD) Lao names for all 148 districts, loaded as name_lo, unverified.
    rows = conn.execute(text("""SELECT d.name_en, d.name_lo, p.iso_3166_2 FROM reference.admin_district d
                                JOIN reference.admin_province p ON p.id = d.province_id
                                WHERE d.valid_to IS NULL""")).all()
    assert len(rows) == 148
    missing = [r.name_en for r in rows if not r.name_lo]
    assert missing == []
    not_lao = [(r.name_en, r.name_lo) for r in rows if not LAO_SCRIPT.match(r.name_lo)]
    assert not_lao == []                                              # Lao script only; the "ມ. " prefix is removed
    assert len({(r.iso_3166_2, r.name_lo) for r in rows}) == 148      # distinct within each province
    named = {(r.iso_3166_2, r.name_en): r.name_lo for r in rows}
    assert named[("LA-VT", "Xaysetha")] == "ໄຊເສດຖາ" and named[("LA-CH", "Khong")] == "ໂຂງ"


def test_the_district_seed_states_where_its_lao_names_come_from() -> None:
    seed = json.loads((SEED / "lao-districts-ngd-2019.geojson").read_text(encoding="utf-8"))
    assert "OCHA COD-AB cod-ab-lao v01" in seed["name_lo_source"] and "148/148" in seed["name_lo_source"]
    assert all(f["properties"]["codab_pcode"].startswith("LA") for f in seed["features"])


# --- history / integrity ---------------------------------------------------

def test_second_current_version_of_a_province_is_rejected(conn) -> None:
    with pytest.raises(IntegrityError):
        conn.execute(text("""
            INSERT INTO reference.admin_province
                (iso_3166_2, name_lo, name_en, valid_from, source_id, source_version)
            VALUES ('LA-VT', 'x', 'Duplicate', '2026-01-01', 'TEST', 't')
        """))


def test_renamed_unit_keeps_history(conn) -> None:
    # Closing a version is a governed change (WP-0033): it needs an actor and a reason, and leaves a revision.
    actor = conn.execute(text("""INSERT INTO identity_projection.account (issuer, subject, status)
                                 VALUES ('test', 'geo-history', 'ACTIVE') RETURNING id""")).scalar()
    conn.execute(text("SELECT set_config('proptech.actor', :a, true), set_config('proptech.reason', 'province renamed', true), "
                      "set_config('proptech.action', 'RETIRED', true)"), {"a": str(actor)})
    conn.execute(text("""UPDATE reference.admin_province SET valid_to = '2026-01-01', record_version = record_version + 1
                         WHERE iso_3166_2 = 'LA-XN' AND valid_to IS NULL"""))
    assert conn.execute(text("""SELECT action FROM reference.admin_unit_revision r
                                JOIN reference.admin_province p ON p.id = r.unit_id
                                WHERE p.iso_3166_2 = 'LA-XN'""")).scalar() == "RETIRED"
    conn.execute(text("""
        INSERT INTO reference.admin_province
            (iso_3166_2, name_lo, name_en, valid_from, source_id, source_version)
        VALUES ('LA-XN', 'ໄຊສົມບູນ', 'Xaisomboun (renamed test)', '2026-01-01', 'TEST', 't')
    """))
    versions = conn.execute(text("SELECT count(*) FROM reference.admin_province WHERE iso_3166_2 = 'LA-XN'")).scalar()
    assert versions == 2


def test_village_subdistrict_must_be_in_same_district(conn) -> None:
    d1, d2 = conn.execute(text("SELECT id FROM reference.admin_district ORDER BY id LIMIT 2")).scalars().all()
    sub = conn.execute(text("""
        INSERT INTO reference.admin_subdistrict
            (district_id, kind, name_en, valid_from, source_id, source_version)
        VALUES (:d, 'TASSENG', 'Test Tasseng', '2019-01-01', 'TEST', 't') RETURNING id
    """), {"d": d1}).scalar()
    with pytest.raises(IntegrityError):
        conn.execute(text("""
            INSERT INTO reference.admin_village
                (district_id, subdistrict_id, name_en, valid_from, source_id, source_version)
            VALUES (:d2, :sub, 'Cross-district village', '2019-01-01', 'TEST', 't')
        """), {"d2": d2, "sub": sub})


# --- cascading selection API ----------------------------------------------

def test_cascading_province_to_district_to_village(client, conn) -> None:
    _villages(conn)
    capital = _province(client, "Vientiane Capital")
    districts = client.get(f"/api/v1/reference/provinces/{capital['id']}/districts").json()
    assert len(districts) == 9
    xaysetha = next(d for d in districts if d["name_en"] == "Xaysetha")
    villages = client.get(f"/api/v1/reference/districts/{xaysetha['id']}/villages").json()
    assert [v["name_en"] for v in villages] == ["Test Village One"]
    assert (villages[0]["lat"], villages[0]["lon"]) == pytest.approx((17.9757, 102.6331))  # WP-0146: map focus
    assert client.get(f"/api/v1/reference/districts/{xaysetha['id']}/villages",
                      params={"q": "ທົດສອບ"}).json()[0]["code"] == "0001"


def test_unknown_parent_is_404(client) -> None:
    missing = "00000000-0000-0000-0000-000000000000"
    assert client.get(f"/api/v1/reference/provinces/{missing}/districts").status_code == 404
    assert client.get(f"/api/v1/reference/districts/{missing}/villages").status_code == 404


def test_district_boundary_geojson_for_map(client) -> None:
    capital = _province(client, "Vientiane Capital")
    feature = client.get(f"/api/v1/reference/provinces/{capital['id']}/boundary").json()
    assert feature["type"] == "Feature" and feature["geometry"]["type"] == "MultiPolygon"


# --- map pick ---------------------------------------------------------------

def test_village_import_places_by_geometry_and_reports_unplaced(conn) -> None:
    assert _villages(conn) == {"inserted": 3, "existing": 0, "unplaced": 1}
    assert _villages(conn) == {"inserted": 0, "existing": 3, "unplaced": 1}


def test_locate_resolves_point_to_units(client, conn) -> None:
    _villages(conn)
    result = client.get("/api/v1/reference/locate", params=THAT_LUANG).json()
    assert result["province"]["name_en"] == "Vientiane Capital"
    assert result["district"]["name_en"] == "Xaysetha"
    assert result["village"]["name_en"] == "Test Village One"
    assert result["village_match"] == "NEAREST_POINT"


def test_locate_inside_village_boundary(client, conn) -> None:
    _villages(conn)
    result = client.get("/api/v1/reference/locate", params={"lat": 17.9883, "lon": 102.5633}).json()
    assert result["district"]["name_en"] == "Sikhottabong"
    assert result["village_match"] == "BOUNDARY"


@pytest.mark.parametrize("point,status", [
    ({"lat": 17.41, "lon": 102.79}, 404),   # Udon Thani, Thailand: in bbox, in no district
    ({"lat": 51.5, "lon": -0.12}, 422),     # outside the Lao bounding box
])
def test_locate_rejects_points_outside_laos(client, point, status) -> None:
    assert client.get("/api/v1/reference/locate", params=point).status_code == status


# --- POI proximity ---------------------------------------------------------

def test_osm_import_maps_tags_and_drops_unrelated(conn) -> None:
    counts = import_osm(conn, json.loads((FIXTURES / "overpass-sample.json").read_text()),
                        source_version="2026-10-28", valid_from=VALID_FROM)
    assert counts == {"pois": 4, "roads": 1, "ignored": 2}
    licenses = conn.execute(text("SELECT DISTINCT license FROM reference.poi")).scalars().all()
    assert licenses == ["ODbL-1.0"]


def test_poi_proximity_feeds_criteria_level(client, conn) -> None:
    import_osm(conn, json.loads((FIXTURES / "overpass-sample.json").read_text()),
               source_version="2026-10-28", valid_from=VALID_FROM)
    body = client.get("/api/v1/reference/poi-proximity", params=THAT_LUANG).json()
    d = body["nearest_distance_m"]
    assert set(d) == {"MARKET", "SCHOOL", "HOSPITAL_OR_CLINIC", "BANK", "MAIN_ROAD"}
    assert 350 <= d["MARKET"] <= 380            # 0.0033° latitude ≈ 365 m
    assert d["MAIN_ROAD"] < 200
    assert d["BANK"] > 3000                     # outside the 3 km bank radius
    assert body["level"] == "HIGH"              # market, school, hospital, main road within radius
    assert "OpenStreetMap" in body["license_notice"]


def test_boundaries_layer_for_map(client) -> None:
    provinces = client.get("/api/v1/reference/boundaries", params={"level": "provinces"}).json()
    assert provinces["type"] == "FeatureCollection" and len(provinces["features"]) == 18
    capital = _province(client, "Vientiane Capital")
    districts = client.get("/api/v1/reference/boundaries",
                           params={"level": "districts", "province_id": capital["id"]}).json()
    assert len(districts["features"]) == 9
    assert all(f["geometry"]["type"] == "MultiPolygon" for f in districts["features"])
    assert client.get("/api/v1/reference/boundaries", params={"level": "districts"}).status_code == 422
