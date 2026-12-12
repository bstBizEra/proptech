"""Professional review of valuations that need a person (WP-0022) on real PostgreSQL, rolled back per test."""

import json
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

from tests.evidence_support import PDF, PNG, scanner, store, upload  # noqa: E402,F401  (pytest fixtures)
from tests.profiles_support import (  # noqa: E402,F401  (pytest fixtures)
    User, admin, audit, client, conn, engine, idp, noy, other, unit_ids, valuer,
)
from tests.test_assets_db import deed, onboarded, register  # noqa: E402
from tests.test_valuation_db import NEUTRAL, POOR, analyst, land, price, three_prices, value, verify_asset  # noqa: E402,F401

ISSUE = {"kind": "ISSUE", "reason": "three comparable sales on the same road", "criteria": NEUTRAL,
         "reference_unit_price": "1000000", "range_low_unit_price": "900000", "range_high_unit_price": "1150000",
         "building_value": "0", "confidence": "MEDIUM"}


def case(noy, land_asset, criteria=NEUTRAL):
    v = value(noy, land_asset, criteria).json()
    assert v["outcome"] == "REVIEW_REQUIRED", v
    return v


def worksheet(reviewer, evaluation_id, name="worksheet.pdf"):
    r = upload(reviewer, "EVALUATION", evaluation_id, "MARKET_EVIDENCE", PDF, name)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def propose(reviewer, evaluation_id, body=None, **kw):
    return reviewer.post(f"/api/v1/admin/valuations/{evaluation_id}/proposals", json={**(body or ISSUE), **kw})


def decide(reviewer, proposal_id, decision="APPROVE", reason="figures and evidence checked"):
    return reviewer.post(f"/api/v1/admin/valuation-proposals/{proposal_id}/decision",
                         json={"decision": decision, "reason": reason})


# --- the happy path, maker-checker --------------------------------------------------------------

def test_a_reviewer_proposes_another_approves_and_the_customer_sees_a_reviewed_figure(land, noy, admin, analyst, conn, valuer) -> None:
    review = case(noy, land)                                                          # no price evidence at all
    assert [x["id"] for x in valuer.get("/api/v1/admin/valuations").json()] == [review["id"]]
    r = propose(valuer, review["id"])
    assert r.status_code == 422 and r.json()["detail"]["code"] == "REVIEW_NEEDS_DOCUMENT"
    doc = worksheet(valuer, review["id"])
    stages = lambda who: [x["review_stage"] for x in who.get("/api/v1/admin/valuations").json()]   # noqa: E731
    assert stages(valuer) == stages(analyst) == ["NEEDS_PROPOSAL"]
    r = propose(valuer, review["id"], evidence_document_ids=[doc])
    assert r.status_code == 201, r.text
    proposal = r.json()["proposals"][0]
    # WP-0139: the other officer is told and sees the case as theirs to decide; the maker sees it waiting.
    assert (stages(valuer), stages(analyst)) == (["YOUR_PROPOSAL"], ["YOUR_DECISION"])
    told = [(n["kind"], n["outcome"]) for n in analyst.get("/api/v1/notifications").json()["items"]]
    assert ("VALUATION_PROPOSED", "RECEIVED") in told
    assert not [n for n in valuer.get("/api/v1/notifications").json()["items"] if n["kind"] == "VALUATION_PROPOSED"]
    # Hand-derived: 600.5 m² × 1,000,000 × 1.10 (paved main road; POI level LOW from the original request = 0%).
    assert {k: Decimal(proposal["preview"][k]) for k in ("indicative_value", "range_low_value", "range_high_value")} == {
        "indicative_value": Decimal("660550000"), "range_low_value": Decimal("594495000"),
        "range_high_value": Decimal("759632500")}
    assert proposal["proposed_by_me"] is True and proposal["preview"]["guard_band_overridden"] is False

    r = decide(valuer, proposal["id"])
    assert r.status_code == 403 and r.json()["detail"]["code"] == "MAKER_CHECKER"
    r = decide(analyst, proposal["id"])
    assert r.status_code == 200, r.text
    after = r.json()
    assert after["open"] is False and after["proposals"][0]["decision"] == "APPROVE"
    issued_id = after["proposals"][0]["resulting_evaluation_id"]

    v = noy.get(f"/api/v1/valuations/{issued_id}").json()
    assert (v["evaluation_type"], v["outcome"], v["confidence"], v["supersedes_id"]) == (
        "PROFESSIONAL_REVIEW", "ISSUED", "MEDIUM", review["id"])
    assert Decimal(v["indicative_value"]) == Decimal("660550000") and v["reproducible"] is True
    assert {"PROFESSIONAL_REVIEW_NOT_CERTIFICATION", "REVIEWER_PRICE", "LAND_ONLY"} <= set(v["limitations"])
    assert v["versions"]["review_proposal"] == proposal["id"] and v["disclaimer"]["lo"]
    assert v["snapshot"] == review["snapshot"]                                         # the same frozen facts
    assert v["criteria"] == {**NEUTRAL, "POI_PROXIMITY": review["criteria"]["POI_PROXIMITY"]}   # derived level kept
    history = noy.get(f"/api/v1/assets/{land['id']}/valuations").json()
    assert [(h["id"], h["superseded"]) for h in history] == [(issued_id, False), (review["id"], True)]
    assert valuer.get("/api/v1/admin/valuations").json() == []                          # the case left the queue
    assert noy.get(f"/api/v1/valuations/{review['id']}").json()["outcome"] == "REVIEW_REQUIRED"   # never rewritten
    assert (audit(conn, "VALUATION_REVIEW_PROPOSED"), audit(conn, "VALUATION_REVIEW_DECIDED")) == (1, 1)


