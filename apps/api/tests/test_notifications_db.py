"""In-app notifications (WP-0025) on real PostgreSQL, rolled back per test.

Each decision a person waits on tells them, in the decision's own transaction: an asset claim or
link request decided, a company mandate decided, a valuation review completed. Rows carry codes
only; a link only when the recipient can open it; only the recipient can see or mark them.
"""

import os
import uuid

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from proptech_api.asset import admin as asset_admin  # noqa: E402
from proptech_api.notifications.outbox import notify  # noqa: E402
from tests.evidence_support import PNG, scanner, store, upload  # noqa: E402,F401  (pytest fixtures)
from tests.profiles_support import (  # noqa: E402,F401  (pytest fixtures)
    User, admin, audit, client, conn, engine, idp, noy, other, valuer,
)
from tests.test_asset_requests_db import ask, owned  # noqa: E402,F401
from tests.test_assets_db import DECIDE_MANDATE, onboarded  # noqa: E402
from tests.test_valuation_db import analyst, land, price, three_prices, value, verify_asset  # noqa: E402,F401
from tests.test_valuation_review_db import case, decide, propose, worksheet  # noqa: E402

INBOX = "/api/v1/notifications"


def inbox(user):
    r = user.get(INBOX)
    assert r.status_code == 200, r.text
    return r.json()


def reviews(user):
    return [n for n in inbox(user)["items"] if n["kind"] == "VALUATION_REVIEWED"]   # `land` itself verified noy's claim


def decide_claim(admin, claim_id, decision, **kw):
    body = {"decision": decision, "evidence_ref": "checked against the deed", "reason": "deed checked", **kw}
    r = admin.post(f"/api/v1/admin/asset-claims/{claim_id}/decision", json=body)
    assert r.status_code == 200, r.text
    return r.json()


# --- link requests: a refusal never names the asset ------------------------------------------

def test_a_refused_link_request_is_announced_without_naming_the_asset(owned, other, noy, admin, client) -> None:
    request = ask(other).json()
    assert inbox(other) == {"unread": 0, "items": []}
    decide_claim(admin, request["id"], "REJECT")
    box = inbox(other)
    assert box["unread"] == 1
    (n,) = box["items"]
    assert (n["kind"], n["outcome"], n["link_type"], n["link_id"], n["read"]) == (
        "ASSET_REQUEST_DECIDED", "REJECTED", None, None, False)
    raw = other.get(INBOX).text
    assert owned["id"] not in raw and owned["asset_code"] not in raw                 # nothing about the asset leaks
    assert inbox(noy)["items"] == []                                                 # the owner hears nothing either


def test_an_accepted_link_request_links_to_the_asset_it_now_opens(owned, other, admin, store, scanner) -> None:
    request = ask(other).json()
    proof = upload(other, "ASSET_RELATIONSHIP", request["id"], "LAND_TITLE_DEED", PNG, "deed-copy.png").json()
    decide_claim(admin, request["id"], "VERIFY", evidence_document_ids=[proof["id"]])
    (n,) = inbox(other)["items"]
    assert (n["kind"], n["outcome"], n["link_type"], n["link_id"]) == (
        "ASSET_REQUEST_DECIDED", "VERIFIED", "ASSET", owned["id"])
    assert other.get(f"/api/v1/assets/{n['link_id']}").status_code == 200


def test_the_owner_learns_when_someone_is_linked_to_their_asset(owned, other, noy, admin, store, scanner) -> None:
    request = ask(other).json()
    proof = upload(other, "ASSET_RELATIONSHIP", request["id"], "LAND_TITLE_DEED", PNG, "deed-copy.png").json()
    decide_claim(admin, request["id"], "VERIFY", evidence_document_ids=[proof["id"]])
    (n,) = inbox(noy)["items"]
    assert (n["kind"], n["outcome"], n["link_type"], n["link_id"]) == ("ASSET_PARTY_ADDED", "VERIFIED", "ASSET", owned["id"])
    assert [x["kind"] for x in inbox(other)["items"]] == ["ASSET_REQUEST_DECIDED"]      # the newcomer is not told twice
    assert inbox(admin)["items"] == []


def test_requesting_again_for_my_company_does_not_announce_me_to_myself(owned, other, admin, store, scanner) -> None:
    org = other.create_org().json()                                                   # one person, two parties
    assert admin.post(f"/api/v1/admin/mandates/{org['my_mandate']['id']}/decision", json=DECIDE_MANDATE).status_code == 200
    for holder, name in ((None, "mine.png"), (org["id"], "company.png")):
        request = ask(other, holder=holder).json()
        proof = upload(other, "ASSET_RELATIONSHIP", request["id"], "LAND_TITLE_DEED", PNG, name).json()
        decide_claim(admin, request["id"], "VERIFY", evidence_document_ids=[proof["id"]])
    assert sorted(x["kind"] for x in inbox(other)["items"]) == ["ASSET_REQUEST_DECIDED"] * 2 + ["MANDATE_DECIDED"]


