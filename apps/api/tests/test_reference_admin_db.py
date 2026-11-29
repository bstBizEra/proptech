"""Reference-data administration (WP-0033, FR-AUD-02): role-gated, effective-dated, audited, history kept.

Platform admins correct units (e.g. a Lao spelling; since WP-0041 the seed carries the COD-AB Lao district names,
still UNVERIFIED), add and retire villages, and a second admin verifies or rejects. The database refuses silent edits, deletions and history rewrites."""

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
SEEDED_LO = "ຈັນທະບູລີ"            # Chanthabuly's Lao name in the seed (OCHA COD-AB, WP-0041)
CORRECTED_LO = "ຈັນທະບູລີ ທົດສອບ"   # a test correction that differs from the seed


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
    seeded = {d["id"]: d for d in client.get(f"{PUBLIC}/provinces/{_province(conn, district)}/districts").json()}
    assert seeded[district]["name_lo"] == SEEDED_LO                            # the seed already names it (WP-0041)
    r = admin.patch(f"{ADMIN}/districts/{district}", json={"name_lo": CORRECTED_LO, "reason": "Lao name from the gazetteer"})
    assert r.status_code == 200, r.text
    unit = r.json()
    assert (unit["id"], unit["name_lo"], unit["verification_status"]) == (district, CORRECTED_LO, "UNVERIFIED")
    assert unit["record_version"] == 2 and unit["last_changed_by_me"]
    listed = {d["id"]: d for d in client.get(f"{PUBLIC}/provinces/{_province(conn, district)}/districts").json()}
    assert listed[district]["name_lo"] == CORRECTED_LO                         # customers see it at once, same id
    r = admin.post(f"{ADMIN}/districts/{district}/verification", json={"status": "VERIFIED", "reason": "checked"})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "MAKER_CHECKER"
    r = admin2.post(f"{ADMIN}/districts/{district}/verification", json={"status": "VERIFIED", "reason": "matches gazetteer"})
    assert r.status_code == 200 and r.json()["verification_status"] == "VERIFIED" and not r.json()["last_changed_by_me"]
    assert admin2.post(f"{ADMIN}/districts/{district}/verification",
                       json={"status": "VERIFIED", "reason": "again"}).status_code == 409
    revs = admin.get(f"{ADMIN}/districts/{district}/revisions").json()
    assert [(x["action"], x["record_version"]) for x in revs] == [("CORRECTED", 2), ("VERIFIED", 3)]
    assert revs[0]["before"]["name_lo"] == SEEDED_LO and revs[0]["after"]["name_lo"] == CORRECTED_LO
    assert revs[0]["reason"] == "Lao name from the gazetteer" and revs[0]["changed_by_me"]
    assert audit(conn, "REFERENCE_UNIT_CORRECTED") == 1 and audit(conn, "REFERENCE_UNIT_VERIFIED") == 1


def test_a_verified_unit_corrected_again_needs_verifying_again(admin, admin2, district) -> None:
    admin.patch(f"{ADMIN}/districts/{district}", json={"name_lo": CORRECTED_LO, "reason": "first"})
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
    admin.patch(f"{ADMIN}/districts/{district}", json={"name_lo": CORRECTED_LO, "reason": "for the history test"})
    _rejected(conn, "UPDATE reference.admin_unit_revision SET reason = 'rewritten'", {}, "permanent record")
    _rejected(conn, "DELETE FROM reference.admin_unit_revision", {}, "permanent record")


def _province(conn, district):
    return str(conn.execute(text("SELECT province_id FROM reference.admin_district WHERE id = :d"), {"d": district}).scalar())


# --- administrators still see rejected and retired villages (WP-0035) ------------------------------

def admin_list(user, district, state=None):
    r = user.get(f"{ADMIN}/districts/{district}/villages", params={"state": state} if state else None)
    assert r.status_code == 200, r.text
    return {v["name_lo"]: v for v in r.json()}


