"""Push delivery foundation (WP-0026) on real PostgreSQL, rolled back per test.

Phones register an Expo push token; a dispatcher delivers each notification once, generically
(never its content), to the recipient's live phones, with retries, revocation of dead tokens and
a circuit breaker on a refused credential. The provider is a fake here; switched off without one.
"""

import json
import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from proptech_api.notifications import dispatch as d  # noqa: E402
from proptech_api.notifications.outbox import notify  # noqa: E402
from tests.profiles_support import User, admin, audit, client, conn, engine, idp, noy, other  # noqa: E402,F401

TOK = "ExponentPushToken[{}]"


def tok(name: str) -> str:
    return TOK.format(f"{name}-0123456789abcdef")


def register(user, token, platform="android"):
    return user.post("/api/v1/push-devices", json={"platform": platform, "token": token})


def account(conn, sub):
    return conn.execute(text("SELECT id FROM identity_projection.account WHERE subject = :s"), {"s": sub}).scalar()


def live(conn, sub):
    return [r.token for r in conn.execute(text("""SELECT token FROM outbox.push_device
        WHERE account_id = :a AND revoked_at IS NULL ORDER BY created_at"""), {"a": account(conn, sub)})]


class FakeSender:
    def __init__(self, *outcomes):
        self.calls: list[list[d.PushMessage]] = []
        self.outcomes = list(outcomes)          # per call: a callable(messages) -> results, or an exception

    def send(self, messages):
        self.calls.append(messages)
        step = self.outcomes.pop(0) if self.outcomes else (lambda ms: [d.PushResult(True)] * len(ms))
        if isinstance(step, Exception):
            raise step
        return step(messages)


def notice(conn, sub, created=None):
    nid = uuid.uuid4()
    notify(conn, account(conn, sub), "ASSET_CLAIM_DECIDED", "REJECTED", nid)
    row = conn.execute(text("SELECT id FROM outbox.notification WHERE subject_id = :s"), {"s": nid}).scalar()
    if created:                                           # backdate (test only; the trigger forbids it otherwise)
        conn.execute(text("ALTER TABLE outbox.notification DISABLE TRIGGER notification_append_only"))
        conn.execute(text("UPDATE outbox.notification SET created_at = :c WHERE id = :i"), {"c": created, "i": row})
        conn.execute(text("ALTER TABLE outbox.notification ENABLE TRIGGER notification_append_only"))
    return row


def status(conn, nid):
    return conn.execute(text("SELECT status, attempts, devices, last_error, next_attempt_at FROM outbox.push_dispatch "
                             "WHERE notification_id = :n"), {"n": nid}).first()


NOW = datetime.now(timezone.utc)


# --- registering phones ----------------------------------------------------------------------

def test_a_phone_registers_once_and_the_token_is_never_audited(noy, conn) -> None:
    noy.onboard()
    assert register(noy, tok("a")).status_code == 204
    assert register(noy, tok("a"), "ios").status_code == 204                          # idempotent refresh
    assert live(conn, "noy") == [tok("a")]
    assert conn.execute(text("SELECT platform FROM outbox.push_device WHERE token = :t"), {"t": tok("a")}).scalar() == "ios"
    events = conn.execute(text("SELECT after FROM audit.audit_event WHERE action = 'PUSH_DEVICE_REGISTERED'")).scalars().all()
    assert len(events) == 1 and tok("a") not in json.dumps(events)


@pytest.mark.parametrize("token", ["not-a-token", "ExponentPushToken[short]", "ExponentPushToken[" + "x" * 300 + "]",
                                   "ExponentPushToken[abc def 0123456789]", "FCM:abcdefghijklmnop"])
def test_only_expo_tokens_are_accepted(noy, token) -> None:
    noy.onboard()
    assert register(noy, token).status_code == 422


def test_a_phone_that_changes_hands_stops_receiving_for_the_old_account(noy, other, conn) -> None:
    noy.onboard(); other.onboard("ທ້າວ ສົມໃຈ")
    register(noy, tok("shared"))
    register(other, tok("shared"))
    assert live(conn, "noy") == [] and live(conn, "somchai") == [tok("shared")]
    reasons = conn.execute(text("SELECT revoked_reason FROM outbox.push_device WHERE token = :t AND revoked_at IS NOT NULL"),
                           {"t": tok("shared")}).scalars().all()
    assert reasons == ["MOVED"]


def test_at_most_five_live_phones_the_oldest_gives_way(noy, conn) -> None:
    noy.onboard()
    for i in range(7):
        assert register(noy, tok(f"p{i}")).status_code == 204
    assert live(conn, "noy") == [tok(f"p{i}") for i in range(2, 7)]