def test_a_declined_case_tells_the_customer_why_and_shows_no_figure(land, noy, admin, analyst, conn, valuer) -> None:
    review = case(noy, land)
    p = propose(valuer, review["id"], {"kind": "DECLINE", "decline_reason": "SITE_INSPECTION_NEEDED",
                                      "reason": "no comparable sales; the site must be visited"}).json()["proposals"][0]
    assert p["preview"] is None
    issued = decide(analyst, p["id"]).json()["proposals"][0]["resulting_evaluation_id"]
    v = noy.get(f"/api/v1/valuations/{issued}").json()
    assert (v["outcome"], v["review_reason"], v["indicative_value"], v["evaluation_type"]) == (
        "DECLINED", "SITE_INSPECTION_NEEDED", None, "PROFESSIONAL_REVIEW")


def test_one_proposal_at_a_time_and_a_returned_one_can_be_redone(land, noy, admin, analyst, store, scanner, valuer) -> None:
    review = case(noy, land)
    doc = worksheet(valuer, review["id"])
    first = propose(valuer, review["id"], evidence_document_ids=[doc]).json()["proposals"][0]
    r = propose(analyst, review["id"], evidence_document_ids=[doc])
    assert r.status_code == 409 and r.json()["detail"]["code"] == "PROPOSAL_PENDING"
    after = decide(analyst, first["id"], "RETURN", "price too high for this road").json()
    assert after["open"] is True and after["pending_proposal_id"] is None
    assert decide(analyst, first["id"]).status_code == 409                             # decided once
    second = propose(analyst, review["id"], evidence_document_ids=[doc], reference_unit_price="950000").json()
    assert len(second["proposals"]) == 2 and second["pending_proposal_id"] == second["proposals"][1]["id"]


# --- figures beyond the automated limits ------------------------------------------------------

def test_buildings_are_valued_with_a_reviewer_building_value(noy, admin, analyst, conn, store, scanner, valuer) -> None:
    onboarded(noy)
    asset = register(noy, conn, title=deed(), asset_type="LAND_AND_BUILDING").json()
    verify_asset(noy, admin, conn, asset)
    assert noy.post(f"/api/v1/assets/{asset['id']}/buildings", json={"building_type": "HOUSE", "floor_count": 2}).status_code == 201
    review = case(noy, asset)
    seen = valuer.get(f"/api/v1/admin/valuations/{review['id']}/review").json()["buildings"]   # WP-0137: the valuer sees them
    assert [(b["building_type"], b["floor_count"]) for b in seen] == [("HOUSE", 2)]
    doc = worksheet(valuer, review["id"])
    r = propose(valuer, review["id"], evidence_document_ids=[doc])                     # building value 0 on a house
    assert r.status_code == 422 and r.json()["detail"]["code"] == "BUILDING_VALUE_MISMATCH"
    p = propose(valuer, review["id"], evidence_document_ids=[doc], building_value="200000000").json()["proposals"][0]
    assert Decimal(p["preview"]["indicative_value"]) == Decimal("860550000")           # 660,550,000 + 200,000,000
    v = noy.get(f"/api/v1/valuations/{decide(analyst, p['id']).json()['proposals'][0]['resulting_evaluation_id']}").json()
    assert Decimal(v["building_value"]) == Decimal("200000000") and "BUILDING_VALUE_BY_REVIEWER" in v["limitations"]
    assert "LAND_ONLY" not in v["limitations"] and v["reproducible"] is True


