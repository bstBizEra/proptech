"""Reference-data administration (WP-0033, FR-AUD-02): role-gated, effective-dated, audited, history kept.

Platform admins correct units (e.g. add the Lao names the NGD seed lacks), add and retire villages, and a
second admin verifies or rejects. The database refuses silent edits, deletions and history rewrites."""

import os

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from tests.profiles_support import (  # noqa: E402,F401  (pytest fixtures)
    User, admin, audit, client, conn, engine, idp, noy, valuer,
)

ADMIN = "/api/v1/admin/reference"
PUBLIC = "/api/v1/reference"
VIENTIANE = {"lon": 102.6331, "lat": 17.9757}


@pytest.fixture
def admin2(client, idp):
    return User(client, idp, "admin-2", roles=("customer", "platform_admin"))


@pytest.fixture
def district(conn):
    return str(conn.execute(text("""SELECT d.id FROM reference.admin_district d
                                    JOIN reference.admin_province p ON p.id = d.province_id
                                    WHERE p.iso_3166_2 = 'LA-VT' AND d.valid_to IS NULL
                                    ORDER BY d.name_en LIMIT 1""")).scalar())


def villages(client, district):
    return client.get(f"{PUBLIC}/districts/{district}/villages").json()


def add(user, district, name="ບ້ານ ທົດສອບ", **kw):
    return user.post(f"{ADMIN}/districts/{district}/villages",
                     json={"name_lo": name, "reason": "village list from the district office", **kw})


def history(user, level, unit_id):
    return [r["action"] for r in user.get(f"{ADMIN}/{level}/{unit_id}/revisions").json()]


# --- corrections keep the unit and its history ---------------------------------------------------

def test_a_district_gets_its_lao_name_and_a_second_admin_verifies_it(admin, admin2, client, district, conn) -> None:
    r = admin.patch(f"{ADMIN}/districts/{district}", json={"name_lo": "ຈັນທະບູລີ", "reason": "Lao name from the gazetteer"})
    assert r.status_code == 200, r.text
    unit = r.json()
    assert (unit["id"], unit["name_lo"], unit["verification_status"]) == (district, "ຈັນທະບູລີ", "UNVERIFIED")
    assert unit["record_version"] == 2 and unit["last_changed_by_me"]
    listed = {d["id"]: d for d in client.get(f"{PUBLIC}/provinces/{_province(conn, district)}/districts").json()}
    assert listed[district]["name_lo"] == "ຈັນທະບູລີ"                          # customers see it at once, same id
    r = admin.post(f"{ADMIN}/districts/{district}/verification", json={"status": "VERIFIED", "reason": "checked"})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "MAKER_CHECKER"
    r = admin2.post(f"{ADMIN}/districts/{district}/verification", json={"status": "VERIFIED", "reason": "matches gazetteer"})
    assert r.status_code == 200 and r.json()["verification_status"] == "VERIFIED" and not r.json()["last_changed_by_me"]
    assert admin2.post(f"{ADMIN}/districts/{district}/verification",
                       json={"status": "VERIFIED", "reason": "again"}).status_code == 409
    revs = admin.get(f"{ADMIN}/districts/{district}/revisions").json()
    assert [(x["action"], x["record_version"]) for x in revs] == [("CORRECTED", 2), ("VERIFIED", 3)]
    assert revs[0]["before"]["name_lo"] is None and revs[0]["after"]["name_lo"] == "ຈັນທະບູລີ"
    assert revs[0]["reason"] == "Lao name from the gazetteer" and revs[0]["changed_by_me"]
    assert audit(conn, "REFERENCE_UNIT_CORRECTED") == 1 and audit(conn, "REFERENCE_UNIT_VERIFIED") == 1


def test_a_verified_unit_corrected_again_needs_verifying_again(admin, admin2, district) -> None:
    admin.patch(f"{ADMIN}/districts/{district}", json={"name_lo": "ຈັນທະບູລີ", "reason": "first"})
    admin2.post(f"{ADMIN}/districts/{district}/verification", json={"status": "VERIFIED", "reason": "checked"})
    r = admin2.patch(f"{ADMIN}/districts/{district}", json={"name_en": "Chanthabouly", "reason": "spelling per MoHA"})
    assert r.json()["verification_status"] == "UNVERIFIED"
    assert admin2.post(f"{ADMIN}/districts/{district}/verification",
                       json={"status": "VERIFIED", "reason": "mine"}).status_code == 403     # now admin2 is the author
    assert admin.post(f"{ADMIN}/districts/{district}/verification",
                      json={"status": "VERIFIED", "reason": "checked"}).status_code == 200


