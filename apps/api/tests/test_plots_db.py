"""Plots of a land project (WP-0161): only the owner changes plots and reads who asked; one plot is never held twice;
contact details are erased when a request ends; nothing of a request is public."""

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
from tests.test_posts_db import MINE, PUBLIC, author, decide, draft, notices  # noqa: E402,F401

ASK = "/api/v1/my/plot-requests"
PHONE = "020 9999 8888"


def lot(number, **over):
    return {"number": number, "area_sqm": "400", "price": "200000000", "currency": "LAK", **over}


def ask(user, plot, **over):
    return user.post(ASK, json={"plot_id": plot["id"], "contact_name": "Somchit", "contact_phone": PHONE, "message": "Corner plot?", "share_contact": True, **over})


@pytest.fixture
def project(author, admin, draft):
    """A published post for sale with plots A-1, A-2 and A-10."""
    admin.get("/api/v1/me")
    post = author.post(MINE, json=draft(title="Riverside land project", video_link=None)).json()
    r = author.post(f"{MINE}/{post['id']}/plots", json={"plots": [lot("A-10"), lot("A-2", price=None, currency=None), lot("A-1")]})
    assert r.status_code == 201, r.text
    assert decide(admin, post).status_code == 200
    return {"id": post["id"], "plots": r.json()}


@pytest.fixture
def buyer(other):
    other.onboard()
    return other


def public_plots(client, project):
    return client.get(f"{PUBLIC}/{project['id']}/plots")


def test_plots_are_public_only_with_their_post(client, author, admin, draft, project) -> None:
    plots = public_plots(client, project).json()
    assert [p["number"] for p in plots] == ["A-1", "A-2", "A-10"]
    assert set(plots[0]) == {"id", "number", "area_sqm", "price", "currency", "state"}
    (card,) = client.get(PUBLIC, params={"with_plots": True}).json()
    assert (card["plots"], card["plots_available"]) == (3, 3)
    plain = author.post(MINE, json=draft(video_link=None)).json()
    decide(admin, plain)
    assert len(client.get(PUBLIC).json()) == 2 and len(client.get(PUBLIC, params={"with_plots": True}).json()) == 1
    author.put(f"{MINE}/{project['id']}", json=draft(video_link=None))              # an edited post waits for approval again
    assert public_plots(client, project).status_code == 404
    assert len(author.get(f"{MINE}/{project['id']}/plots").json()) == 3               # and keeps its plots


def test_a_request_is_accepted_and_the_plot_reserved(client, author, buyer, admin, project, conn) -> None:
    plot = project["plots"][0]
    r = ask(buyer, plot)
    assert r.status_code == 201, r.text
    assert (r.json()["status"], r.json()["plot_number"], r.json()["post_title"]) == ("SENT", "A-1", "Riverside land project")
    assert ("PLOT_REQUESTED", "RECEIVED", None) in notices(author)
    assert ask(buyer, plot).status_code == 409                                       # one open request for a plot
    assert PHONE not in public_plots(client, project).text
    (received,) = author.get(f"{MINE}/{project['id']}/plots").json()[0]["requests"]
    assert received["contact_phone"] == PHONE
    decision = f"{ASK}/{received['id']}/decision"
    for stranger in (buyer, admin):
        assert stranger.post(decision, json={"decision": "ACCEPT"}).status_code == 404
    assert author.post(decision, json={"decision": "ACCEPT"}).status_code == 204
    assert author.post(decision, json={"decision": "DECLINE"}).status_code == 409
    assert public_plots(client, project).json()[0]["state"] == "RESERVED"
    assert buyer.get(ASK).json()[0]["status"] == "ACCEPTED"
    assert ("PLOT_REQUEST_DECIDED", "VERIFIED", None) in notices(buyer)
    assert conn.execute(text("""SELECT count(*) FROM audit.audit_event WHERE resource_type LIKE 'plot%'
                                AND (coalesce(after::text, '') || coalesce(before::text, '')) ~ '9999|Somchit|Corner'""")).scalar() == 0


def test_contact_details_are_erased_when_a_request_ends(author, buyer, admin, project, conn) -> None:
    def kept():
        return conn.execute(text("SELECT count(*) FROM posts.plot_request WHERE num_nonnulls(contact_name, contact_phone, message) > 0")).scalar()

    a1, a2, a10 = project["plots"]
    declined, reserved, sold = (ask(buyer, p).json() for p in (a1, a2, a10))
    assert kept() == 3
    assert author.post(f"{ASK}/{declined['id']}/decision", json={"decision": "DECLINE"}).status_code == 204
    assert author.put(f"/api/v1/my/plots/{a10['id']}", json=lot("A-10", state="SOLD")).status_code == 200     # declines who still waits
    author.post(f"{ASK}/{reserved['id']}/decision", json={"decision": "ACCEPT"})
    assert kept() == 1
    assert author.put(f"/api/v1/my/plots/{a2['id']}", json=lot("A-2")).json()["state"] == "AVAILABLE"         # ends the reservation
    assert kept() == 0
    assert {r["status"] for r in buyer.get(ASK).json()} == {"DECLINED"}
    told = [n[1] for n in notices(buyer) if n[0] == "PLOT_REQUEST_DECIDED"]
    assert sorted(told) == ["REJECTED", "REJECTED", "REJECTED", "VERIFIED"]