def test_a_party_whose_link_ended_is_not_told_who_joined(owned, other, noy, admin, store, scanner) -> None:
    claim = next(q for q in admin.get("/api/v1/admin/asset-claims").json() if q["asset_id"] == owned["id"])
    decide_claim(admin, claim["id"], "END")
    request = ask(other).json()
    proof = upload(other, "ASSET_RELATIONSHIP", request["id"], "LAND_TITLE_DEED", PNG, "deed-copy.png").json()
    decide_claim(admin, request["id"], "VERIFY", evidence_document_ids=[proof["id"]])
    assert [(x["kind"], x["outcome"]) for x in inbox(noy)["items"]] == [("ASSET_CLAIM_DECIDED", "ENDED")]


# --- claims on my own registration -------------------------------------------------------------

def test_a_decided_claim_tells_the_person_who_registered_it(owned, noy, other, admin) -> None:
    claim = next(q for q in admin.get("/api/v1/admin/asset-claims").json() if q["asset_id"] == owned["id"])
    decide_claim(admin, claim["id"], "REJECT")
    (n,) = inbox(noy)["items"]
    assert (n["kind"], n["outcome"], n["link_id"]) == ("ASSET_CLAIM_DECIDED", "REJECTED", None)   # no access left: no link
    assert inbox(other)["items"] == [] and inbox(admin)["items"] == []


def test_a_decision_and_its_notification_commit_together(owned, noy, admin, conn, monkeypatch) -> None:
    claim = next(q for q in admin.get("/api/v1/admin/asset-claims").json() if q["asset_id"] == owned["id"])

    def broken(*_a, **_k):
        raise RuntimeError("notification store down")
    monkeypatch.setattr(asset_admin, "notify", broken)
    try:
        r = admin.post(f"/api/v1/admin/asset-claims/{claim['id']}/decision",
                       json={"decision": "REJECT", "evidence_ref": "checked against the deed", "reason": "deed checked"})
        assert r.status_code == 500
    except RuntimeError:
        pass                                                                          # surfaced by the test client
    status = conn.execute(text("SELECT status FROM asset.party_relationship WHERE id = :i"), {"i": claim["id"]}).scalar()
    assert status == "CLAIMED"                                                        # no decision without its notice
    assert audit(conn, "ASSET_CLAIM_DECIDED") == 0


# --- mandates and reviews ----------------------------------------------------------------------

def test_a_decided_mandate_links_to_the_company(noy, admin) -> None:
    onboarded(noy)
    org = noy.create_org().json()
    r = admin.post(f"/api/v1/admin/mandates/{org['my_mandate']['id']}/decision", json=DECIDE_MANDATE)
    assert r.status_code == 200, r.text
    (n,) = inbox(noy)["items"]
    assert (n["kind"], n["outcome"], n["link_type"], n["link_id"]) == ("MANDATE_DECIDED", "VERIFIED", "ORGANIZATION", org["id"])


def test_a_completed_review_is_announced_and_a_returned_proposal_is_not(land, noy, admin, analyst, store, scanner, valuer) -> None:
    review = case(noy, land)
    doc = worksheet(valuer, review["id"])
    first = propose(valuer, review["id"], evidence_document_ids=[doc]).json()["proposals"][0]
    assert decide(analyst, first["id"], "RETURN", "price needs a second comparable").status_code == 200
    assert reviews(noy) == []                                                         # internal back-and-forth stays internal
    r = propose(valuer, review["id"], evidence_document_ids=[doc], reference_unit_price="950000")
    assert r.status_code == 201, r.text
    second = r.json()["proposals"][1]
    after = decide(analyst, second["id"]).json()
    issued = next(x for x in after["proposals"] if x["id"] == second["id"])["resulting_evaluation_id"]
    (n,) = reviews(noy)
    assert (n["kind"], n["outcome"], n["link_type"], n["link_id"]) == ("VALUATION_REVIEWED", "ISSUED", "EVALUATION", issued)
    assert noy.get(f"/api/v1/valuations/{issued}").status_code == 200


