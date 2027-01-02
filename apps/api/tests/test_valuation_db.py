"""Indicative valuation of verified assets (WP-0021; VS-2: FR-VAL-01..05/07/08/10, FR-MKT-01..05, AB-03/07/08/09)."""

import hashlib
import os
from decimal import Decimal

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from proptech_api.valuation import router as val  # noqa: E402
from proptech_api.valuation import share  # noqa: E402
from tests.evidence_support import PDF, PNG, scanner, store, upload  # noqa: E402,F401  (pytest fixtures)
from tests.profiles_support import (  # noqa: E402,F401  (pytest fixtures)
    User, admin, audit, client, conn, engine, grant_valuer, idp, noy, other, unit_ids, valuer,
)
from tests.test_assets_db import deed, location, onboarded, register  # noqa: E402

NEUTRAL = {"ROAD_ACCESS": "PAVED_MAIN_ROAD", "CORNER_PLOT": "NO", "LAND_LEVEL": "LEVEL_WITH_ROAD",
           "FLOOD_EXPOSURE": "NONE_KNOWN", "PLOT_SHAPE": "REGULAR", "UTILITIES": "FULL"}
POOR = {"ROAD_ACCESS": "NO_LEGAL_ACCESS", "CORNER_PLOT": "NO", "LAND_LEVEL": "BELOW_ROAD_OVER_1M",
        "FLOOD_EXPOSURE": "FREQUENT", "PLOT_SHAPE": "IRREGULAR", "UTILITIES": "NONE"}


@pytest.fixture
def analyst(client, idp, valuer, conn):
    """A second valuer: a price recorded by one is decided by another."""
    return grant_valuer(conn, User(client, idp, "valuer-2"))


def district(conn):
    return str(unit_ids(conn, "Vientiane Capital", "Xaysetha").d)


def verify_asset(noy, admin, conn, asset, domains=("TITLE_IDENTITY", "LOCATION", "PARCEL_REGISTRY")):
    scan = upload(noy, "TITLE", asset["title"]["id"], "LAND_TITLE_DEED", PNG, "deed.png").json()
    claim = asset["my_relationships"][0]["id"]
    assert admin.post(f"/api/v1/admin/asset-claims/{claim}/decision", json={
        "decision": "VERIFY", "evidence_document_ids": [scan["id"]], "reason": "deed matches ID"}).status_code == 200
    seen = admin.get(f"/api/v1/admin/titles/{asset['title']['id']}").json()["verification"]   # WP-0121: send what was read
    for d in domains:
        assert admin.post(f"/api/v1/admin/titles/{asset['title']['id']}/verification", json={
            "domain": d, "status": "VERIFIED", "expected_status": seen.get(d, "UNVERIFIED"), "evidence_document_ids": [scan["id"]],
            "reason": "checked on deed"}).status_code == 204


@pytest.fixture
def land(noy, admin, conn, store, scanner):
    """noy's LAND asset in Xaysetha (no village), relationship and deed identity/location/area verified."""
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    verify_asset(noy, admin, conn, asset)
    return asset