def test_the_customer_takes_a_request_back(client, author, buyer, project) -> None:
    plot = project["plots"][0]
    request = ask(buyer, plot).json()
    author.post(f"{ASK}/{request['id']}/decision", json={"decision": "ACCEPT"})
    assert client.delete(f"{ASK}/{request['id']}", headers=author.h()).status_code == 404       # not the owner's to cancel
    assert client.delete(f"{MINE}/{project['id']}", headers=author.h()).status_code == 409       # a customer holds a plot
    assert client.delete(f"/api/v1/my/plots/{plot['id']}", headers=author.h()).status_code == 409
    assert client.delete(f"{ASK}/{request['id']}", headers=buyer.h()).status_code == 204
    assert client.delete(f"{ASK}/{request['id']}", headers=buyer.h()).status_code == 409
    assert public_plots(client, project).json()[0]["state"] == "AVAILABLE"
    assert ("PLOT_REQUESTED", "ENDED", None) in notices(author)
    assert client.delete(f"/api/v1/my/plots/{plot['id']}", headers=author.h()).status_code == 204
    assert client.delete(f"{MINE}/{project['id']}", headers=author.h()).status_code == 204


def test_a_project_with_sold_plots_can_be_closed(client, author, buyer, project) -> None:
    plot = project["plots"][0]
    request = ask(buyer, plot).json()
    author.post(f"{ASK}/{request['id']}/decision", json={"decision": "ACCEPT"})
    assert author.put(f"/api/v1/my/plots/{plot['id']}", json=lot("A-1", state="SOLD")).status_code == 200
    assert buyer.get(ASK).json()[0]["status"] == "ACCEPTED"                           # sold to the customer it was reserved for
    assert client.delete(f"{ASK}/{request['id']}", headers=buyer.h()).status_code == 409
    assert client.delete(f"{MINE}/{project['id']}", headers=author.h()).status_code == 204


def test_a_reserved_plot_is_not_given_to_a_second_customer(client, idp, author, buyer, project) -> None:
    second = User(client, idp, "second")
    second.onboard()
    ids = [ask(u, project["plots"][0]).json()["id"] for u in (buyer, second)]
    assert [author.post(f"{ASK}/{i}/decision", json={"decision": "ACCEPT"}).status_code for i in ids] == [204, 409]
    assert second.get(ASK).json()[0]["status"] == "SENT"                                 # still waiting, should the first fall through


def test_only_the_owner_changes_plots(client, author, buyer, admin, project) -> None:
    plot = f"/api/v1/my/plots/{project['plots'][0]['id']}"
    for user in (buyer, admin):
        assert user.get(f"{MINE}/{project['id']}/plots").status_code == 404
        assert user.post(f"{MINE}/{project['id']}/plots", json={"plots": [lot("B-1")]}).status_code == 404
        assert user.put(plot, json=lot("A-1", state="SOLD")).status_code == 404
        assert client.delete(plot, headers=user.h()).status_code == 404
    assert client.get(f"{MINE}/{project['id']}/plots").status_code == 401 and client.post(ASK, json={}).status_code == 401
    assert ask(author, project["plots"][0]).status_code == 422                        # one's own project


def test_what_plots_and_requests_refuse(client, idp, author, buyer, admin, draft, project) -> None:
    plots = f"{MINE}/{project['id']}/plots"
    for bad in ([lot("a-1")], [lot("B-1"), lot("b-1")]):
        r = author.post(plots, json={"plots": bad})
        assert r.status_code == 409 and r.json()["detail"]["code"] == "PLOT_NUMBER_TAKEN"
    for bad in ([], [lot("B-1", area_sqm="0")], [lot("B-1", currency=None)], [lot("B" * 21)], [lot("B-1", state="GONE")]):
        assert author.post(plots, json={"plots": bad}).status_code == 422
    assert author.put(f"/api/v1/my/plots/{project['plots'][0]['id']}", json=lot("A-2")).status_code == 409
    rent = author.post(MINE, json=draft(purpose="RENT", price_per="MONTH", video_link=None)).json()
    assert author.post(f"{MINE}/{rent['id']}/plots", json={"plots": [lot("B-1")]}).status_code == 422
    plot = project["plots"][0]
    assert ask(buyer, plot, share_contact=False).status_code == 422 and ask(buyer, plot, contact_phone="call me").status_code == 422
    assert ask(User(client, idp, "fresh"), plot).status_code == 428
    assert ask(User(client, idp, "unverified", verified=False), plot).status_code == 403
    for _ in range(10):
        client.delete(f"{ASK}/{ask(buyer, plot).json()['id']}", headers=buyer.h())
    assert ask(buyer, plot).status_code == 429                                       # cancelling does not give one back