def test_a_declined_review_links_to_the_reason(land, noy, admin, analyst, valuer) -> None:
    review = case(noy, land)
    p = propose(valuer, review["id"], {"kind": "DECLINE", "decline_reason": "SITE_INSPECTION_NEEDED",
                                      "reason": "the site must be visited"}).json()["proposals"][0]
    declined = decide(analyst, p["id"]).json()["proposals"][0]["resulting_evaluation_id"]
    (n,) = reviews(noy)
    assert (n["outcome"], n["link_id"]) == ("DECLINED", declined)


# --- reading ------------------------------------------------------------------------------------

def test_only_the_recipient_can_mark_read_and_newest_comes_first(owned, other, noy, admin) -> None:
    request = ask(other).json()
    decide_claim(admin, request["id"], "REJECT")
    claim = next(q for q in admin.get("/api/v1/admin/asset-claims").json() if q["asset_id"] == owned["id"])
    decide_claim(admin, claim["id"], "REJECT")
    second = ask(other).json()                                                         # may ask again after a refusal
    decide_claim(admin, second["id"], "REJECT")
    box = inbox(other)
    assert box["unread"] == 2 and [n["kind"] for n in box["items"]] == ["ASSET_REQUEST_DECIDED"] * 2
    newest, oldest = box["items"]
    assert newest["created_at"] >= oldest["created_at"]
    assert noy.post(f"{INBOX}/{newest['id']}/read").status_code == 404                 # someone else's looks missing
    assert other.post(f"{INBOX}/{uuid.uuid4()}/read").status_code == 404
    assert other.post(f"{INBOX}/{newest['id']}/read").status_code == 204
    assert other.post(f"{INBOX}/{newest['id']}/read").status_code == 204               # idempotent
    box = inbox(other)
    assert box["unread"] == 1 and [n["read"] for n in box["items"]] == [True, False]
    assert other.post(f"{INBOX}/read-all").status_code == 204
    assert inbox(other)["unread"] == 0 and inbox(noy)["unread"] == 1                  # read-all is mine only


# --- the database guarantees ---------------------------------------------------------------------

def _row(conn, owned, noy_account, **kw):
    values = {"r": noy_account, "k": "ASSET_CLAIM_DECIDED", "o": "VERIFIED", "s": uuid.uuid4(), "lt": "ASSET",
              "li": owned["id"], **kw}
    return conn.execute(text("""INSERT INTO outbox.notification (recipient_account, kind, outcome, subject_id, link_type, link_id)
                                VALUES (:r, :k, :o, :s, :lt, :li) RETURNING id"""), values).scalar()


def _account(conn, username):
    return conn.execute(text("SELECT id FROM identity_projection.account WHERE subject = :u"), {"u": username}).scalar()


def test_the_database_refuses_links_on_refusals_and_edits_other_than_reading(owned, noy, conn) -> None:
    acct = _account(conn, "noy")
    for outcome in ("REJECTED", "ENDED", "REVOKED"):
        with pytest.raises(DBAPIError, match="notification_link_only_when_openable"), conn.begin_nested():
            _row(conn, owned, acct, o=outcome)
    with pytest.raises(DBAPIError, match="notification_link_pairs"), conn.begin_nested():
        _row(conn, owned, acct, lt=None)
    nid = _row(conn, owned, acct)
    for sql in ("UPDATE outbox.notification SET outcome = 'REJECTED', link_type = NULL, link_id = NULL WHERE id = :i",
                "UPDATE outbox.notification SET read_at = now(), recipient_account = gen_random_uuid() WHERE id = :i",
                "DELETE FROM outbox.notification WHERE id = :i", "TRUNCATE outbox.notification CASCADE"):
        with pytest.raises(DBAPIError, match="can only be marked read"), conn.begin_nested():
            conn.execute(text(sql), {"i": nid})
    conn.execute(text("UPDATE outbox.notification SET read_at = now() WHERE id = :i"), {"i": nid})
    with pytest.raises(DBAPIError, match="can only be marked read"), conn.begin_nested():
        conn.execute(text("UPDATE outbox.notification SET read_at = now() + interval '1 day' WHERE id = :i"), {"i": nid})


def test_notify_drops_links_it_may_not_carry_and_records_once(owned, noy, conn) -> None:
    acct, subject = _account(conn, "noy"), uuid.uuid4()
    notify(conn, acct, "ASSET_CLAIM_DECIDED", "REJECTED", subject, "ASSET", uuid.UUID(owned["id"]))
    notify(conn, acct, "ASSET_CLAIM_DECIDED", "REJECTED", subject, "ASSET", uuid.UUID(owned["id"]))
    rows = conn.execute(text("SELECT link_type, link_id FROM outbox.notification WHERE subject_id = :s"), {"s": subject}).all()
    assert [tuple(r) for r in rows] == [(None, None)]