def test_land_cannot_carry_a_building_value(land, noy, admin, valuer) -> None:
    review = case(noy, land)
    r = propose(valuer, review["id"], evidence_document_ids=[worksheet(valuer, review["id"])], building_value="1000")
    assert r.status_code == 422 and r.json()["detail"]["code"] == "BUILDING_VALUE_MISMATCH"


def test_a_reviewer_may_exceed_the_guard_band_and_it_is_recorded(land, noy, admin, analyst, conn, valuer) -> None:
    three_prices(valuer, analyst, conn)
    review = case(noy, land, POOR)                                                     # automated: outside guard band
    assert review["review_reason"] == "ADJUSTMENTS_OUTSIDE_GUARD_BAND"
    p = propose(valuer, review["id"], evidence_document_ids=[worksheet(valuer, review["id"])], criteria=POOR).json()["proposals"][0]
    assert p["preview"]["guard_band_overridden"] is True
    v = noy.get(f"/api/v1/valuations/{decide(analyst, p['id']).json()['proposals'][0]['resulting_evaluation_id']}").json()
    assert "GUARD_BAND_OVERRIDDEN" in v["limitations"] and v["outcome"] == "ISSUED"


def test_proposals_are_validated(land, noy, admin, valuer) -> None:
    review = case(noy, land)
    doc = worksheet(valuer, review["id"])
    for bad in ({"range_low_unit_price": "1100000"},                                    # range must contain the price
                {"criteria": {**NEUTRAL, "UTILITIES": "SOLAR"}},
                {"criteria": {k: v for k, v in NEUTRAL.items() if k != "UTILITIES"}},
                {"decline_reason": "OUTSIDE_SCOPE"}):                                   # an issue is not a decline
        assert propose(valuer, review["id"], evidence_document_ids=[doc], **bad).status_code == 422, bad
    assert propose(valuer, review["id"], {"kind": "DECLINE", "reason": "x" * 5, "decline_reason": "OUTSIDE_SCOPE",
                                         "reference_unit_price": "1"}).status_code == 422


# --- independence, scope, closed cases -----------------------------------------------------------

def test_reviewers_cannot_work_cases_they_are_related_to(admin, analyst, conn, store, scanner, valuer) -> None:
    onboarded(valuer, "ທ່ານ ຜູ້ປະເມີນ")
    asset = register(valuer, conn, title=deed()).json()
    verify_asset(valuer, admin, conn, asset)                                           # the valuer owns this asset
    review = case(valuer, asset)
    r = propose(valuer, review["id"], evidence_document_ids=[worksheet(valuer, review["id"])])
    assert r.status_code == 403
    p = propose(analyst, review["id"], evidence_document_ids=[worksheet(analyst, review["id"], "w2.pdf")]).json()["proposals"][0]
    assert decide(valuer, p["id"]).status_code == 403                                   # nor decide them


def test_only_documents_of_this_case_can_be_cited(land, noy, admin, analyst, conn, valuer) -> None:
    review = case(noy, land)
    deed_doc = conn.execute(text("""SELECT document_id FROM evidence.document_link
                                    WHERE subject_type = 'TITLE' AND subject_id = :t"""), {"t": land["title"]["id"]}).scalar()
    first = propose(valuer, review["id"], evidence_document_ids=[str(deed_doc)])        # the deed it was valued on: in scope
    assert first.status_code == 201
    decide(analyst, first.json()["proposals"][0]["id"], "RETURN", "redo with a worksheet")
    obs = price(valuer, conn, "1000000", "Lao Valuers Co")                              # a document about something else
    foreign = upload(valuer, "PRICE_OBSERVATION", obs["id"], "MARKET_EVIDENCE").json()
    r = propose(valuer, review["id"], evidence_document_ids=[foreign["id"]])
    assert r.status_code == 422 and r.json()["detail"]["code"] == "DOCUMENT_NOT_CITABLE"


def test_a_case_superseded_by_a_new_request_is_closed(land, noy, admin, analyst, valuer) -> None:
    review = case(noy, land)
    p = propose(valuer, review["id"], evidence_document_ids=[worksheet(valuer, review["id"])]).json()["proposals"][0]
    case(noy, land)                                                                   # the customer asks again
    r = decide(analyst, p["id"])                                                       # cannot issue on a stale case
    assert r.status_code == 409 and r.json()["detail"]["code"] == "CASE_CLOSED"
    assert decide(analyst, p["id"], "RETURN", "superseded by a newer request").status_code == 200
    assert propose(valuer, review["id"], evidence_document_ids=[]).status_code == 409