def test_corrections_are_checked(admin, district, conn) -> None:
    assert admin.patch(f"{ADMIN}/districts/{district}", json={"reason": "nothing"}).status_code == 422
    r = admin.patch(f"{ADMIN}/districts/{district}", json={"location": VIENTIANE, "reason": "a point"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "LOCATION_VILLAGES_ONLY"
    assert admin.patch(f"{ADMIN}/districts/00000000-0000-0000-0000-000000000000",
                       json={"name_lo": "x", "reason": "nobody"}).status_code == 404
    province = _province(conn, district)
    assert admin.patch(f"{ADMIN}/provinces/{province}", json={"name_en": "Vientiane Capital", "reason": "spelling"}).status_code == 200


# --- villages: add, reject, retire ---------------------------------------------------------------

def test_an_added_village_appears_for_customers_and_a_rejected_one_disappears(admin, admin2, client, conn) -> None:
    district = str(conn.execute(text("""SELECT id FROM reference.admin_district WHERE valid_to IS NULL
                                        AND ST_Covers(boundary, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326))"""),
                                VIENTIANE).scalar())
    r = add(admin, district, location=VIENTIANE, name_en="Test Village")
    assert r.status_code == 201, r.text
    village = r.json()
    assert village["verification_status"] == "UNVERIFIED" and village["source_id"] == "PROPTECH-ADMIN"
    assert village["id"] in {v["id"] for v in villages(client, district)}
    assert add(admin2, district).json()["detail"]["code"] == "VILLAGE_EXISTS"
    assert history(admin, "villages", village["id"]) == ["CREATED"]
    assert client.get(f"{PUBLIC}/locate", params=VIENTIANE).json()["village"]["id"] == village["id"]   # map pick finds it
    r = admin.post(f"{ADMIN}/villages/{village['id']}/verification", json={"status": "REJECTED", "reason": "mine"})
    assert r.status_code == 403                                                    # its creator cannot decide it
    assert admin2.post(f"{ADMIN}/villages/{village['id']}/verification",
                       json={"status": "REJECTED", "reason": "no such village"}).status_code == 200
    assert village["id"] not in {v["id"] for v in villages(client, district)}      # customers no longer see it
    loc = client.get(f"{PUBLIC}/locate", params=VIENTIANE).json()
    assert (loc.get("village") or {}).get("id") != village["id"]
    assert history(admin, "villages", village["id"]) == ["CREATED", "REJECTED"]
    assert audit(conn, "REFERENCE_VILLAGE_CREATED") == 1


def test_a_retired_village_leaves_the_lists_but_keeps_its_record(admin, client, district) -> None:
    village = add(admin, district).json()
    r = admin.post(f"{ADMIN}/villages/{village['id']}/retire", json={"valid_to": "2099-01-01", "reason": "merged"})
    assert r.status_code == 200 and r.json()["valid_to"] == "2099-01-01"
    assert village["id"] not in {v["id"] for v in villages(client, district)}
    assert admin.get(f"{ADMIN}/villages/{village['id']}").status_code == 200       # still resolvable for old records
    assert admin.post(f"{ADMIN}/villages/{village['id']}/retire",
                      json={"valid_to": "2099-02-01", "reason": "again"}).json()["detail"]["code"] == "UNIT_RETIRED"
    assert admin.patch(f"{ADMIN}/villages/{village['id']}",
                       json={"name_lo": "ບ້ານ ໃໝ່", "reason": "late"}).json()["detail"]["code"] == "UNIT_RETIRED"
    other = add(admin, district, name="ບ້ານ ສອງ").json()
    r = admin.post(f"{ADMIN}/villages/{other['id']}/retire", json={"valid_to": "2000-01-01", "reason": "before it began"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "RETIRE_BEFORE_START"
    assert history(admin, "villages", village["id"]) == ["CREATED", "RETIRED"]


def test_a_village_location_must_be_in_lao_pdr(admin, district) -> None:
    assert add(admin, district, location={"lon": 2.35, "lat": 48.85}).status_code == 422      # Paris


# --- only platform administrators ----------------------------------------------------------------

def test_only_platform_admins_change_reference_data(noy, valuer, client, district) -> None:
    for user in (noy, valuer):
        assert user.patch(f"{ADMIN}/districts/{district}", json={"name_lo": "x", "reason": "try"}).status_code == 403
        assert add(user, district).status_code == 403
        assert user.post(f"{ADMIN}/districts/{district}/verification",
                         json={"status": "VERIFIED", "reason": "try"}).status_code == 403
        assert user.get(f"{ADMIN}/districts/{district}/revisions").status_code == 403
    assert client.patch(f"{ADMIN}/districts/{district}", json={"name_lo": "x", "reason": "anon"}).status_code == 401


# --- the database keeps the history --------------------------------------------------------------

def _rejected(conn, sql, params, match):
    with pytest.raises(DBAPIError, match=match):
        with conn.begin_nested():
            conn.execute(text(sql), params)


def test_the_database_refuses_silent_edits_and_lost_history(admin, district, conn) -> None:
    _rejected(conn, "UPDATE reference.admin_district SET name_lo = 'ແອບແກ້' WHERE id = :d", {"d": district}, "no silent edits")
    actor = conn.execute(text("SELECT id FROM identity_projection.account LIMIT 1")).scalar()
    with conn.begin_nested():
        conn.execute(text("SELECT set_config('proptech.actor', :a, true), set_config('proptech.reason', 'test', true)"),
                     {"a": str(actor)})
        _rejected(conn, "UPDATE reference.admin_district SET name_lo = 'ບໍ່ນັບ' WHERE id = :d", {"d": district},
                  "bump record_version")
        conn.execute(text("SELECT set_config('proptech.actor', '', true), set_config('proptech.reason', '', true)"))
    conn.execute(text("UPDATE reference.admin_district SET boundary = boundary WHERE id = :d"), {"d": district})   # loaders' refresh
    _rejected(conn, "DELETE FROM reference.admin_district WHERE id = :d", {"d": district}, "never deleted")
    _rejected(conn, "TRUNCATE reference.admin_village CASCADE", {}, "permanent record")
    admin.patch(f"{ADMIN}/districts/{district}", json={"name_lo": "ຈັນທະບູລີ", "reason": "for the history test"})
    _rejected(conn, "UPDATE reference.admin_unit_revision SET reason = 'rewritten'", {}, "permanent record")
    _rejected(conn, "DELETE FROM reference.admin_unit_revision", {}, "permanent record")


def _province(conn, district):
    return str(conn.execute(text("SELECT province_id FROM reference.admin_district WHERE id = :d"), {"d": district}).scalar())
