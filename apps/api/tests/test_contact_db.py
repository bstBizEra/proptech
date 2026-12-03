"""Public contact channel (WP-0056): anyone may send with consent; only platform admins read and close;
budgets hold; the spam trap keeps nothing; data expires after 12 months and the audit holds no message."""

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
    admin, audit, client, conn, engine, idp, noy,
)

from proptech_api.contact import router as contact_router  # noqa: E402
from proptech_api.contact.purge import purge_expired  # noqa: E402

SEND = "/api/v1/contact"


@pytest.fixture(autouse=True)
def fresh_source_budget():
    """The per-source budget lives in memory (WP-0058); each test starts with an empty one."""
    contact_router._recent.clear()
    yield
    contact_router._recent.clear()
INBOX = "/api/v1/admin/contact"


def enquiry(**over):
    body = {"name": "ນາງ ທົດສອບ", "reach": "test@example.test", "topic": "developer",
            "message": "We are planning a land subdivision and would like to talk.", "lang": "lo", "consent": True}
    return {**body, **over}


def count(conn) -> int:
    return conn.execute(text("SELECT count(*) FROM contact.enquiry")).scalar()


def test_anyone_sends_with_consent_and_an_admin_reads_and_closes(client, admin, noy, conn) -> None:
    r = client.post(SEND, json=enquiry(organisation="  Example Co  "))
    assert r.status_code == 202, r.text
    assert r.json() == {"received": True}

    assert noy.get(INBOX).status_code == 403                       # customers never read the inbox
    assert client.get(INBOX).status_code == 401                    # nor does anyone signed out
    items = admin.get(INBOX).json()
    assert len(items) == 1 and items[0]["organisation"] == "Example Co" and items[0]["topic"] == "developer"
    first = items[0]

    done = admin.post(f"{INBOX}/{first['id']}/handled")
    assert done.status_code == 200 and done.json()["handled_at"]
    assert admin.get(INBOX).json() == []
    assert [e["id"] for e in admin.get(INBOX, params={"status": "HANDLED"}).json()] == [first["id"]]
    assert admin.post(f"{INBOX}/{first['id']}/handled").status_code == 404     # closes once
    assert audit(conn, "contact.enquiry.handled") == 1
    leaked = conn.execute(text("SELECT count(*) FROM audit.audit_event WHERE action = 'contact.enquiry.handled' "
                               "AND (coalesce(after::text, '') LIKE '%subdivision%' OR coalesce(before::text, '') LIKE '%example.test%')")).scalar()
    assert leaked == 0                                                       # the audit names the action, not the message


def test_no_consent_no_message_and_unknown_fields_are_refused(client, conn) -> None:
    assert client.post(SEND, json=enquiry(consent=False)).status_code == 422
    body = enquiry(); del body["consent"]
    assert client.post(SEND, json=body).status_code == 422
    assert client.post(SEND, json=enquiry(message="short")).status_code == 422
    assert client.post(SEND, json=enquiry(ip="1.2.3.4")).status_code == 422          # nothing beyond the listed fields
    assert client.post(SEND, json=enquiry(topic="marketing")).status_code == 422
    assert count(conn) == 0


def test_the_spam_trap_answers_like_success_and_keeps_nothing(client, conn) -> None:
    r = client.post(SEND, json=enquiry(website="http://spam.example"))
    assert r.status_code == 202 and r.json() == {"received": True}
    assert count(conn) == 0


def test_one_sender_is_limited_per_day_and_the_site_per_hour(client, conn) -> None:
    for _ in range(3):
        assert client.post(SEND, json=enquiry(reach="Same@Example.test")).status_code == 202
    assert client.post(SEND, json=enquiry(reach="same@example.test")).status_code == 429   # case does not dodge it
    conn.execute(text("""INSERT INTO contact.enquiry (name, reach, topic, message, lang, consent_version)
                         SELECT 'n', 'bulk' || g || '@example.test', 'other', 'a message long enough', 'en', 'CONTACT-2026-11'
                         FROM generate_series(1, 297) g"""))
    assert client.post(SEND, json=enquiry(reach="fresh@example.test")).status_code == 429   # 300 in the hour


