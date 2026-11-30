"""/api/v1/me, account projection and audit spine against real PostgreSQL (WP-0012).

Needs a DEDICATED migrated test database in TEST_DATABASE_URL (see test_reference_geo).
"""

import os

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from fastapi.testclient import TestClient  # noqa: E402

from proptech_api.identity.router import get_verifier  # noqa: E402
from proptech_api.main import app  # noqa: E402
from proptech_api.reference.db import get_connection  # noqa: E402
from tests.identity_support import LocalIssuer  # noqa: E402


@pytest.fixture(scope="module")
def engine():
    eng = create_engine(DB_URL)
    yield eng
    eng.dispose()


@pytest.fixture
def conn(engine):
    connection = engine.connect()
    tx = connection.begin()
    yield connection
    tx.rollback()
    connection.close()


@pytest.fixture
def idp():
    return LocalIssuer()


@pytest.fixture
def client(conn, idp):
    verifier = idp.verifier()
    app.dependency_overrides[get_connection] = lambda: conn
    app.dependency_overrides[get_verifier] = lambda: verifier
    yield TestClient(app)
    app.dependency_overrides.clear()


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}", "X-Correlation-Id": "test-corr-1"}


def audit_actions(conn, account_id) -> list[str]:
    return conn.execute(text("""SELECT action FROM audit.audit_event
                                WHERE resource_id = :rid ORDER BY occurred_at"""),
                        {"rid": str(account_id)}).scalars().all()


def test_requires_bearer_token(client) -> None:
    r = client.get("/api/v1/me")
    assert r.status_code == 401 and r.headers["www-authenticate"].startswith("Bearer")


def test_invalid_token_is_401_with_invalid_token_error(client, idp) -> None:
    r = client.get("/api/v1/me", headers=auth(idp.token(aud="wrong")))
    assert r.status_code == 401
    assert 'error="invalid_token"' in r.headers["www-authenticate"]


def test_unconfigured_identity_fails_closed(conn, monkeypatch) -> None:
    from proptech_api.identity import tokens
    monkeypatch.delenv("OIDC_ISSUER", raising=False)
    tokens.default_verifier.cache_clear()
    app.dependency_overrides[get_connection] = lambda: conn
    try:
        r = TestClient(app).get("/api/v1/me", headers={"Authorization": "Bearer x"})
    finally:
        app.dependency_overrides.clear()
    assert r.status_code == 503


def test_first_login_provisions_active_account_and_audits(client, conn, idp) -> None:
    me = client.get("/api/v1/me", headers=auth(idp.token(roles=["customer"]))).json()
    assert me["status"] == "ACTIVE" and me["roles"] == ["customer"] and me["preferred_language"] == "lo"
    assert audit_actions(conn, me["account_id"]) == ["ACCOUNT_PROVISIONED"]
    row = conn.execute(text("SELECT actor_subject, correlation_id, after FROM audit.audit_event "
                            "WHERE resource_id = :r"), {"r": me["account_id"]}).one()
    assert row.actor_subject == "user-123" and row.correlation_id == "test-corr-1"
    assert row.after == {"status": "ACTIVE", "preferred_language": "lo"}


def test_repeat_login_is_idempotent(client, conn, idp) -> None:
    first = client.get("/api/v1/me", headers=auth(idp.token())).json()
    second = client.get("/api/v1/me", headers=auth(idp.token())).json()
    assert first["account_id"] == second["account_id"]
    assert audit_actions(conn, first["account_id"]) == ["ACCOUNT_PROVISIONED"]
    n = conn.execute(text("SELECT count(*) FROM identity_projection.account WHERE subject = 'user-123'")).scalar()
    assert n == 1


def test_unverified_contact_stays_pending_then_activates_with_audit(client, conn, idp) -> None:
    pending = client.get("/api/v1/me", headers=auth(idp.token(sub="u-2", email_verified=False))).json()
    assert pending["status"] == "PENDING_VERIFICATION" and pending["contact_verified"] is False
    active = client.get("/api/v1/me", headers=auth(idp.token(sub="u-2", email_verified=True))).json()
    assert active["status"] == "ACTIVE"
    assert audit_actions(conn, active["account_id"]) == ["ACCOUNT_PROVISIONED", "ACCOUNT_STATUS_CHANGED"]


def test_suspended_account_is_not_reactivated_by_login_and_cannot_change_prefs(client, conn, idp) -> None:
    me = client.get("/api/v1/me", headers=auth(idp.token(sub="u-3"))).json()
    conn.execute(text("UPDATE identity_projection.account SET status = 'SUSPENDED' WHERE id = :id"),
                 {"id": me["account_id"]})
    assert client.get("/api/v1/me", headers=auth(idp.token(sub="u-3"))).json()["status"] == "SUSPENDED"
    r = client.patch("/api/v1/me", json={"preferred_language": "en"}, headers=auth(idp.token(sub="u-3")))
    assert r.status_code == 403 and r.json()["detail"]["code"] == "ACCOUNT_SUSPENDED"   # WP-0070: its own message
    r = client.get("/api/v1/profile", headers=auth(idp.token(sub="u-3")))                 # every caller() endpoint too
    assert (r.status_code, r.json()["detail"]["code"], r.json()["detail"]["status"]) == (403, "ACCOUNT_SUSPENDED", "SUSPENDED")


def test_language_preference_change_is_audited(client, conn, idp) -> None:
    me = client.patch("/api/v1/me", json={"preferred_language": "en"}, headers=auth(idp.token(sub="u-4"))).json()
    assert me["preferred_language"] == "en"
    assert audit_actions(conn, me["account_id"]) == ["ACCOUNT_PROVISIONED", "ACCOUNT_PREFERENCE_CHANGED"]
    r = client.patch("/api/v1/me", json={"preferred_language": "fr"}, headers=auth(idp.token(sub="u-4")))
    assert r.status_code == 422


def test_same_subject_from_another_issuer_is_a_different_account(client, conn, idp) -> None:
    a = client.get("/api/v1/me", headers=auth(idp.token(sub="shared"))).json()
    conn.execute(text("""INSERT INTO identity_projection.account (issuer, subject, status)
                         VALUES ('https://other-idp.test', 'shared', 'ACTIVE')"""))
    n = conn.execute(text("SELECT count(*) FROM identity_projection.account WHERE subject = 'shared'")).scalar()
    assert n == 2 and a["account_id"]


@pytest.mark.parametrize("statement", [
    "UPDATE audit.audit_event SET action = 'TAMPERED'",
    "DELETE FROM audit.audit_event",
    "TRUNCATE audit.audit_event",
])
def test_audit_log_is_append_only(client, conn, idp, statement) -> None:
    client.get("/api/v1/me", headers=auth(idp.token(sub="u-5")))
    with pytest.raises(DBAPIError, match="append-only"):
        with conn.begin_nested():
            conn.execute(text(statement))