def test_administrators_see_rejected_and_retired_villages_customers_do_not(admin, admin2, client, district) -> None:
    kept, rejected, retired = (add(admin, district, name=n).json() for n in ("ບ້ານ ຄົງ", "ບ້ານ ປະຕິເສດ", "ບ້ານ ຍົກເລີກ"))
    admin2.post(f"{ADMIN}/villages/{rejected['id']}/verification", json={"status": "REJECTED", "reason": "no such village"})
    admin.post(f"{ADMIN}/villages/{retired['id']}/retire", json={"valid_to": "2099-01-01", "reason": "merged"})
    assert {v["id"] for v in villages(client, district)} == {kept["id"]}                 # customers: current only
    everything = admin_list(admin, district)
    assert set(everything) == {"ບ້ານ ຄົງ", "ບ້ານ ປະຕິເສດ", "ບ້ານ ຍົກເລີກ"}
    assert everything["ບ້ານ ປະຕິເສດ"]["verification_status"] == "REJECTED"
    assert everything["ບ້ານ ຍົກເລີກ"]["valid_to"] == "2099-01-01"
    assert set(admin_list(admin, district, "current")) == {"ບ້ານ ຄົງ"}
    assert set(admin_list(admin, district, "rejected")) == {"ບ້ານ ປະຕິເສດ"}
    assert set(admin_list(admin, district, "retired")) == {"ບ້ານ ຍົກເລີກ"}
    assert admin.get(f"{ADMIN}/districts/{district}/villages", params={"state": "deleted"}).status_code == 422
    assert admin.get(f"{ADMIN}/districts/00000000-0000-0000-0000-000000000000/villages").status_code == 404


def test_the_list_says_whose_change_waits_for_whom(admin, admin2, district) -> None:
    village = add(admin, district, name="ບ້ານ ໃໝ່").json()
    assert admin_list(admin, district)["ບ້ານ ໃໝ່"]["last_changed_by_me"] is True        # admin cannot verify it
    assert admin_list(admin2, district)["ບ້ານ ໃໝ່"]["last_changed_by_me"] is False      # admin2 can
    admin2.post(f"{ADMIN}/villages/{village['id']}/verification", json={"status": "REJECTED", "reason": "unknown"})
    assert admin_list(admin, district)["ບ້ານ ໃໝ່"]["last_changed_by_me"] is True        # a decision is not authorship
    assert admin_list(admin2, district)["ບ້ານ ໃໝ່"]["last_changed_by_me"] is False


def test_the_list_holds_only_the_district_asked_for(admin, district, conn) -> None:
    elsewhere = str(conn.execute(text("SELECT id FROM reference.admin_district WHERE valid_to IS NULL AND id <> :d LIMIT 1"),
                                 {"d": district}).scalar())
    add(admin, elsewhere, name="ບ້ານ ເມືອງອື່ນ")
    add(admin, district, name="ບ້ານ ເມືອງນີ້")
    assert set(admin_list(admin, district)) == {"ບ້ານ ເມືອງນີ້"}


def test_a_rejected_village_can_be_corrected_and_returns_for_customers(admin, admin2, client, district) -> None:
    village = add(admin, district, name="ບ້ານ ສະກົດຜິດ").json()
    admin2.post(f"{ADMIN}/villages/{village['id']}/verification", json={"status": "REJECTED", "reason": "misspelt"})
    r = admin.patch(f"{ADMIN}/villages/{village['id']}", json={"name_lo": "ບ້ານ ສະກົດຖືກ", "reason": "spelling fixed"})
    assert r.status_code == 200 and r.json()["verification_status"] == "UNVERIFIED"
    assert village["id"] in {v["id"] for v in villages(client, district)}                  # back in customer lists
    assert admin2.post(f"{ADMIN}/villages/{village['id']}/verification",
                       json={"status": "VERIFIED", "reason": "checked"}).status_code == 200
    assert history(admin, "villages", village["id"]) == ["CREATED", "REJECTED", "CORRECTED", "VERIFIED"]


def test_only_platform_admins_list_every_village(noy, valuer, client, district) -> None:
    for user in (noy, valuer):
        assert user.get(f"{ADMIN}/districts/{district}/villages").status_code == 403
    assert client.get(f"{ADMIN}/districts/{district}/villages").status_code == 401


# --- searching every district (WP-0036) ----------------------------------------------------------

SEARCH = f"{ADMIN}/villages"


def found(user, q, **params):
    r = user.get(SEARCH, params={"q": q, **params})
    assert r.status_code == 200, r.text
    return [v["name_lo"] for v in r.json()]


@pytest.fixture
def two_districts(conn, district):
    other = str(conn.execute(text("""SELECT d.id FROM reference.admin_district d
                                     JOIN reference.admin_province p ON p.id = d.province_id
                                     WHERE d.valid_to IS NULL AND p.iso_3166_2 = 'LA-CH' ORDER BY d.name_en LIMIT 1""")).scalar())
    return district, other