def price(maker, conn, unit, contributor, source="APPRAISER_FIRM", basis="APPRAISED", village=None, **kw):
    body = {"district_id": district(conn), "village_id": village, "source_class": source, "price_basis": basis,
            "unit_price": unit, "currency": "LAK", "observed_on": "2026-06-01", "contributor": contributor,
            "source_reference": kw.pop("ref", "Report VR-2026-001"), **kw}
    r = maker.post("/api/v1/admin/price-observations", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def verified_price(maker, checker, conn, unit, contributor, **kw):
    obs = price(maker, conn, unit, contributor, **kw)
    doc = upload(maker, "PRICE_OBSERVATION", obs["id"], "MARKET_EVIDENCE", PDF, f"report-{contributor}.pdf").json()
    r = checker.post(f"/api/v1/admin/price-observations/{obs['id']}/decision",
                     json={"decision": "VERIFY", "reason": "report seen", "evidence_document_ids": [doc["id"]]})
    assert r.status_code == 200, r.text
    return obs


def three_prices(valuer, analyst, conn):
    for unit, who in (("1000000", "Lao Valuers Co"), ("1100000", "Mekong Appraisal"), ("1200000", "Vientiane Survey")):
        verified_price(valuer, analyst, conn, unit, who)


def me(user):
    return user.get("/api/v1/profile").json()["party_id"]


def value(user, asset, criteria=NEUTRAL, party=None):
    return user.post(f"/api/v1/assets/{asset['id']}/valuations",
                     json={"party_id": party or me(user), "criteria": criteria})


# --- eligibility: no admin review needed, but a value says what nobody checked (WP-0125) ------

def test_an_unreviewed_asset_is_valued_and_says_nobody_checked_it(noy, analyst, conn, valuer, store, scanner) -> None:
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    elig = noy.get(f"/api/v1/assets/{asset['id']}/valuation-eligibility").json()
    assert elig["blocked_parties"] == [] and elig["eligible_parties"][0]["missing"] == []
    assert set(elig["criteria"]) == set(NEUTRAL) and "POI_PROXIMITY" not in elig["criteria"]
    assert elig["disclaimer"]["lo"] and elig["disclaimer"]["en"].startswith("Indicative Asset Evaluation")
    three_prices(valuer, analyst, conn)
    r = value(noy, asset)
    assert r.status_code == 201, r.text
    v = r.json()
    assert {"UNVERIFIED_OWNERSHIP", "UNVERIFIED_DEED"} <= set(v["limitations"])
    assert v["snapshot"]["requesting_party"]["relationship_status"] == "CLAIMED"
    assert v["snapshot"]["deed"]["verification"]["PARCEL_REGISTRY"] == "UNVERIFIED"


def test_a_rejected_deed_field_still_blocks_with_what_is_missing(noy, admin, conn, store, scanner) -> None:
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    scan = upload(noy, "TITLE", asset["title"]["id"], "LAND_TITLE_DEED", PNG, "deed.png").json()
    assert admin.post(f"/api/v1/admin/titles/{asset['title']['id']}/verification", json={
        "domain": "PARCEL_REGISTRY", "status": "REJECTED", "expected_status": "UNVERIFIED",
        "evidence_document_ids": [scan["id"]], "reason": "area differs from the deed"}).status_code == 204
    elig = noy.get(f"/api/v1/assets/{asset['id']}/valuation-eligibility").json()
    assert elig["eligible_parties"] == [] and elig["blocked_parties"][0]["missing"] == ["DEED_PARCEL_REGISTRY_REJECTED"]
    assert value(noy, asset).json()["detail"]["missing"] == ["DEED_PARCEL_REGISTRY_REJECTED"]
    assert conn.execute(text("SELECT count(*) FROM valuation.evaluation")).scalar() == 0


def test_strangers_and_unknown_assets_get_404(land, other, conn) -> None:
    onboarded(other, "ທ້າວ ສົມໃຈ")
    assert other.get(f"/api/v1/assets/{land['id']}/valuation-eligibility").status_code == 404
    assert value(other, land).status_code == 404


def test_criteria_must_be_complete_and_known(land, noy, admin, analyst, conn, valuer) -> None:
    three_prices(valuer, analyst, conn)
    assert value(noy, land, {k: v for k, v in NEUTRAL.items() if k != "UTILITIES"}).status_code == 422
    assert value(noy, land, {**NEUTRAL, "UTILITIES": "SOLAR"}).status_code == 422
    assert value(noy, land, {**NEUTRAL, "POI_PROXIMITY": "HIGH"}).status_code == 422   # derived, never declared


# --- an issued valuation ---------------------------------------------------------------------

def test_an_issued_valuation_binds_every_input_and_reproduces(land, noy, admin, analyst, conn, valuer) -> None:
    three_prices(valuer, analyst, conn)
    r = value(noy, land)
    assert r.status_code == 201, r.text
    v = r.json()
    # Hand-derived (MKT-R1-1.0): three verified appraisals, equal weight → median 1.10M, P25 1.00M, P75 1.20M;
    # area 600.5 m²; one +10% adjustment (paved main road); POI level LOW (no POI near) → 0%.
    assert (v["outcome"], v["confidence"], v["currency"]) == ("ISSUED", "MEDIUM", "LAK")
    assert Decimal(v["reference_unit_price"]) == Decimal("1100000")
    assert Decimal(v["land_baseline"]) == Decimal("660550000")
    assert Decimal(v["indicative_value"]) == Decimal("726605000")
    assert (Decimal(v["range_low_value"]), Decimal(v["range_high_value"])) == (Decimal("660550000"), Decimal("792660000"))
    assert Decimal(v["building_value"]) == 0 and Decimal(v["eligible_area_sqm"]) == Decimal("600.5")
    assert {(a["criterion"], a["level"], a["rate"]) for a in v["adjustments"] if Decimal(a["rate"]) != 0} == {
        ("ROAD_ACCESS", "PAVED_MAIN_ROAD", "0.10")}
    assert v["criteria"]["POI_PROXIMITY"] == "LOW"
    assert v["versions"]["model"] == "R1-DETERMINISTIC-1.0" and v["versions"]["criteria_ruleset"] == "RS-MVP-1.0"
    assert v["versions"]["market_ruleset"] == "MKT-R1-1.0"
    stored = conn.execute(text("SELECT dataset_digest, eligible_count FROM valuation.market_dataset")).one()
    assert (v["versions"]["market_dataset"], stored.eligible_count) == (stored.dataset_digest, 3)
    assert v["market"]["zone_level"] == "DISTRICT" and v["market"]["confidence"] == "MEDIUM"
    assert {"SELF_DECLARED_CRITERIA", "NO_SITE_INSPECTION", "PROPOSED_METHOD_PARAMETERS", "LAND_ONLY",
            "ZONE_DISTRICT_NO_VILLAGE"} <= set(v["limitations"])
    assert not {"UNVERIFIED_OWNERSHIP", "UNVERIFIED_DEED"} & set(v["limitations"])      # reviewed facts say so
    assert v["snapshot"]["deed"]["ltd_number"] == "000001010030037" and v["reproducible"] is True
    assert v["disclaimer"]["en"].startswith("Indicative Asset Evaluation") and v["disclaimer"]["lo"]
    assert noy.get(f"/api/v1/valuations/{v['id']}").json() == v
    assert audit(conn, "VALUATION_REQUESTED") == 1


def test_a_later_edit_never_changes_an_issued_valuation(land, noy, admin, analyst, conn, valuer) -> None:
    three_prices(valuer, analyst, conn)
    first = value(noy, land).json()
    verified_price(valuer, analyst, conn, "5000000", "Outlier Estates")       # the market moves…
    again = noy.get(f"/api/v1/valuations/{first['id']}").json()
    assert again["indicative_value"] == first["indicative_value"] and again["reproducible"] is True
    second = value(noy, land).json()                                          # …a new valuation sees it
    assert second["supersedes_id"] == first["id"] and second["versions"]["market_dataset"] != first["versions"]["market_dataset"]
    history = noy.get(f"/api/v1/assets/{land['id']}/valuations").json()
    assert [(h["id"], h["superseded"]) for h in history] == [(second["id"], False), (first["id"], True)]


def test_the_asset_list_says_what_each_record_still_needs(land, noy, admin, analyst, conn, valuer) -> None:
    """WP-0167: Home shows one next step per record from the list alone, so the list carries what the page knows."""
    three_prices(valuer, analyst, conn)
    bare = register(noy, conn).json()
    outcome = value(noy, land).json()["outcome"]
    rows = {a["id"]: a for a in noy.get("/api/v1/assets").json()}
    for a in (land, bare):
        full = noy.get(f"/api/v1/assets/{a['id']}").json()
        assert (rows[a["id"]]["point"], rows[a["id"]]["site_facts"]) == (full["point"], full["site_facts"])
    assert (rows[land["id"]]["deed_files"], rows[land["id"]]["latest_valuation"]) == (1, outcome)
    assert (rows[bare["id"]]["deed_files"], rows[bare["id"]]["latest_valuation"]) == (0, None)


def test_answers_fill_unknown_site_facts_and_never_overwrite_known_ones(land, noy, admin, analyst, conn, valuer) -> None:
    """WP-0154: the owner answers each site question once; a fact they already recorded is kept."""
    three_prices(valuer, analyst, conn)
    before = noy.get(f"/api/v1/assets/{land['id']}").json()
    put = noy.put(f"/api/v1/assets/{land['id']}/site-facts", json={**before["site_facts"], "plot_shape": "IRREGULAR"},
                  headers={"If-Match": f'"{before['record_version']}"'})
    assert put.status_code == 200, put.text
    assert value(noy, land).status_code == 201                                 # answers PLOT_SHAPE = REGULAR
    after = noy.get(f"/api/v1/assets/{land['id']}").json()
    f = after["site_facts"]
    assert f["plot_shape"] == "IRREGULAR"
    assert [f[k] for k in ("road_access", "corner_plot", "land_level", "flood_exposure", "utility_electricity",
                           "utility_water")] == ["PAVED_MAIN_ROAD", "NO", "LEVEL_WITH_ROAD", "NONE_KNOWN", "YES", "YES"]
    assert after["record_version"] == put.json()["record_version"] + 1        # an open form reloads instead of erasing
    assert value(noy, land, POOR).status_code == 201                          # nothing unknown is left: no change
    assert noy.get(f"/api/v1/assets/{land['id']}").json()["record_version"] == after["record_version"]


def test_valuation_records_are_immutable(land, noy, admin, analyst, conn, valuer) -> None:
    three_prices(valuer, analyst, conn)
    v = value(noy, land).json()
    for sql in ("UPDATE valuation.evaluation SET indicative_value = 1 WHERE id = :i",
                "DELETE FROM valuation.evaluation WHERE id = :i",
                "UPDATE valuation.market_dataset SET reference_unit_price = 1",
                "DELETE FROM valuation.market_dataset"):
        with pytest.raises(DBAPIError, match="immutable"):
            with conn.begin_nested():
                conn.execute(text(sql), {"i": v["id"]})


def test_tampering_with_a_stored_input_is_detected(land, noy, admin, analyst, conn, valuer) -> None:
    three_prices(valuer, analyst, conn)
    v = value(noy, land).json()
    conn.execute(text("ALTER TABLE valuation.evaluation DISABLE TRIGGER evaluation_immutable"))
    conn.execute(text("UPDATE valuation.evaluation SET eligible_area_sqm = 700 WHERE id = :i"), {"i": v["id"]})
    conn.execute(text("ALTER TABLE valuation.evaluation ENABLE TRIGGER evaluation_immutable"))
    assert noy.get(f"/api/v1/valuations/{v['id']}").json()["reproducible"] is False


# --- no automated figure where it would be a guess --------------------------------------------

def test_too_little_evidence_goes_to_review_without_a_value(land, noy, admin, analyst, conn, valuer) -> None:
    verified_price(valuer, analyst, conn, "1000000", "Lao Valuers Co")
    verified_price(valuer, analyst, conn, "1100000", "Mekong Appraisal")
    v = value(noy, land).json()
    assert (v["outcome"], v["review_reason"], v["indicative_value"], v["range_low_value"]) == (
        "REVIEW_REQUIRED", "INSUFFICIENT_MARKET_EVIDENCE", None, None)
    assert [x["id"] for x in valuer.get("/api/v1/admin/valuations").json()] == [v["id"]]
    assert noy.get("/api/v1/admin/valuations").status_code == 403


def test_the_owner_is_told_first_and_every_valuer_hears_of_the_case(land, noy, admin, analyst, conn, valuer) -> None:
    """WP-0129 (fix E): no silent wait on either side of a case that needs a valuer."""
    verified_price(valuer, analyst, conn, "1000000", "Lao Valuers Co")
    url = f"/api/v1/assets/{land['id']}/valuation-eligibility"
    assert noy.get(url).json()["review_expected"] == ["INSUFFICIENT_MARKET_EVIDENCE"]   # said before asking
    v = value(noy, land).json()
    assert v["outcome"] == "REVIEW_REQUIRED"
    for staff in (valuer, analyst):
        items = staff.get("/api/v1/notifications").json()["items"]
        assert [(n["kind"], n["outcome"], n["link_id"]) for n in items if n["kind"] == "VALUATION_REVIEW_NEEDED"] ==             [("VALUATION_REVIEW_NEEDED", "RECEIVED", None)]
    assert not [n for n in noy.get("/api/v1/notifications").json()["items"] if n["kind"] == "VALUATION_REVIEW_NEEDED"]
    verified_price(valuer, analyst, conn, "1100000", "Mekong Appraisal")
    verified_price(valuer, analyst, conn, "1200000", "Vientiane Survey")
    assert noy.get(url).json()["review_expected"] == []                                  # enough evidence now


def test_stacked_adjustments_outside_the_guard_band_go_to_review(land, noy, admin, analyst, conn, valuer) -> None:
    three_prices(valuer, analyst, conn)
    v = value(noy, land, POOR).json()
    assert (v["outcome"], v["review_reason"], v["indicative_value"]) == ("REVIEW_REQUIRED", "ADJUSTMENTS_OUTSIDE_GUARD_BAND", None)


def test_buildings_go_to_review_until_a_cost_table_exists(noy, admin, analyst, conn, store, scanner, valuer) -> None:
    onboarded(noy)
    asset = register(noy, conn, title=deed(), asset_type="LAND_AND_BUILDING").json()
    verify_asset(noy, admin, conn, asset)
    three_prices(valuer, analyst, conn)
    v = value(noy, asset).json()
    assert (v["outcome"], v["review_reason"]) == ("REVIEW_REQUIRED", "BUILDING_VALUE_UNAVAILABLE")


def test_the_database_refuses_a_review_with_a_value(land, noy, admin, analyst, conn, valuer) -> None:
    verified_price(valuer, analyst, conn, "1000000", "Lao Valuers Co")
    v = value(noy, land).json()
    row = dict(conn.execute(text("SELECT * FROM valuation.evaluation WHERE id = :i"), {"i": v["id"]}).one()._mapping)
    row.update(id=None, evaluation_no="EV-ZZZZZZZZ", supersedes_id=None, indicative_value=Decimal("1"))
    cols = [k for k in row if k not in ("id", "created_at")]
    with pytest.raises(DBAPIError, match="evaluation_review_has_no_value"):
        with conn.begin_nested():
            conn.execute(text(f"""INSERT INTO valuation.evaluation ({", ".join(cols)}) VALUES
                                  ({", ".join(f"CAST(:{k} AS jsonb)" if k in ("snapshot", "criteria", "adjustments")
                                              else f":{k}" for k in cols)})"""),
                         {k: (__import__("json").dumps(row[k]) if k in ("snapshot", "criteria", "adjustments")
                              and row[k] is not None else row[k]) for k in cols})


# --- zones ------------------------------------------------------------------------------------

def test_village_evidence_first_then_the_district(noy, admin, analyst, conn, store, scanner, valuer) -> None:
    village = conn.execute(text("""
        INSERT INTO reference.admin_village (district_id, name_en, name_lo, village_code, valid_from, source_id, source_version)
        VALUES (:d, 'Test Village', 'ບ້ານທົດສອບ', '0001', '2019-01-01', 'TEST', 't') RETURNING id
    """), {"d": district(conn)}).scalar()
    onboarded(noy)
    loc = {**location(conn), "village_id": str(village), "village_missing_reason": None}
    asset = register(noy, conn, title=deed(), location=loc)
    asset = asset.json() if asset.status_code == 201 else pytest.fail(asset.text)
    verify_asset(noy, admin, conn, asset)
    three_prices(valuer, analyst, conn)                                         # district-wide evidence only
    v = value(noy, asset).json()
    assert v["market"]["zone_level"] == "DISTRICT" and "ZONE_DISTRICT_FALLBACK" in v["limitations"]
    for unit, who in (("2000000", "Village Firm A"), ("2100000", "Village Firm B"), ("2200000", "Village Firm C")):
        verified_price(valuer, analyst, conn, unit, who, village=str(village))
    v = value(noy, asset).json()
    assert v["market"]["zone_level"] == "VILLAGE" and Decimal(v["reference_unit_price"]) == Decimal("2100000")
    assert not {"ZONE_DISTRICT_FALLBACK", "ZONE_DISTRICT_NO_VILLAGE"} & set(v["limitations"])


# --- market evidence: maker-checker, evidence, poisoning ----------------------------------------

def test_prices_are_decided_once_by_another_analyst_on_cited_evidence(admin, analyst, conn, store, scanner, valuer) -> None:
    obs = price(valuer, conn, "1000000", "Lao Valuers Co")
    url = f"/api/v1/admin/price-observations/{obs['id']}/decision"
    doc = upload(valuer, "PRICE_OBSERVATION", obs["id"], "MARKET_EVIDENCE", PDF, "report.pdf").json()
    r = valuer.post(url, json={"decision": "VERIFY", "reason": "mine", "evidence_document_ids": [doc["id"]]})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "MAKER_CHECKER"
    assert admin.post(url, json={"decision": "VERIFY", "reason": "admin", "evidence_document_ids": [doc["id"]]}).status_code == 403
    r = analyst.post(url, json={"decision": "VERIFY", "reason": "no report attached"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "PRICE_NEEDS_DOCUMENT"
    assert analyst.post(url, json={"decision": "VERIFY", "reason": "report matches", "evidence_document_ids": [doc["id"]]}).status_code == 200
    assert analyst.post(url, json={"decision": "REJECT", "reason": "changed my mind"}).status_code == 409
    with pytest.raises(DBAPIError, match="decided once"):
        with conn.begin_nested():
            conn.execute(text("UPDATE valuation.price_observation SET unit_price = 1 WHERE id = :o"), {"o": obs["id"]})
    with pytest.raises(DBAPIError, match="immutable"):
        with conn.begin_nested():
            conn.execute(text("DELETE FROM valuation.price_observation WHERE id = :o"), {"o": obs["id"]})
    assert audit(conn, "PRICE_OBSERVATION_DECIDED") == 1


def test_the_database_enforces_maker_checker(admin, conn, valuer) -> None:
    obs = price(valuer, conn, "1000000", "Lao Valuers Co")
    maker = conn.execute(text("SELECT created_by_account FROM valuation.price_observation WHERE id = :o"), {"o": obs["id"]}).scalar()
    with pytest.raises(DBAPIError, match="price_observation_maker_checker"):
        with conn.begin_nested():
            conn.execute(text("""UPDATE valuation.price_observation SET verification = 'VERIFIED', decided_by_account = :m,
                                 decided_at = now(), decision_reason = 'self' WHERE id = :o"""), {"m": maker, "o": obs["id"]})


def test_listings_need_a_url_and_a_redacted_screenshot(admin, analyst, conn, store, scanner, valuer) -> None:
    bad = {"district_id": district(conn), "source_class": "SOCIAL_LISTING", "price_basis": "ASKING", "unit_price": "900000",
           "currency": "LAK", "observed_on": "2026-06-01", "contributor": "fb seller", "source_reference": "a post"}
    assert valuer.post("/api/v1/admin/price-observations", json=bad).status_code == 422
    obs = price(valuer, conn, "900000", "fb seller", source="SOCIAL_LISTING", basis="ASKING",
                ref="https://www.facebook.com/marketplace/item/123")
    shot = upload(valuer, "PRICE_OBSERVATION", obs["id"], "MARKET_EVIDENCE", PNG, "post.png").json()
    url = f"/api/v1/admin/price-observations/{obs['id']}/decision"
    r = analyst.post(url, json={"decision": "VERIFY", "reason": "post exists", "evidence_document_ids": [shot["id"]]})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "LISTING_NOT_REDACTED"
    r = analyst.post(url, json={"decision": "VERIFY", "reason": "post exists, phone blurred",
                                "evidence_document_ids": [shot["id"]], "redaction_confirmed": True})
    assert r.status_code == 200 and r.json()["redaction_confirmed"] is True


def test_unconfirmed_listings_never_count_and_one_source_is_one_vote(admin, analyst, conn, valuer) -> None:
    for i in range(3):
        price(valuer, conn, "5000000", f"seller {i}", source="SOCIAL_LISTING", basis="ASKING",
              ref=f"https://www.tiktok.com/@s/video/{i}")
    for name in ("Lao Valuers Co", "  LAO valuers  co ", "lao valuers co"):         # one firm, typed three ways
        price(valuer, conn, "1000000", name)
    zone = valuer.get("/api/v1/admin/market/zone", params={"district_id": district(conn)}).json()
    reasons = sorted(e["reason"] for e in zone["excluded"])
    assert reasons == ["EVIDENCE_NOT_CONFIRMED"] * 3 + ["SUPERSEDED_BY_SAME_CONTRIBUTOR"] * 2
    assert (zone["eligible_count"], zone["confidence"], zone["reference_unit_price"]) == (1, "INSUFFICIENT", None)
    assert not any(o["created_by_me"] for o in analyst.get("/api/v1/admin/price-observations").json())


def test_only_analysts_touch_market_evidence(noy, admin, conn, store, scanner, valuer) -> None:
    onboarded(noy)
    body = {"district_id": district(conn), "source_class": "USER_REPORTED", "price_basis": "TRANSACTION",
            "unit_price": "1", "observed_on": "2026-06-01", "contributor": "me", "source_reference": "my sale"}
    assert noy.post("/api/v1/admin/price-observations", json=body).status_code == 403
    obs = price(valuer, conn, "1000000", "Lao Valuers Co")
    assert upload(noy, "PRICE_OBSERVATION", obs["id"], "MARKET_EVIDENCE").status_code == 404
    assert noy.get("/api/v1/admin/market/zone", params={"district_id": district(conn)}).status_code == 403



def test_a_valuer_reads_the_post_behind_a_valuation_for_the_market_survey(noy, admin, analyst, conn, store, scanner,
                                                                          valuer) -> None:
    """WP-0149: the asset's post link and asking price prefill a price the valuer still records and another decides."""
    onboarded(noy)
    post = "https://www.facebook.com/groups/vientiane.land/posts/456"
    asset = register(noy, conn, title=deed(), source_url=post, asking_price="900000000", asking_currency="LAK").json()
    assert (asset["asking_price"], asset["asking_currency"]) == ("900000000.00", "LAK")
    verify_asset(noy, admin, conn, asset)
    v = value(noy, asset).json()
    lead = valuer.get(f"/api/v1/admin/valuations/{v['id']}/listing")
    assert lead.status_code == 200, lead.text
    assert (lead.json()["source_url"], lead.json()["asking_price"], lead.json()["district_id"]) == (
        post, "900000000.00", district(conn))
    assert noy.get(f"/api/v1/admin/valuations/{v['id']}/listing").status_code == 403       # valuers only
    assert valuer.get(f"/api/v1/admin/valuations/{asset['id']}/listing").status_code == 404
    assert conn.execute(text("SELECT count(*) FROM valuation.price_observation")).scalar() == 0  # reading records nothing

# --- privacy and pacing -----------------------------------------------------------------------

def test_a_valuation_is_private_to_the_requesting_party(land, noy, other, admin, analyst, conn, valuer) -> None:
    three_prices(valuer, analyst, conn)
    v = value(noy, land).json()
    onboarded(other, "ທ້າວ ສົມໃຈ")
    assert other.get(f"/api/v1/valuations/{v['id']}").status_code == 404
    assert valuer.get(f"/api/v1/admin/valuations/{v['id']}").json()["indicative_value"] == v["indicative_value"]


def test_repeated_requests_are_bounded(land, noy, admin, analyst, conn, monkeypatch, valuer) -> None:
    three_prices(valuer, analyst, conn)
    monkeypatch.setattr(val, "EVALUATIONS_PER_DAY", 2)
    assert value(noy, land).status_code == 201
    assert value(noy, land, POOR).status_code == 201                                   # review outcomes count too
    assert value(noy, land).status_code == 429


def test_a_price_is_verified_only_on_its_own_scan_clean_evidence(admin, analyst, conn, store, scanner, valuer) -> None:
    first = price(valuer, conn, "1000000", "Lao Valuers Co")
    second = price(valuer, conn, "1100000", "Mekong Appraisal")
    elsewhere = upload(valuer, "PRICE_OBSERVATION", first["id"], "MARKET_EVIDENCE", PDF, "first.pdf").json()
    r = analyst.post(f"/api/v1/admin/price-observations/{second['id']}/decision",
                     json={"decision": "VERIFY", "reason": "borrowed report", "evidence_document_ids": [elsewhere["id"]]})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "DOCUMENT_NOT_CITABLE"
    pending = analyst.get("/api/v1/admin/price-observations", params={"verification": "UNVERIFIED"}).json()
    assert {o["id"] for o in pending} == {first["id"], second["id"]}                     # nothing was decided


def test_an_archived_asset_cannot_be_valued(land, noy) -> None:
    """WP-0062 slice 3: no new valuation of an archived asset; restore it first."""
    v = noy.get(f"/api/v1/assets/{land['id']}").json()["record_version"]
    assert noy.post(f"/api/v1/assets/{land['id']}/archive", json={"reason": "Sold"},
                    headers={"If-Match": f'"{v}"'}).status_code == 200
    r = value(noy, land)
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_ARCHIVED")


# --- read-only share links (WP-0130, experience map fix F; threat model §12 U-1, U-2, U-4, U-5) ----------

ALLOWLIST = {"evaluation_no", "evaluation_type", "asset_type", "currency", "indicative_value", "range_low_value",
             "range_high_value", "confidence", "issued_at", "superseded", "eligible_area_sqm", "zone_name_lo",
             "zone_level", "criteria", "adjustments", "limitations", "reproducible", "disclaimer", "pledged", "expires_at"}


@pytest.fixture(autouse=True)
def fresh_share_budget():
    share._recent.clear()
    yield
    share._recent.clear()


def issued(noy, land, valuer, analyst, conn):
    three_prices(valuer, analyst, conn)
    r = value(noy, land)
    assert r.status_code == 201 and r.json()["outcome"] == "ISSUED", r.text
    return r.json()


def open_link(client, token):
    return client.post("/api/v1/shared-valuation", json={"token": token})


def test_a_lender_sees_only_the_allowlist_and_the_owner_sees_the_view(land, noy, other, client, valuer, analyst,
                                                                       conn) -> None:
    v = issued(noy, land, valuer, analyst, conn)
    url = f"/api/v1/valuations/{v['id']}/shares"
    assert other.post(url, json={}).status_code == 404                     # not theirs: same answer as unknown
    assert noy.post(url, json={"days": 31}).status_code == 422
    r = noy.post(url, json={"days": 7, "label": " Bank A "})
    assert r.status_code == 201, r.text
    s = r.json()
    assert (s["label"], s["active"], s["view_count"]) == ("Bank A", True, 0) and len(s["token"]) >= 43
    stored = conn.execute(text("SELECT token_sha256 FROM valuation.share WHERE id = :s"), {"s": s["id"]}).scalar()
    assert stored == hashlib.sha256(s["token"].encode()).hexdigest() != s["token"]   # only the hash is kept (U-1)

    seen = open_link(client, s["token"])                                    # no sign-in
    assert seen.status_code == 200, seen.text
    assert seen.headers["cache-control"] == "no-store"
    body = seen.json()
    assert set(body) == ALLOWLIST                                           # U-2: nothing beyond the allowlist
    assert (body["indicative_value"], body["range_low_value"], body["range_high_value"]) == (
        v["indicative_value"], v["range_low_value"], v["range_high_value"])
    assert body["asset_type"] == "LAND" and body["disclaimer"] == v["disclaimer"] and body["reproducible"] is True
    for private in (v["snapshot"]["deed"]["ltd_number"], v["party_name_lo"], v["asset_code"], v["asset_id"]):
        assert private not in seen.text

    listed = noy.get(url).json()
    assert [(x["id"], x["view_count"]) for x in listed] == [(s["id"], 1)] and listed[0]["last_viewed_at"]
    assert "token" not in listed[0]
    assert other.get(url).status_code == 404
    assert (audit(conn, "VALUATION_SHARE_CREATED"), audit(conn, "VALUATION_SHARE_VIEWED")) == (1, 1)


def test_a_loan_on_the_property_is_the_owners_record_and_a_lender_learns_only_that_it_exists(
        land, noy, other, client, valuer, analyst, conn) -> None:
    v = issued(noy, land, valuer, analyst, conn)
    token = noy.post(f"/api/v1/valuations/{v['id']}/shares", json={}).json()["token"]
    asset = f"/api/v1/assets/{land['id']}"
    url = f"{asset}/pledges"
    assert open_link(client, token).json()["pledged"] is False and noy.get(asset).json()["pledged"] is False

    loan = {"lender": " Bank B ", "pledged_on": "2026-01-05", "due_on": "2031-01-05"}
    assert noy.post(url, json={**loan, "due_on": "2025-01-05"}).status_code == 422
    assert noy.post(url, json={**loan, "lender": "  "}).status_code == 422
    added = noy.post(url, json=loan)
    assert added.status_code == 201 and added.json()["lender"] == "Bank B", added.text
    assert noy.get(url).json() == [added.json()]
    assert noy.get("/api/v1/assets").json()[0]["pledged"] is True
    seen = open_link(client, token)                                         # live, on a link made before the loan
    assert seen.json()["pledged"] is True and "Bank B" not in seen.text
    assert other.get(url).status_code == other.post(url, json=loan).status_code == 404
    kept = conn.execute(text("SELECT after::text FROM audit.audit_event WHERE action = 'PLEDGE_ADDED'")).scalar()
    assert "2026-01-05" in kept and "Bank B" not in kept

    version = noy.get(asset).json()["record_version"]
    archived = noy.post(f"{asset}/archive", json={"reason": "sold"}, headers={"If-Match": f'"{version}"'})
    assert archived.status_code == 200, archived.text
    assert client.delete(f"{url}/{added.json()['id']}", headers=noy.h()).status_code == noy.post(url, json=loan).status_code == 409
    noy.post(f"{asset}/restore", json={"reason": "kept"}, headers={"If-Match": f'"{version + 1}"'})
    assert client.delete(f"{url}/{added.json()['id']}", headers=noy.h()).status_code == 204
    assert client.delete(f"{url}/{added.json()['id']}", headers=noy.h()).status_code == 404
    assert noy.get(url).json() == [] and open_link(client, token).json()["pledged"] is False
    assert audit(conn, "PLEDGE_DELETED") == 1


def test_wrong_expired_and_revoked_links_get_the_same_answer(land, noy, other, client, valuer, analyst, conn) -> None:
    v = issued(noy, land, valuer, analyst, conn)
    url = f"/api/v1/valuations/{v['id']}/shares"
    expired, revoked = noy.post(url, json={}).json(), noy.post(url, json={}).json()
    conn.execute(text("UPDATE valuation.share SET created_at = now() - interval '10 days', "
                      "expires_at = now() - interval '1 day' WHERE id = :s"), {"s": expired["id"]})
    assert other.post(f"{url}/{revoked['id']}/revoke").status_code == 404
    r = noy.post(f"{url}/{revoked['id']}/revoke")
    assert r.status_code == 200 and r.json()["active"] is False and r.json()["revoked_at"]
    assert noy.post(f"{url}/{revoked['id']}/revoke").status_code == 200    # again: no change, no second event
    assert audit(conn, "VALUATION_SHARE_REVOKED") == 1

    answers = [open_link(client, t) for t in ("x" * 43, expired["token"], revoked["token"])]
    assert {a.status_code for a in answers} == {404}
    assert len({a.text for a in answers}) == 1                              # U-1: one answer for all three
    assert audit(conn, "VALUATION_SHARE_VIEWED") == 0
    assert {x["id"]: x["view_count"] for x in noy.get(url).json()} == {expired["id"]: 0, revoked["id"]: 0}


def test_only_a_current_issued_valuation_is_shared_and_live_links_are_capped(land, noy, client, valuer, analyst,
                                                                              conn) -> None:
    review = value(noy, land).json()                                        # no verified prices yet
    assert review["outcome"] == "REVIEW_REQUIRED"
    r = noy.post(f"/api/v1/valuations/{review['id']}/shares", json={})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "NOT_SHAREABLE"

    v = issued(noy, land, valuer, analyst, conn)
    url = f"/api/v1/valuations/{v['id']}/shares"
    links = [noy.post(url, json={}) for _ in range(share.ACTIVE_PER_EVALUATION)]
    assert {x.status_code for x in links} == {201}
    over = noy.post(url, json={})
    assert over.status_code == 409 and over.json()["detail"]["code"] == "SHARE_LIMIT"

    newer = value(noy, land).json()                                         # supersedes v
    assert newer["supersedes_id"] == v["id"]
    assert noy.post(url, json={}).json()["detail"]["code"] == "NOT_SHAREABLE"
    old = open_link(client, links[0].json()["token"]).json()
    assert old["superseded"] is True                                        # the lender learns a newer one exists
    wrong = noy.post(f"/api/v1/valuations/{newer['id']}/shares/{links[0].json()['id']}/revoke")
    assert wrong.status_code == 404                                         # a link is revoked only under its valuation
    assert open_link(client, links[1].json()["token"]).status_code == 200


def test_a_link_dies_with_its_creators_access(land, noy, client, valuer, analyst, conn) -> None:
    v = issued(noy, land, valuer, analyst, conn)
    token = noy.post(f"/api/v1/valuations/{v['id']}/shares", json={}).json()["token"]
    assert open_link(client, token).status_code == 200
    conn.execute(text("UPDATE identity_projection.account SET status = 'SUSPENDED' WHERE id = :a"),
                 {"a": noy.get("/api/v1/me").json()["account_id"]})
    assert open_link(client, token).status_code == 404
    assert audit(conn, "VALUATION_SHARE_VIEWED") == 1                       # the refused view left no trace


def test_link_lookups_are_budgeted_per_source(land, noy, client, valuer, analyst, conn, monkeypatch) -> None:
    v = issued(noy, land, valuer, analyst, conn)
    token = noy.post(f"/api/v1/valuations/{v['id']}/shares", json={}).json()["token"]
    monkeypatch.setattr(share, "LOOKUPS_PER_HOUR", 2)
    assert [open_link(client, t).status_code for t in (token, "y" * 43, token)] == [200, 404, 429]
