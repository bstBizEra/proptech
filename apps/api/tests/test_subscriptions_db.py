"""Subscriptions (WP-0163, ADR-0005): with no plan every service is open; an open plan closes its services to people
without a running subscription; only another administrator starts one; periods follow each other; the desk sees no names."""

import os

import pytest
from sqlalchemy import text

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from tests.profiles_support import (  # noqa: E402,F401  (pytest fixtures)
    User, admin, audit, client, conn, engine, idp, noy, other, unit_ids,
)
from tests.test_posts_db import MINE as POSTS, author, draft, notices  # noqa: E402,F401

PLANS, MINE, DESK = "/api/v1/plans", "/api/v1/my/subscriptions", "/api/v1/admin/subscriptions"


def plan(admin, *services, **over):
    r = admin.post("/api/v1/admin/plans", json={"name_lo": "ແຜນ", "name_en": "Plan", "services": services or ["POSTS"], "price": "50000", "currency": "LAK",
                                                "months": 1, "how_to_pay": "Transfer and write your code on it.", **over})
    assert r.status_code == 201, r.text
    return r.json()


def decide(admin, sub, decision="START", note=None):
    return admin.post(f"{DESK}/{sub['id']}/decision", json={"decision": decision, "note": note})


def post(user, draft):
    return user.post(POSTS, json=draft(video_link=None))


def test_a_service_closes_only_while_a_plan_sells_it(author, admin, draft, conn) -> None:
    assert author.get(PLANS).json() == [] and post(author, draft).status_code == 201         # nothing sold: open
    plan(admin, "PRICES")
    assert post(author, draft).status_code == 201                                              # another service
    assert author.get("/api/v1/market/price-map").json()["detail"]["code"] == "SUBSCRIPTION_NEEDED"
    sold = plan(admin, "POSTS", "LAND_PROJECTS")
    refused = post(author, draft)
    assert refused.status_code == 402 and refused.json()["detail"]["service"] == "POSTS"
    (mine, *_) = author.get(POSTS).json()                                                      # what exists stays readable
    plots = author.post(f"{POSTS}/{mine['id']}/plots", json={"plots": [{"number": "A-1", "area_sqm": "400"}]})
    assert plots.status_code == 402
    assert admin.post(f"/api/v1/admin/plans/{sold['id']}/close").status_code == 200
    assert post(author, draft).status_code == 201                                              # open again


def test_asking_paying_and_running(author, admin, draft, conn) -> None:
    admin.get("/api/v1/me")
    p = plan(admin)
    sub = author.post(MINE, json={"plan_id": p["id"]}).json()
    assert (sub["status"], sub["running"], len(sub["code"])) == ("REQUESTED", False, 8)
    assert author.post(MINE, json={"plan_id": p["id"]}).json()["code"] == sub["code"]          # asking twice is one request
    assert ("SUBSCRIPTION_REQUESTED", "RECEIVED", None) in notices(admin)
    assert post(author, draft).status_code == 402                                              # asking is not paying
    (waiting,) = admin.get(DESK).json()
    assert waiting["code"] == sub["code"] and "account_id" not in waiting and "decided_by" not in waiting
    started = decide(admin, sub).json()
    assert started["status"] == "ACTIVE" and started["running"]
    assert post(author, draft).status_code == 201
    assert ("SUBSCRIPTION_DECIDED", "VERIFIED", None) in notices(author)
    assert decide(admin, sub).status_code == 409                                               # one payment, one period

    again = author.post(MINE, json={"plan_id": p["id"]}).json()                              # renewing early loses no days
    assert again["id"] != sub["id"]
    renewed = decide(admin, again).json()
    assert renewed["starts_at"] == started["ends_at"] and not renewed["running"]

    conn.execute(text("UPDATE subscriptions.subscription SET starts_at = starts_at - INTERVAL '3 months', ends_at = ends_at - INTERVAL '3 months'"))
    assert post(author, draft).status_code == 402                                              # both periods are over


def test_closed_plan_keeps_its_subscribers(author, other, admin, draft) -> None:
    other.onboard()
    old = plan(admin)
    sub = author.post(MINE, json={"plan_id": old["id"]}).json()
    decide(admin, sub)
    admin.post(f"/api/v1/admin/plans/{old['id']}/close")
    new = plan(admin, price="90000")
    assert [x["price"] for x in author.get(PLANS).json()] == ["90000.00"]
    assert post(author, draft).status_code == 201 and post(other, draft).status_code == 402
    assert other.post(MINE, json={"plan_id": old["id"]}).status_code == 404
    assert admin.post(f"/api/v1/admin/plans/{old['id']}/close").status_code == 404
    assert new["id"] != old["id"]