def test_signing_out_unregisters_only_my_own_phone(noy, other, conn) -> None:
    noy.onboard(); other.onboard("ທ້າວ ສົມໃຈ")
    register(noy, tok("mine"))
    assert other.post("/api/v1/push-devices/unregister", json={"token": tok("mine")}).status_code == 204   # silently ignored
    assert live(conn, "noy") == [tok("mine")]
    assert noy.post("/api/v1/push-devices/unregister", json={"token": tok("mine")}).status_code == 204
    assert live(conn, "noy") == [] and audit(conn, "PUSH_DEVICE_REVOKED") == 1


# --- delivering -------------------------------------------------------------------------------

def test_a_notice_is_pushed_once_generically_in_the_account_language(noy, conn) -> None:
    noy.onboard()
    register(noy, tok("a")); register(noy, tok("b"), "ios")
    nid = notice(conn, "noy")
    sender = FakeSender()
    assert d.run_once(conn, sender, NOW) == {"SENT": 1}
    (messages,) = sender.calls
    assert sorted(m.to for m in messages) == [tok("a"), tok("b")]
    assert {(m.title, m.body) for m in messages} == {d.TEXT["lo"]}                    # never the content
    assert all(m.data == {"notification_id": str(nid), "url": "/notifications"} for m in messages)
    assert (status(conn, nid).status, status(conn, nid).devices) == ("SENT", 2)
    assert d.run_once(conn, sender, NOW) == {} and len(sender.calls) == 1             # never twice


def test_english_speakers_get_the_english_line(noy, conn) -> None:
    noy.onboard()
    noy.patch("/api/v1/me", json={"preferred_language": "en"})
    register(noy, tok("a"))
    notice(conn, "noy")
    sender = FakeSender()
    d.run_once(conn, sender, NOW)
    assert (sender.calls[0][0].title, sender.calls[0][0].body) == d.TEXT["en"]


def test_nothing_to_push_when_read_stale_or_no_phone(noy, other, conn) -> None:
    noy.onboard(); other.onboard("ທ້າວ ສົມໃຈ")
    register(noy, tok("a"))
    read = notice(conn, "noy")
    conn.execute(text("UPDATE outbox.notification SET read_at = now() WHERE id = :i"), {"i": read})
    stale = notice(conn, "noy", created=NOW - timedelta(days=2))
    nobody = notice(conn, "somchai")
    sender = FakeSender()
    assert d.run_once(conn, sender, NOW) == {"READ": 1, "NO_DEVICE": 1}
    assert [status(conn, n).status for n in (read, stale, nobody)] == ["READ", "STALE", "NO_DEVICE"]
    assert sender.calls == []


def test_a_phone_the_provider_forgot_is_revoked(noy, conn) -> None:
    noy.onboard()
    register(noy, tok("dead")); register(noy, tok("alive"))
    nid = notice(conn, "noy")
    sender = FakeSender(lambda ms: [d.PushResult(m.to == tok("alive"), None if m.to == tok("alive") else "DeviceNotRegistered")
                                    for m in ms])
    assert d.run_once(conn, sender, NOW) == {"SENT": 1}
    assert live(conn, "noy") == [tok("alive")] and status(conn, nid).devices == 1


def test_all_phones_forgotten_is_no_device_not_a_retry(noy, conn) -> None:
    noy.onboard()
    register(noy, tok("dead"))
    nid = notice(conn, "noy")
    d.run_once(conn, FakeSender(lambda ms: [d.PushResult(False, "DeviceNotRegistered")] * len(ms)), NOW)
    assert (status(conn, nid).status, status(conn, nid).last_error) == ("NO_DEVICE", "DeviceNotRegistered")
    assert live(conn, "noy") == []


def test_transient_failures_back_off_then_give_up(noy, conn) -> None:
    noy.onboard()
    register(noy, tok("a"))
    nid = notice(conn, "noy")
    down = lambda ms: [d.PushResult(False, "NETWORK")] * len(ms)      # noqa: E731
    sender = FakeSender(*[down] * d.MAX_ATTEMPTS)
    t = NOW
    for attempt in range(1, d.MAX_ATTEMPTS):
        assert d.run_once(conn, sender, t) == {"RETRY": 1}
        s = status(conn, nid)
        assert (s.status, s.attempts, s.last_error) == ("PENDING", attempt, "NETWORK")
        assert s.next_attempt_at == t + d.backoff(attempt)
        assert d.run_once(conn, sender, t) == {}                                        # not before its time
        t = s.next_attempt_at
    assert d.run_once(conn, sender, t) == {"FAILED": 1}
    assert (status(conn, nid).status, status(conn, nid).attempts) == ("FAILED", d.MAX_ATTEMPTS)


