"""Price map and price contributions (WP-0160): only verified prices from three contributors show, rounded and without
who gave them; a customer's price counts nowhere before a valuer verified it, and nobody else sees it or its files."""

import os

import pytest
from sqlalchemy import text

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from proptech_api.valuation import price_map  # noqa: E402
from tests.evidence_support import PDF, PNG, scanner, store, upload  # noqa: E402,F401  (pytest fixtures)
from tests.profiles_support import (  # noqa: E402,F401  (pytest fixtures)
    User, admin, audit, client, conn, engine, idp, noy, other, unit_ids, valuer,
)
from tests.test_assets_db import onboarded, register  # noqa: E402
from tests.test_valuation_db import analyst, district, price, verified_price  # noqa: E402,F401  (pytest fixtures)

MAP, MINE = "/api/v1/market/price-map", "/api/v1/my/price-contributions"


def contribution(conn, **over):
    return {"district_id": district(conn), "price_basis": "TRANSACTION", "unit_price": "9000000", "currency": "LAK",
            "observed_on": "2026-06-01", "note": "I sold my plot here", **over}


def three(valuer, analyst, conn):
    for unit, who in (("1111111", "Lao Valuers Co"), ("1234567", "Mekong Appraisal"), ("1345678", "Vientiane Survey")):
        verified_price(valuer, analyst, conn, unit, who)


def zone(user, conn):
    return user.get("/api/v1/admin/market/zone", params={"district_id": district(conn)}).json()


def test_a_district_shows_one_rounded_price_and_nothing_about_who_gave_it(client, noy, valuer, analyst, conn, store, scanner) -> None:
    assert client.get(MAP).status_code == 401
    onboarded(noy)
    for unit, who in (("1111111", "Lao Valuers Co"), ("1234567", "Mekong Appraisal")):
        verified_price(valuer, analyst, conn, unit, who)
    price(valuer, conn, "1345678", "Vientiane Survey")                                  # recorded, nobody checked it yet
    assert noy.get(MAP).json()["districts"] == []                                        # two verified prices are not enough
    verified_price(valuer, analyst, conn, "1345678", "Another Firm")
    r = noy.get(MAP)
    (d,) = r.json()["districts"]
    assert d["district"]["id"] == district(conn) and d["unit_price"] == "1200000" and d["mine"] is False
    assert set(d) == {"province", "district", "unit_price", "confidence", "mine"}
    assert "Mekong" not in r.text and "1234567" not in r.text and set(r.json()["disclaimer"]) == {"en", "lo"}
    assert noy.get(MAP, params={"currency": "USD"}).json()["districts"] == []


def test_private_assets_never_move_or_show_on_the_map(noy, other, valuer, analyst, conn, store, scanner) -> None:
    for u in (noy, other):
        onboarded(u)
    three(valuer, analyst, conn)
    before = other.get(MAP).json()
    register(noy, conn, asking_price="900000000", asking_currency="LAK")
    conn.execute(text("UPDATE asset.asset SET district_id = :d"), {"d": district(conn)})
    assert noy.get(MAP).json()["districts"][0]["mine"] is True
    assert other.get(MAP).json() == before                                                # someone else learns nothing


def test_a_contribution_counts_only_after_a_valuer_verified_it(noy, other, valuer, analyst, conn, store, scanner) -> None:
    for u in (noy, other):
        onboarded(u)
    three(valuer, analyst, conn)
    before = zone(valuer, conn)
    r = noy.post(MINE, json=contribution(conn))
    assert r.status_code == 201, r.text
    mine = r.json()
    assert mine["verification"] == "UNVERIFIED" and [x["id"] for x in noy.get(MINE).json()] == [mine["id"]]
    assert other.get(MINE).json() == []
    after = zone(valuer, conn)
    assert after["reference_unit_price"] == before["reference_unit_price"]
    assert after["excluded"] == [{"observation_id": mine["id"], "reason": "CONTRIBUTION_NOT_CHECKED"}]
    (row,) = [o for o in valuer.get("/api/v1/admin/price-observations").json() if o["from_user"]]
    assert (row["id"], row["source_class"]) == (mine["id"], "USER_REPORTED")

    doc = upload(noy, "PRICE_OBSERVATION", mine["id"], "MARKET_EVIDENCE", PDF, "contract.pdf").json()
    staff = upload(valuer, "PRICE_OBSERVATION", mine["id"], "MARKET_EVIDENCE", PNG, "desk-note.png").json()
    docs = {"subject_type": "PRICE_OBSERVATION", "subject_id": mine["id"]}
    assert [d["id"] for d in noy.get("/api/v1/documents", params=docs).json()] == [doc["id"]]
    assert noy.post(f"/api/v1/documents/{doc['id']}/url").status_code == 200
    assert noy.post(f"/api/v1/documents/{staff['id']}/url").status_code == 404             # the valuers' own files stay theirs
    assert other.get("/api/v1/documents", params=docs).status_code == 404
    assert other.post(f"/api/v1/documents/{doc['id']}/url").status_code == 404
    assert upload(other, "PRICE_OBSERVATION", mine["id"], "MARKET_EVIDENCE").status_code == 404

    assert valuer.post(f"/api/v1/admin/price-observations/{mine['id']}/decision", json={
        "decision": "VERIFY", "reason": "contract seen", "evidence_document_ids": [doc["id"]]}).status_code == 200
    assert zone(valuer, conn)["eligible_count"] == 4
    (seen,) = noy.get(MINE).json()
    assert seen["verification"] == "VERIFIED" and "contract seen" not in str(seen)
    assert upload(noy, "PRICE_OBSERVATION", mine["id"], "MARKET_EVIDENCE").status_code == 404   # decided: the evidence is closed
    notes = conn.execute(text("SELECT count(*) FROM audit.audit_event WHERE after::text LIKE '%I sold my plot%'")).scalar()
    assert notes == 0