def test_decline_stop_and_take_back(client, author, other, admin, draft) -> None:
    p = plan(admin)
    sub = author.post(MINE, json={"plan_id": p["id"]}).json()
    assert client.delete(f"{MINE}/{sub['id']}", headers=other.h()).status_code == 404
    assert decide(admin, sub, "DECLINE").status_code == 422                                    # the person must learn why
    assert decide(admin, sub, "DECLINE", "No payment arrived.").json()["status"] == "DECLINED"
    assert author.get(MINE).json()[0]["note"] == "No payment arrived."
    sub = author.post(MINE, json={"plan_id": p["id"]}).json()
    assert client.delete(f"{MINE}/{sub['id']}", headers=author.h()).status_code == 204
    assert decide(admin, sub).status_code == 409
    sub = author.post(MINE, json={"plan_id": p["id"]}).json()
    decide(admin, sub)
    assert client.delete(f"{MINE}/{sub['id']}", headers=author.h()).status_code == 404         # it runs to its end
    assert decide(admin, sub, "STOP", "The payment was returned.").json()["running"] is False
    assert post(author, draft).status_code == 402
    assert ("SUBSCRIPTION_DECIDED", "REJECTED", None) in notices(author)


def test_free_trial_once_then_paid(author, other, admin, draft, conn) -> None:
    other.onboard()
    assert author.post(MINE, json={"plan_id": plan(admin, "PRICES")["id"], "trial": True}).json()["detail"]["code"] == "TRIAL_USED"  # none offered
    p = plan(admin, trial_days=14)
    trial = author.post(MINE, json={"plan_id": p["id"], "trial": True})
    assert trial.status_code == 201, trial.text
    trial = trial.json()
    assert (trial["trial"], trial["running"]) == (True, True)
    assert conn.execute(text("SELECT ends_at - starts_at FROM subscriptions.subscription WHERE id = :i"), {"i": trial["id"]}).scalar().days == 14
    assert post(author, draft).status_code == 201 and post(other, draft).status_code == 402    # nobody had to decide it
    assert author.post(MINE, json={"plan_id": p["id"], "trial": True}).status_code == 409
    sub = author.post(MINE, json={"plan_id": p["id"]}).json()                                 # paying early loses no free days
    assert decide(admin, sub).json()["starts_at"] == trial["ends_at"]

    conn.execute(text("UPDATE subscriptions.subscription SET starts_at = starts_at - INTERVAL '2 months', ends_at = ends_at - INTERVAL '2 months'"))
    assert post(author, draft).status_code == 402                                              # the trial ends by itself
    again = plan(admin, "POSTS", "PRICES", trial_days=7)
    assert author.post(MINE, json={"plan_id": again["id"], "trial": True}).status_code == 409  # a new plan is not a new trial
    assert other.post(MINE, json={"plan_id": again["id"], "trial": True}).status_code == 201
    bad = {**{k: p[k] for k in ("name_lo", "name_en", "services", "price", "currency", "months", "how_to_pay")}, "trial_days": 30}
    assert admin.post("/api/v1/admin/plans", json=bad).status_code == 422


def test_who_may_sell_and_decide(author, admin) -> None:
    p = plan(admin)
    sub = author.post(MINE, json={"plan_id": p["id"]}).json()
    assert author.get(DESK).status_code == 403 and decide(author, sub).status_code == 403
    assert author.post(f"/api/v1/admin/plans/{p['id']}/close").status_code == 403
    assert author.post("/api/v1/admin/plans", json={}).status_code in (403, 422)
    admin.onboard()
    own = admin.post(MINE, json={"plan_id": p["id"]}).json()
    r = decide(admin, own)
    assert r.status_code == 403 and r.json()["detail"]["code"] == "MAKER_CHECKER"


def test_valuations_ask_for_a_subscription_before_anything_else(author, admin) -> None:
    plan(admin, "VALUATION")
    from proptech_api.valuation.router import USER_CRITERIA
    from proptech_api.valuation_engine import criteria as crit
    body = {"party_id": "00000000-0000-0000-0000-000000000001", "criteria": {k: next(iter(crit.CRITERIA[k])) for k in USER_CRITERIA}}
    r = author.post("/api/v1/assets/00000000-0000-0000-0000-000000000002/valuations", json=body)
    assert r.status_code == 402, r.text
