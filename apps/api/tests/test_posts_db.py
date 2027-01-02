"""Property posts (WP-0159): nothing is public before an administrator approved that version; only the author edits
or deletes; contact details stay out of lists, audit and notifications; budgets and expiry hold."""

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

MINE, PUBLIC, REVIEW = "/api/v1/my/posts", "/api/v1/posts", "/api/v1/admin/posts"
PHONE = "+856 20 5555 1234"


@pytest.fixture
def draft(conn):
    province, district, *_ = unit_ids(conn, "Vientiane Capital", "Chanthabuly")

    def make(**over):
        return {"purpose": "SALE", "property_type": "LAND", "title": "Land near the river", "body": "Flat land with road access on two sides.",
                "province_id": str(province), "district_id": str(district), "area_sqm": "800", "price": "1500000000", "currency": "LAK",
                "price_per": "TOTAL", "contact_name": "Noy", "contact_phone": PHONE, "contact_public": True,
                "video_link": "https://www.tiktok.com/@a/video/7301234567890123456?x=1", **over}
    return make


@pytest.fixture
def author(noy):
    noy.onboard()
    return noy


def decide(admin, post, decision="APPROVE", note=None, version=None):
    return admin.post(f"{REVIEW}/{post['id']}/decision", json={"version": version or post["version"], "decision": decision, "note": note})


def notices(user):
    return [(n["kind"], n["outcome"], n["link_id"]) for n in user.get("/api/v1/notifications").json()["items"]]


def test_a_post_is_public_only_after_approval(client, author, admin, draft, conn) -> None:
    admin.get("/api/v1/me")
    r = author.post(MINE, json=draft())
    assert r.status_code == 201, r.text
    post = r.json()
    assert (post["status"], post["version"], post["video_url"]) == ("PENDING", 1, "https://www.tiktok.com/@a/video/7301234567890123456")
    assert client.get(PUBLIC).json() == [] and client.get(f"{PUBLIC}/{post['id']}").status_code == 404
    assert notices(admin) == [("POST_RECEIVED", "RECEIVED", None)]
    assert [p["id"] for p in admin.get(REVIEW).json()] == [post["id"]]

    assert decide(admin, post).json()["status"] == "PUBLISHED"
    (card,) = client.get(PUBLIC).json()
    assert card["has_video"] and card["district"]["name_en"] and PHONE not in str(card)         # no contact in the list
    page = client.get(f"{PUBLIC}/{post['id']}").json()
    assert page["contact_phone"] == PHONE and page["video_embed_url"].startswith("https://www.tiktok.com/player/v1/")
    assert not {"author_account", "reviewed_by", "review_note", "status"} & set(page)
    assert notices(author) == [("POST_DECIDED", "VERIFIED", None)]
    assert conn.execute(text("SELECT expires_at - published_at = INTERVAL '90 days' FROM posts.post")).scalar()
    leaked = conn.execute(text("""SELECT count(*) FROM audit.audit_event WHERE resource_type = 'post'
                                  AND (coalesce(after::text, '') || coalesce(before::text, '')) ~ '5555|river'""")).scalar()
    assert leaked == 0


def test_filters_expiry_and_a_suspended_author(client, author, admin, draft, conn) -> None:
    for over in ({}, {"purpose": "RENT", "property_type": "CONDO", "price_per": "MONTH"}, {"purpose": "INVEST", "price": None, "currency": None, "price_per": None}):
        assert decide(admin, author.post(MINE, json=draft(**over)).json()).status_code == 200
    assert len(client.get(PUBLIC).json()) == 3
    assert [p["price_per"] for p in client.get(PUBLIC, params={"purpose": "RENT"}).json()] == ["MONTH"]
    assert len(client.get(PUBLIC, params={"property_type": "LAND"}).json()) == 2
    assert client.get(PUBLIC, params={"province_id": "00000000-0000-0000-0000-000000000000"}).json() == []
    conn.execute(text("UPDATE posts.post SET expires_at = now() WHERE purpose = 'RENT'"))
    assert len(client.get(PUBLIC).json()) == 2
    assert [p["expired"] for p in author.get(MINE).json() if p["purpose"] == "RENT"] == [True]
    conn.execute(text("UPDATE identity_projection.account SET status = 'SUSPENDED' WHERE subject = 'noy'"))
    assert client.get(PUBLIC).json() == []