def test_contribution_rules(client, noy, conn) -> None:
    assert client.post(MINE, json=contribution(conn)).status_code == 401
    assert noy.post(MINE, json=contribution(conn)).status_code == 428                      # no consent yet
    noy.onboard()
    for bad in ({"observed_on": "2099-01-01"}, {"unit_price": "0"}, {"price_basis": "APPRAISED"}, {"note": ""},
                {"district_id": "00000000-0000-0000-0000-000000000001"}, {"contributor": "Lao Valuers Co"}):
        assert noy.post(MINE, json=contribution(conn, **bad)).status_code == 422, bad
    for _ in range(price_map.CONTRIBUTIONS_PER_DAY):
        assert noy.post(MINE, json=contribution(conn)).status_code == 201
    assert noy.post(MINE, json=contribution(conn)).status_code == 429


def test_suggestions_are_land_posts_at_or_under_the_district_price(noy, admin, valuer, analyst, conn, store, scanner) -> None:
    onboarded(noy)
    three(valuer, analyst, conn)                                                          # the map shows 1,200,000 per m²
    where = unit_ids(conn, "Vientiane Capital", "Xaysetha")

    def post(title, **over):
        body = {"purpose": "SALE", "property_type": "LAND", "title": title, "body": "Flat land with road access on two sides.",
                "province_id": str(where.p), "district_id": str(where.d), "area_sqm": "100", "price": "100000000", "currency": "LAK",
                "price_per": "TOTAL", "contact_name": "Noy", "contact_phone": "+856 20 5555 1234", "contact_public": True, **over}
        p = noy.post("/api/v1/my/posts", json=body).json()
        r = admin.post(f"/api/v1/admin/posts/{p['id']}/decision", json={"version": p["version"], "decision": "APPROVE", "note": None})
        assert r.status_code == 200, r.text

    post("Under the price")                                                               # 1,000,000 per m²
    post("Asked per square metre", area_sqm=None, price="1300000", price_per="SQM")        # 1,170,000 as an asking price
    post("Over the price", price="150000000")
    post("Too cheap to be true", price="10000000")
    post("A house", property_type="LAND_AND_BUILDING")
    post("Another currency", currency="USD")
    post("No area", area_sqm=None)
    found = noy.get(MAP).json()["suggestions"]
    assert {(s["title"], s["unit_price"]) for s in found} == {("Under the price", "1000000.00"), ("Asked per square metre", "1300000.00")}
    assert "5555" not in str(found)


def test_the_kept_prices_are_worked_out_again_only_when_a_price_is_checked(noy, valuer, analyst, conn, store, scanner,
                                                                           monkeypatch) -> None:
    """WP-0164: a visit reads the prices already worked out; a newly checked price shows at the next visit."""
    onboarded(noy)
    three(valuer, analyst, conn)
    worked_out = []
    real = price_map.zone_market
    monkeypatch.setattr(price_map, "zone_market", lambda *a, **k: worked_out.append(a) or real(*a, **k))
    first = noy.get(MAP).json()
    assert noy.get(MAP).json() == first and len(worked_out) == 1
    verified_price(valuer, analyst, conn, "1900000", "Champa Land")
    verified_price(valuer, analyst, conn, "1900000", "Lao Survey")
    assert noy.get(MAP).json()["districts"][0]["unit_price"] != first["districts"][0]["unit_price"] and len(worked_out) == 2