def test_a_client_cannot_rotate_its_own_forwarded_header(client, conn, monkeypatch) -> None:
    """WP-0113 PT-01: without a configured trusted proxy the socket peer is the source, so a client that
    writes a new X-Forwarded-For on every request is still one source."""
    monkeypatch.delenv("TRUSTED_PROXIES", raising=False)
    for i in range(5):
        r = client.post(SEND, json=enquiry(reach=f"rot{i}@example.test"), headers={"X-Forwarded-For": f"203.0.113.{i}"})
        assert r.status_code == 202, r.text
    assert client.post(SEND, json=enquiry(reach="rot9@example.test"), headers={"X-Forwarded-For": "203.0.113.99"}).status_code == 429


def test_one_network_source_cannot_use_up_the_channel(client, conn, monkeypatch) -> None:
    """WP-0058: five messages per source per hour, whatever reach they claim; other sources still get through.
    The test client stands in for a configured trusted proxy (WP-0113)."""
    monkeypatch.setenv("TRUSTED_PROXIES", "testclient")
    for i in range(5):
        r = client.post(SEND, json=enquiry(reach=f"bot{i}@example.test"), headers={"X-Forwarded-For": "203.0.113.7"})
        assert r.status_code == 202, r.text
    assert client.post(SEND, json=enquiry(reach="bot9@example.test"), headers={"X-Forwarded-For": "203.0.113.7"}).status_code == 429
    # The rightmost entry is the one the nearest proxy added: a client-written first entry does not dodge it.
    spoofed = {"X-Forwarded-For": "198.51.100.1, 203.0.113.7"}
    assert client.post(SEND, json=enquiry(reach="bot10@example.test"), headers=spoofed).status_code == 429
    other = client.post(SEND, json=enquiry(reach="real@example.test"), headers={"X-Forwarded-For": "192.0.2.44"})
    assert other.status_code == 202
    assert conn.execute(text("SELECT count(*) FROM contact.enquiry")).scalar() == 6     # no address stored anywhere
    assert conn.execute(text("""SELECT count(*) FROM information_schema.columns WHERE table_schema = 'contact'
                                AND column_name ILIKE ANY (ARRAY['%ip%', '%addr%', '%source%'])""")).scalar() == 0


def test_messages_expire_after_twelve_months(client, admin, conn) -> None:
    conn.execute(text("""INSERT INTO contact.enquiry (name, reach, topic, message, lang, consent_version, received_at, expires_at)
                         VALUES ('old', 'old@example.test', 'owner', 'an old message here', 'en', 'CONTACT-2026-11',
                                 now() - INTERVAL '13 months', now() - INTERVAL '1 month')"""))
    assert purge_expired(conn) == 1                                  # the daily job deletes it (WP-0058)
    assert conn.execute(text("SELECT count(*) FROM contact.enquiry WHERE name = 'old'")).scalar() == 0
    conn.execute(text("""INSERT INTO contact.enquiry (name, reach, topic, message, lang, consent_version, received_at, expires_at)
                         VALUES ('old2', 'old2@example.test', 'owner', 'an old message here', 'en', 'CONTACT-2026-11',
                                 now() - INTERVAL '13 months', now() - INTERVAL '1 month')"""))
    assert admin.get(INBOX).json() == []                            # reading the inbox also deletes it
    assert conn.execute(text("SELECT count(*) FROM contact.enquiry WHERE name = 'old2'")).scalar() == 0
    assert purge_expired(conn) == 0
    with pytest.raises(DBAPIError):                                  # nobody can keep one longer than 12 months
        with conn.begin_nested():
            conn.execute(text("""INSERT INTO contact.enquiry (name, reach, topic, message, lang, consent_version, expires_at)
                                 VALUES ('n', 'x@example.test', 'owner', 'a message long enough', 'en', 'CONTACT-2026-11',
                                         now() + INTERVAL '2 years')"""))