def test_customers_cannot_reach_the_review_desk(land, noy, admin) -> None:
    review = case(noy, land)
    assert noy.get(f"/api/v1/admin/valuations/{review['id']}/review").status_code == 403
    assert propose(noy, review["id"]).status_code == 403
    assert upload(noy, "EVALUATION", review["id"], "MARKET_EVIDENCE").status_code == 404


# --- the database holds the line too ---------------------------------------------------------------

def test_the_database_enforces_maker_checker_and_append_only(land, noy, admin, analyst, conn, valuer) -> None:
    review = case(noy, land)
    p = propose(valuer, review["id"], evidence_document_ids=[worksheet(valuer, review["id"])]).json()["proposals"][0]
    maker = conn.execute(text("SELECT proposed_by_account FROM valuation.review_proposal WHERE id = :p"), {"p": p["id"]}).scalar()
    checker = conn.execute(text("SELECT id FROM identity_projection.account WHERE id <> :m LIMIT 1"), {"m": maker}).scalar()
    with pytest.raises(DBAPIError, match="review_decision_maker_checker"):
        with conn.begin_nested():
            conn.execute(text("""INSERT INTO valuation.review_decision (proposal_id, proposed_by_account, decision, reason,
                                 decided_by_account) VALUES (:p, :m, 'RETURN', 'self', :m)"""), {"p": p["id"], "m": maker})
    with pytest.raises(DBAPIError, match="foreign key"):                               # cannot lie about who proposed
        with conn.begin_nested():
            conn.execute(text("""INSERT INTO valuation.review_decision (proposal_id, proposed_by_account, decision, reason,
                                 decided_by_account) VALUES (:p, :c, 'RETURN', 'forged', :m)"""),
                         {"p": p["id"], "m": maker, "c": checker})
    for sql in ("UPDATE valuation.review_proposal SET reference_unit_price = 1 WHERE id = :p",
                "DELETE FROM valuation.review_proposal WHERE id = :p"):
        with pytest.raises(DBAPIError, match="immutable"):
            with conn.begin_nested():
                conn.execute(text(sql), {"p": p["id"]})
    decide(analyst, p["id"])
    with pytest.raises(DBAPIError, match="immutable"):
        with conn.begin_nested():
            conn.execute(text("UPDATE valuation.review_decision SET decision = 'RETURN' WHERE proposal_id = :p"), {"p": p["id"]})


def test_only_a_professional_review_can_decline(land, noy, conn) -> None:
    review = case(noy, land)
    row = dict(conn.execute(text("SELECT * FROM valuation.evaluation WHERE id = :i"), {"i": review["id"]}).one()._mapping)
    row.update(evaluation_no="EV-ZZZZZZZZ", supersedes_id=review["id"], outcome="DECLINED")
    cols = [k for k in row if k not in ("id", "created_at")]
    jsonb = ("snapshot", "criteria", "adjustments")
    with pytest.raises(DBAPIError, match="evaluation_declined_has_no_value"):
        with conn.begin_nested():
            conn.execute(text(f"""INSERT INTO valuation.evaluation ({", ".join(cols)}) VALUES
                                  ({", ".join(f"CAST(:{k} AS jsonb)" if k in jsonb else f":{k}" for k in cols)})"""),
                         {k: json.dumps(row[k]) if k in jsonb and row[k] is not None else row[k] for k in cols})


def test_an_issued_automated_figure_is_not_a_review_case(land, noy, admin, analyst, conn, valuer) -> None:
    three_prices(valuer, analyst, conn)
    issued = value(noy, land).json()
    assert issued["outcome"] == "ISSUED"
    r = propose(valuer, issued["id"], evidence_document_ids=[worksheet(valuer, issued["id"])])
    assert r.status_code == 409 and r.json()["detail"]["code"] == "CASE_CLOSED"
    assert valuer.get(f"/api/v1/admin/valuations/{issued['id']}/review").json()["open"] is False


def test_an_asset_waiting_for_review_cannot_be_archived(land, noy) -> None:
    """WP-0062 slice 3: archiving would hide a case a reviewer still has to decide."""
    case(noy, land)
    asset = noy.get(f"/api/v1/assets/{land['id']}").json()
    r = noy.post(f"/api/v1/assets/{land['id']}/archive", json={"reason": "No longer mine"},
                 headers={"If-Match": f'"{asset["record_version"]}"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_HAS_OPEN_VALUATION")
    assert noy.get(f"/api/v1/assets/{land['id']}").json()["status"] == "ACTIVE"