def test_an_edit_goes_offline_and_a_stale_approval_is_refused(client, author, admin, draft) -> None:
    admin.get("/api/v1/me")
    post = author.post(MINE, json=draft()).json()
    edited = author.put(f"{MINE}/{post['id']}", json=draft(title="Something else entirely", video_link=None)).json()
    assert (edited["version"], edited["video_url"]) == (2, None)
    stale = decide(admin, post)
    assert stale.status_code == 409 and stale.json()["detail"]["code"] == "DECISION_STALE"
    assert decide(admin, edited).status_code == 200
    assert author.put(f"{MINE}/{post['id']}", json=draft()).json()["status"] == "PENDING"
    assert client.get(PUBLIC).json() == []
    assert len(notices(admin)) == 3                                   # each version is announced


def test_reject_take_down_and_maker_checker(client, author, admin, draft) -> None:
    post = author.post(MINE, json=draft()).json()
    assert decide(admin, post, "REJECT").status_code == 422           # the author must learn why
    assert decide(admin, post).status_code == 200
    down = decide(admin, post, "REJECT", "The land is already sold.")
    assert down.json()["status"] == "REJECTED" and client.get(PUBLIC).json() == []
    assert author.get(MINE).json()[0]["review_note"] == "The land is already sold."
    assert decide(admin, post).status_code == 409                     # a rejected version is not revived; the author edits
    admin.onboard()
    own = admin.post(MINE, json=draft()).json()
    r = decide(admin, own)
    assert r.status_code == 403 and r.json()["detail"]["code"] == "MAKER_CHECKER"


def test_only_the_author_edits_and_deletes(client, author, other, admin, draft, conn) -> None:
    post = author.post(MINE, json=draft()).json()
    other.onboard()
    assert other.get(MINE).json() == []
    assert other.put(f"{MINE}/{post['id']}", json=draft()).status_code == 404
    for user in (other, admin):
        assert user.client.delete(f"{MINE}/{post['id']}", headers=user.h()).status_code == 404
    assert other.get(REVIEW).status_code == 403 and decide(other, post).status_code == 403
    assert client.post(MINE, json=draft()).status_code == 401 and client.get(REVIEW).status_code == 401
    assert client.delete(f"{MINE}/{post['id']}", headers=author.h()).status_code == 204
    assert conn.execute(text("SELECT count(*) FROM posts.post")).scalar() == 0
    assert audit(conn, "POST_DELETED") == 1


@pytest.mark.parametrize("over", [
    {"contact_public": False}, {"contact_phone": "call me"}, {"title": "abc"}, {"body": "short"}, {"price": None},
    {"price": "-1"}, {"price_per": "MONTH"}, {"purpose": "RENT"}, {"status": "PUBLISHED"},
    {"province_id": "00000000-0000-0000-0000-000000000000"}, {"video_link": "https://evil.example/v"},
])
def test_what_a_post_refuses(author, draft, conn, over) -> None:
    assert author.post(MINE, json=draft(**over)).status_code == 422
    assert conn.execute(text("SELECT count(*) FROM posts.post")).scalar() == 0


def test_a_post_needs_consents_a_verified_account_and_stays_in_budget(client, idp, author, draft) -> None:
    assert User(client, idp, "fresh").post(MINE, json=draft()).status_code == 428
    assert User(client, idp, "unverified", verified=False).post(MINE, json=draft()).status_code == 403
    for _ in range(10):
        r = author.post(MINE, json=draft(video_link=None))
        assert client.delete(f"{MINE}/{r.json()['id']}", headers=author.h()).status_code == 204
    assert author.post(MINE, json=draft()).status_code == 429         # deleting does not give one back