# --- WP-0057: administrators are told, without the sender's details ----------------------------------

def notices(user) -> list[dict]:
    return [n for n in user.get("/api/v1/notifications").json()["items"] if n["kind"] == "CONTACT_RECEIVED"]


def test_each_new_message_notifies_active_admins_only_and_names_no_sender(client, admin, noy) -> None:
    admin.get("/api/v1/me")                      # signed in: the account now carries the IdP's platform_admin role
    noy.get("/api/v1/me")
    assert client.post(SEND, json=enquiry(reach="first@example.test")).status_code == 202
    assert client.post(SEND, json=enquiry(reach="second@example.test")).status_code == 202
    got = notices(admin)
    assert len(got) == 2 and {n["outcome"] for n in got} == {"RECEIVED"}
    assert all(n["link_type"] is None and n["link_id"] is None for n in got)
    assert "example.test" not in str(got) and "ທົດສອບ" not in str(got)     # the notice carries no sender details
    assert notices(noy) == []                                                # customers are never told
    assert client.post(SEND, json=enquiry(website="http://bot.example")).status_code == 202
    assert len(notices(admin)) == 2                                          # the spam trap notifies no one


# --- WP-0132 (experience map fix H): anonymous funnel counts and the ratified KPIs ---------------------

from proptech_api.analytics import router as analytics_router  # noqa: E402

FUNNEL = "/api/v1/admin/funnel"


@pytest.fixture(autouse=True)
def fresh_funnel_budget():
    analytics_router._recent.clear()
    yield
    analytics_router._recent.clear()


def test_steps_are_counted_without_identity_and_only_admins_read_the_totals(client, admin, noy, conn) -> None:
    before = admin.get(FUNNEL).json()["stops"]
    for step in ("LANDING_VIEW", "LANDING_VIEW", "REGISTER_START"):
        assert client.post(f"/api/v1/funnel/{step}").status_code == 204
    assert client.post("/api/v1/funnel/PROFILE_VIEW").status_code == 422          # only the allowed steps
    rows = conn.execute(text("SELECT * FROM analytics.funnel_daily")).mappings().all()
    assert {tuple(r.keys()) for r in rows} == {("day", "step", "count")}           # nothing about the visitor
    after = admin.get(FUNNEL).json()
    assert after["stops"]["landing_view"] == before["landing_view"] + 2
    assert after["stops"]["register_start"] == before["register_start"] + 1
    assert noy.get(FUNNEL).status_code == 403 and client.get(FUNNEL).status_code == 401
    assert admin.get(FUNNEL, params={"days": 0}).status_code == 422


def test_kpis_follow_the_charter_formulas(client, admin, noy) -> None:
    noy.get("/api/v1/me")
    for _ in range(4):
        client.post("/api/v1/funnel/REGISTER_START")
    f = admin.get(FUNNEL, params={"days": 7}).json()
    si1, si3 = f["kpis"]["SI-1"], f["kpis"]["SI-3"]
    assert si1["numerator"] == f["stops"]["account_created"] >= 1 and si1["denominator"] == f["stops"]["register_start"] >= 4
    assert si1["value"] == round(si1["numerator"] / si1["denominator"], 4) and si1["target"] == 0.6
    assert si3["target"] == 0.7 and (si3["value"] is None) == (si3["denominator"] == 0)


def test_one_source_cannot_inflate_a_count(client) -> None:
    codes = [client.post("/api/v1/funnel/LANDING_VIEW").status_code for _ in range(analytics_router.EVENTS_PER_HOUR + 1)]
    assert codes[:-1] == [204] * analytics_router.EVENTS_PER_HOUR and codes[-1] == 429
    assert client.post("/api/v1/funnel/REGISTER_START").status_code == 204          # each step has its own budget