def test_a_permanent_refusal_fails_without_retrying(noy, conn) -> None:
    noy.onboard()
    register(noy, tok("a"))
    nid = notice(conn, "noy")
    d.run_once(conn, FakeSender(lambda ms: [d.PushResult(False, "MessageTooBig")] * len(ms)), NOW)
    assert (status(conn, nid).status, status(conn, nid).attempts) == ("FAILED", 0)


def test_a_refused_credential_halts_and_keeps_everything_pending(noy, conn) -> None:
    noy.onboard()
    register(noy, tok("a"))
    first, second = notice(conn, "noy"), notice(conn, "noy")
    sender = FakeSender(d.CredentialRejected("401"))
    assert d.run_once(conn, sender, NOW) == {"halted": 1}
    assert len(sender.calls) == 1                                                       # stopped at the first
    assert [(status(conn, n).status, status(conn, n).attempts) for n in (first, second)] == [("PENDING", 0)] * 2


def test_a_delivered_or_skipped_notice_can_never_be_reopened(noy, conn) -> None:
    noy.onboard()
    register(noy, tok("a"))
    nid = notice(conn, "noy")
    d.run_once(conn, FakeSender(), NOW)
    for sql in ("UPDATE outbox.push_dispatch SET status = 'PENDING' WHERE notification_id = :n",
                "DELETE FROM outbox.push_dispatch WHERE notification_id = :n"):
        with pytest.raises(DBAPIError, match="is final"), conn.begin_nested():
            conn.execute(text(sql), {"n": nid})
    with pytest.raises(DBAPIError, match="rejected"), conn.begin_nested():
        conn.execute(text("TRUNCATE outbox.push_dispatch"))
    with pytest.raises(DBAPIError, match="push_dispatch_sent_reached_a_device"), conn.begin_nested():
        other_nid = notice(conn, "noy")
        conn.execute(text("INSERT INTO outbox.push_dispatch (notification_id, status) VALUES (:n, 'SENT')"), {"n": other_nid})


# --- switched off without a credential -----------------------------------------------------------

def test_without_a_credential_the_worker_does_nothing(capsys) -> None:
    assert d.sender_from_env({}) is None
    assert d.sender_from_env({"PUSH_PROVIDER": "expo"}) is None
    assert isinstance(d.sender_from_env({"PUSH_PROVIDER": "expo", "EXPO_ACCESS_TOKEN": "x"}), d.ExpoPushSender)


# --- the Expo adapter (HTTP faked) ----------------------------------------------------------------

class _Resp:
    def __init__(self, payload):
        self.payload = payload

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def read(self):
        return json.dumps(self.payload).encode()


def _expo(monkeypatch, reply):
    seen = {}

    def fake_urlopen(req, timeout):
        seen["url"], seen["auth"], seen["body"] = req.full_url, req.get_header("Authorization"), json.loads(req.data)
        if isinstance(reply, Exception):
            raise reply
        return _Resp(reply)
    monkeypatch.setattr(d.urllib.request, "urlopen", fake_urlopen)
    msgs = [d.PushMessage(tok("a"), "PropTech", "x", {"notification_id": "n"}), d.PushMessage(tok("b"), "PropTech", "x", {})]
    return seen, msgs


def test_expo_adapter_sends_bearer_json_and_reads_tickets(monkeypatch) -> None:
    seen, msgs = _expo(monkeypatch, {"data": [{"status": "ok", "id": "t1"},
                                              {"status": "error", "details": {"error": "DeviceNotRegistered"}}]})
    results = d.ExpoPushSender("secret-token").send(msgs)
    assert results == [d.PushResult(True), d.PushResult(False, "DeviceNotRegistered")]
    assert seen["url"] == d.ExpoPushSender.URL and seen["auth"] == "Bearer secret-token"
    assert [m["to"] for m in seen["body"]] == [tok("a"), tok("b")] and seen["body"][0]["data"] == {"notification_id": "n"}


@pytest.mark.parametrize("reply", [
    {"data": [{"status": "error", "details": {"error": "InvalidCredentials"}}, {"status": "ok"}]},
    d.urllib.error.HTTPError(d.ExpoPushSender.URL, 401, "Unauthorized", {}, None),
])
def test_expo_adapter_raises_on_a_refused_credential(monkeypatch, reply) -> None:
    _, msgs = _expo(monkeypatch, reply)
    with pytest.raises(d.CredentialRejected):
        d.ExpoPushSender("t").send(msgs)


@pytest.mark.parametrize("reply,code", [
    (d.urllib.error.HTTPError(d.ExpoPushSender.URL, 503, "busy", {}, None), "ProviderError"),
    (d.urllib.error.URLError("offline"), "NETWORK"),
    ({"data": [{"status": "ok"}]}, "ProviderError"),                     # fewer tickets than messages
])
def test_expo_adapter_maps_transport_failures_to_retryable_codes(monkeypatch, reply, code) -> None:
    _, msgs = _expo(monkeypatch, reply)
    assert d.ExpoPushSender("t").send(msgs) == [d.PushResult(False, code)] * 2
    assert code in d.RETRYABLE