def test_a_village_is_found_in_any_district_with_where_it_is_filed(admin, admin2, two_districts, conn) -> None:
    here, there = two_districts
    a = add(admin, here, name="ບ້ານ ໂພນສະຫວັນ", name_en="Phonsavan").json()
    b = add(admin, there, name="ບ້ານ ໂພນສະຫວັນເໜືອ", name_en="Phonsavan Neua").json()
    add(admin, there, name="ບ້ານ ນາໄຊ", name_en="Naxai")
    admin2.post(f"{ADMIN}/villages/{b['id']}/verification", json={"status": "REJECTED", "reason": "duplicate"})
    hits = admin.get(SEARCH, params={"q": "ໂພນສະຫວັນ"}).json()
    assert [h["id"] for h in hits] == [a["id"], b["id"]]                 # both districts; the rejected one too
    first = hits[0]
    assert first["district_id"] == here and first["province_id"] == _province(conn, here)
    assert first["province_name_en"] == "Vientiane Capital" and first["district_name_en"]
    assert hits[1]["verification_status"] == "REJECTED" and hits[1]["province_name_en"] == "Champasak"
    assert found(admin, "phonsavan neua") == ["ບ້ານ ໂພນສະຫວັນເໜືອ"]      # English, any case
    assert found(admin, "ໂພນສະຫວັນ", state="current") == ["ບ້ານ ໂພນສະຫວັນ"]
    assert found(admin, "ໂພນສະຫວັນ", state="rejected") == ["ບ້ານ ໂພນສະຫວັນເໜືອ"]


def test_exact_matches_come_first_then_prefixes_then_anywhere(admin, district) -> None:
    # English names chosen so alphabetical order is the reverse of match order: ranking, not sorting, decides.
    for name, en in (("ບ້ານ ນາໂພນ", "Alpha"), ("ບ້ານ ໂພນໃຕ້", "Mid"), ("ບ້ານ ໂພນ", "Zeta")):
        add(admin, district, name=name, name_en=en)
    assert found(admin, "ໂພນ") == ["ບ້ານ ໂພນ", "ບ້ານ ໂພນໃຕ້", "ບ້ານ ນາໂພນ"]   # "ບ້ານ" prefix ignored for ranking


def test_the_customary_ban_prefix_is_ignored_in_english_too(admin, district) -> None:
    for name, en in (("ບ້ານ ກ", "Aa Phon"), ("ບ້ານ ຂ", "Ban Phonxay"), ("ບ້ານ ຄ", "Ban Phon")):
        add(admin, district, name=name, name_en=en)
    assert found(admin, "phon") == ["ບ້ານ ຄ", "ບ້ານ ຂ", "ບ້ານ ກ"]       # exact, prefix, anywhere (alphabetical: ກ ຄ ຂ)


def test_codes_match_exactly_and_retired_villages_are_found(admin, district) -> None:
    v = add(admin, district, name="ບ້ານ ລະຫັດ", code="VT-0042").json()
    admin.post(f"{ADMIN}/villages/{v['id']}/retire", json={"valid_to": "2099-01-01", "reason": "merged"})
    hit = admin.get(SEARCH, params={"q": "VT-0042"}).json()
    assert [(h["id"], h["valid_to"]) for h in hit] == [(v["id"], "2099-01-01")]
    assert found(admin, "VT-004") == []                                   # codes are not substring-matched
    assert found(admin, "VT-0042", state="current") == []


def test_search_text_is_taken_literally(admin, district) -> None:
    add(admin, district, name="ບ້ານ 100%", name_en="Ban 100%")
    add(admin, district, name="ບ້ານ 1000", name_en="Ban 1000")
    add(admin, district, name="ບ້ານ a_b", name_en="Ban a_b")
    add(admin, district, name="ບ້ານ axb", name_en="Ban axb")
    assert found(admin, "100%") == ["ບ້ານ 100%"]                          # % is not a wildcard
    assert found(admin, "a_b") == ["ບ້ານ a_b"]                            # nor is _
    assert found(admin, "ບ້ານ   axb") == ["ບ້ານ axb"]                      # extra spaces collapse


def test_search_input_and_access_are_checked(admin, noy, valuer, client) -> None:
    assert admin.get(SEARCH, params={"q": "x"}).status_code == 422
    assert admin.get(SEARCH, params={"q": "  x "}).status_code == 422     # one character after trimming
    assert admin.get(SEARCH).status_code == 422
    assert admin.get(SEARCH, params={"q": "x" * 101}).status_code == 422
    for user in (noy, valuer):
        assert user.get(SEARCH, params={"q": "ບ້ານ"}).status_code == 403
    assert client.get(SEARCH, params={"q": "ບ້ານ"}).status_code == 401


def test_at_most_fifty_results(admin, district) -> None:
    for i in range(52):
        add(admin, district, name=f"ບ້ານ ຊຸດ {i:02d}")
    assert len(found(admin, "ຊຸດ")) == 50