def test_a_notice_that_ages_out_while_retrying_is_not_pushed_late(noy, conn) -> None:
    noy.onboard()
    register(noy, tok("a"))
    conn.execute(text("UPDATE outbox.push_device SET created_at = :c WHERE token = :t"),
                 {"c": NOW - timedelta(days=1), "t": tok("a")})              # the phone was on before the notice
    nid = notice(conn, "noy", created=NOW - timedelta(hours=23))
    d.run_once(conn, FakeSender(lambda ms: [d.PushResult(False, "NETWORK")] * len(ms)), NOW)
    assert status(conn, nid).status == "PENDING"
    sender = FakeSender()
    assert d.run_once(conn, sender, NOW + timedelta(hours=2)) == {"STALE": 1} and sender.calls == []


def test_a_signed_out_phone_is_not_pushed(noy, conn) -> None:
    noy.onboard()
    register(noy, tok("kept")); register(noy, tok("gone"))
    noy.post("/api/v1/push-devices/unregister", json={"token": tok("gone")})
    notice(conn, "noy")
    sender = FakeSender()
    d.run_once(conn, sender, NOW)
    assert [m.to for m in sender.calls[0]] == [tok("kept")]


def test_two_workers_never_claim_the_same_notice(engine) -> None:
    """Committed data, two real sessions: a notice locked by one worker is skipped by the other."""
    sub, nid = f"push-lock-{uuid.uuid4().hex[:8]}", None
    with engine.begin() as setup:
        acct = setup.execute(text("""INSERT INTO identity_projection.account (issuer, subject, status, preferred_language)
                                     VALUES ('test', :s, 'ACTIVE', 'lo') RETURNING id"""), {"s": sub}).scalar()
        setup.execute(text("INSERT INTO outbox.push_device (account_id, platform, token) VALUES (:a, 'android', :t)"),
                      {"a": acct, "t": tok(sub[-8:])})
        nid = setup.execute(text("""INSERT INTO outbox.notification (recipient_account, kind, outcome, subject_id)
                                    VALUES (:a, 'ASSET_CLAIM_DECIDED', 'REJECTED', gen_random_uuid()) RETURNING id"""),
                            {"a": acct}).scalar()
        setup.execute(text("INSERT INTO outbox.push_dispatch (notification_id) VALUES (:n)"), {"n": nid})
    try:
        with engine.connect() as worker_a, engine.connect() as worker_b:
            worker_b.execute(text("SET lock_timeout = '3s'"))       # a worker that waited instead of skipping fails fast
            worker_b.commit()
            held = worker_a.begin()
            worker_a.execute(text("SELECT 1 FROM outbox.push_dispatch WHERE notification_id = :n FOR UPDATE"), {"n": nid})
            sender = FakeSender()
            d.run_once(worker_b, sender, datetime.now(timezone.utc) + timedelta(seconds=1))
            assert all(m.to != tok(sub[-8:]) for call in sender.calls for m in call)   # skipped, not waited on, not sent
            held.rollback()
    finally:
        with engine.begin() as cleanup:                       # test-only: lift the append-only guards to remove fixtures
            for t in ("outbox.push_dispatch", "outbox.notification"):
                cleanup.execute(text(f"ALTER TABLE {t} DISABLE TRIGGER USER"))
            cleanup.execute(text("DELETE FROM outbox.push_dispatch WHERE notification_id = :n"), {"n": nid})
            cleanup.execute(text("DELETE FROM outbox.notification WHERE id = :n"), {"n": nid})
            cleanup.execute(text("DELETE FROM outbox.push_device WHERE token = :t"), {"t": tok(sub[-8:])})
            cleanup.execute(text("DELETE FROM identity_projection.account WHERE subject = :s"), {"s": sub})
            for t in ("outbox.push_dispatch", "outbox.notification"):
                cleanup.execute(text(f"ALTER TABLE {t} ENABLE TRIGGER USER"))


def test_turning_push_on_does_not_replay_earlier_notices(noy, conn) -> None:
    noy.onboard()
    before = notice(conn, "noy", created=NOW - timedelta(hours=1))
    register(noy, tok("new"))
    after = notice(conn, "noy")
    sender = FakeSender()
    assert d.run_once(conn, sender, NOW + timedelta(seconds=1)) == {"NO_DEVICE": 1, "SENT": 1}
    assert (status(conn, before).status, status(conn, after).status) == ("NO_DEVICE", "SENT")
