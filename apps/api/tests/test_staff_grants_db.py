"""Staff role management (WP-0031): PropTech is the record for the valuation officer role.

Proposed by one platform admin, approved by another, never by or for oneself; revocable at once;
the identity provider's claim for the role is ignored; history is permanent."""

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
    User, admin, audit, client, conn, engine, idp, noy, other,
)

URL = "/api/v1/admin/staff-roles"
DESK = "/api/v1/admin/valuations"


@pytest.fixture
def admin2(client, idp):
    return User(client, idp, "admin-2", roles=("customer", "platform_admin"))


@pytest.fixture
def candidate(client, idp):
    """A person who will be made a valuation officer: an active account with a profile."""
    u = User(client, idp, "candidate-1")
    u.onboard("ທ້າວ ຜູ້ປະເມີນ ໃໝ່")
    return u


def account(user) -> str:
    return user.get("/api/v1/me").json()["account_id"]


def propose(by, who, reason="appointed to the valuation desk"):
    return by.post(URL, json={"account_id": account(who), "role": "valuation_officer", "reason": reason})


def decide(by, grant_id, decision="APPROVE", reason="appointment letter seen"):
    return by.post(f"{URL}/{grant_id}/decision", json={"decision": decision, "reason": reason})


def roles(user) -> list[str]:
    return user.get("/api/v1/me").json()["roles"]


# --- the identity provider's claim is not enough ------------------------------------------------

def test_a_token_claim_alone_grants_nothing(client, idp) -> None:
    claimed = User(client, idp, "claims-valuer", roles=("customer", "valuation_officer"))
    assert claimed.get(DESK).status_code == 403
    assert "valuation_officer" not in roles(claimed)


# --- propose, approve by another admin, revoke ---------------------------------------------------

def test_one_admin_proposes_another_approves_and_any_admin_revokes(admin, admin2, candidate, conn) -> None:
    r = propose(admin, candidate)
    assert r.status_code == 201, r.text
    grant = r.json()
    assert grant["status"] == "PROPOSED" and grant["person_name_lo"] == "ທ້າວ ຜູ້ປະເມີນ ໃໝ່" and grant["proposed_by_me"]
    assert candidate.get(DESK).status_code == 403                              # a proposal grants nothing
    r = decide(admin, grant["id"])
    assert r.status_code == 403 and r.json()["detail"]["code"] == "MAKER_CHECKER"
    r = decide(admin2, grant["id"])
    assert r.status_code == 200 and r.json()["status"] == "ACTIVE"
    assert candidate.get(DESK).status_code == 200 and "valuation_officer" in roles(candidate)
    assert decide(admin2, grant["id"]).status_code == 409                      # decided once
    listed = admin.get(URL).json()
    assert [g["id"] for g in listed] == [grant["id"]] and listed[0]["proposed_by_me"]
    r = admin.post(f"{URL}/{grant['id']}/revoke", json={"reason": "left the valuation team"})
    assert r.status_code == 200 and r.json()["status"] == "REVOKED"
    assert candidate.get(DESK).status_code == 403 and "valuation_officer" not in roles(candidate)   # at once
    assert admin.post(f"{URL}/{grant['id']}/revoke", json={"reason": "again"}).status_code == 409
    assert admin.get(URL).json() == []                                          # history is listed by status
    assert [g["status"] for g in admin.get(URL, params={"status": "REVOKED"}).json()] == ["REVOKED"]
    for action in ("STAFF_ROLE_PROPOSED", "STAFF_ROLE_APPROVED", "STAFF_ROLE_REVOKED"):
        assert audit(conn, action) == 1
    assert propose(admin2, candidate).status_code == 201                        # a revoked person can be proposed again


def test_a_rejected_proposal_grants_nothing(admin, admin2, candidate, conn) -> None:
    grant = propose(admin, candidate).json()
    r = decide(admin2, grant["id"], "REJECT", "no appointment letter on file")
    assert r.status_code == 200 and r.json()["status"] == "REJECTED"
    assert candidate.get(DESK).status_code == 403
    assert admin.post(f"{URL}/{grant['id']}/revoke", json={"reason": "not active"}).status_code == 409
    assert audit(conn, "STAFF_ROLE_REJECTED") == 1


def test_proposals_are_checked(admin, admin2, candidate, noy, client, idp) -> None:
    r = admin.post(URL, json={"account_id": account(admin), "role": "valuation_officer", "reason": "myself please"})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "SELF_GRANT"
    r = admin.post(URL, json={"account_id": "00000000-0000-0000-0000-000000000000", "role": "valuation_officer",
                              "reason": "nobody"})
    assert r.status_code == 404
    stranger = User(client, idp, "no-profile")                                 # signed in, never onboarded
    r = propose(admin, stranger)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "ACCOUNT_NOT_READY"
    r = admin.post(URL, json={"account_id": account(candidate), "role": "platform_admin", "reason": "promote"})
    assert r.status_code == 422                                                 # admins never create admins
    assert propose(admin, candidate).status_code == 201
    r = propose(admin2, candidate)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "GRANT_OPEN"  # one open grant per person


def test_only_platform_admins_manage_staff_roles(admin, candidate, noy) -> None:
    grant = propose(admin, candidate).json()
    for user in (noy, candidate):
        assert user.get(URL).status_code == 403
        assert propose(user, admin).status_code == 403
        assert decide(user, grant["id"]).status_code == 403


def test_the_person_granted_cannot_approve_their_own_grant(admin, client, idp, conn) -> None:
    # An administrator who is also being made a valuation officer cannot be the one who approves it.
    other_admin = User(client, idp, "admin-candidate", roles=("customer", "platform_admin"))
    other_admin.onboard("ທ້າວ ຜູ້ດູແລ ສອງ")
    grant = propose(admin, other_admin).json()
    r = decide(other_admin, grant["id"])
    assert r.status_code == 403 and r.json()["detail"]["code"] == "MAKER_CHECKER"


# --- the database enforces the same rules -------------------------------------------------------

def _accounts(conn, n):
    ids = []
    for i in range(n):
        ids.append(conn.execute(text("""INSERT INTO identity_projection.account (issuer, subject, status)
                                        VALUES ('test', :s, 'ACTIVE') RETURNING id"""), {"s": f"db-staff-{i}"}).scalar())
    return ids


def _proposed(conn, who, maker):
    return conn.execute(text("""INSERT INTO identity_projection.staff_role_grant (account_id, role, proposed_by_account, proposal_reason)
                                VALUES (:a, 'valuation_officer', :m, 'db test') RETURNING id"""), {"a": who, "m": maker}).scalar()


def _rejected(conn, sql, params, match):
    with pytest.raises(DBAPIError, match=match):
        with conn.begin_nested():
            conn.execute(text(sql), params)


def test_the_database_enforces_the_grant_rules(conn) -> None:
    who, maker, checker = _accounts(conn, 3)
    _rejected(conn, """INSERT INTO identity_projection.staff_role_grant
                           (account_id, role, status, proposed_by_account, proposal_reason, decided_by_account, decided_at, decision_reason)
                       VALUES (:a, 'valuation_officer', 'ACTIVE', :m, 'skip', :c, now(), 'skip')""",
              {"a": who, "m": maker, "c": checker}, "must start as PROPOSED")
    _rejected(conn, """INSERT INTO identity_projection.staff_role_grant (account_id, role, proposed_by_account, proposal_reason)
                       VALUES (:a, 'valuation_officer', :a, 'myself')""", {"a": who}, "staff_grant_not_self_proposed")
    _rejected(conn, """INSERT INTO identity_projection.staff_role_grant (account_id, role, proposed_by_account, proposal_reason)
                       VALUES (:a, 'platform_admin', :m, 'promote')""", {"a": who, "m": maker}, "role_check")
    grant = _proposed(conn, who, maker)
    approve = """UPDATE identity_projection.staff_role_grant SET status = 'ACTIVE', decided_by_account = :d,
                 decided_at = now(), decision_reason = 'approved', expires_at = now() + interval '1 month' WHERE id = :g"""
    _rejected(conn, approve, {"d": maker, "g": grant}, "staff_grant_maker_checker")
    _rejected(conn, approve, {"d": who, "g": grant}, "staff_grant_maker_checker")
    _rejected(conn, """INSERT INTO identity_projection.staff_role_grant (account_id, role, proposed_by_account, proposal_reason)
                       VALUES (:a, 'valuation_officer', :c, 'second open')""", {"a": who, "c": checker}, "staff_grant_one_open")
    conn.execute(text(approve), {"d": checker, "g": grant})
    _rejected(conn, "UPDATE identity_projection.staff_role_grant SET status = 'PROPOSED', decided_by_account = NULL, "
                    "decided_at = NULL, decision_reason = NULL WHERE id = :g", {"g": grant}, "not allowed")
    _rejected(conn, """UPDATE identity_projection.staff_role_grant SET status = 'REVOKED', revoked_by_account = :m,
                       revoked_at = now(), revocation_reason = 'bye', decision_reason = 'rewritten' WHERE id = :g""",
              {"m": maker, "g": grant}, "not allowed")                         # a revocation cannot rewrite the approval
    _rejected(conn, "UPDATE identity_projection.staff_role_grant SET proposal_reason = 'rewritten' WHERE id = :g",
              {"g": grant}, "not allowed")
    _rejected(conn, "DELETE FROM identity_projection.staff_role_grant WHERE id = :g", {"g": grant}, "not allowed")
    _rejected(conn, "TRUNCATE identity_projection.staff_role_grant", {}, "permanent record")
    conn.execute(text("""UPDATE identity_projection.staff_role_grant SET status = 'REVOKED', revoked_by_account = :m,
                         revoked_at = now(), revocation_reason = 'left' WHERE id = :g"""), {"m": maker, "g": grant})
    _rejected(conn, "UPDATE identity_projection.staff_role_grant SET status = 'ACTIVE', revoked_by_account = NULL, "
                    "revoked_at = NULL, revocation_reason = NULL WHERE id = :g", {"g": grant}, "not allowed")


def test_reading_staff_roles_leaves_no_open_transaction(engine) -> None:
    """Regression (found by the web E2E): a role read outside caller()'s transaction left the connection in an open
    transaction, so every endpoint's own transaction() became a savepoint that was never committed — a consent was
    answered 204 and silently lost. The shared test connection hides this; a real connection shows it."""
    import uuid

    from proptech_api.identity.access import caller
    from proptech_api.identity.tokens import Principal

    sub = f"tx-{uuid.uuid4().hex[:8]}"
    principal = Principal(issuer="test", subject=sub, roles=frozenset({"customer"}), contact_verified=True,
                          preferred_language="lo")
    try:
        with engine.connect() as conn:
            c = caller(principal, conn, None)
            assert not conn.in_transaction(), "caller() must not leave an open transaction behind"
            assert c.principal.roles == frozenset({"customer"})
    finally:
        with engine.begin() as cleanup:                       # test-only: lift the append-only guard to remove fixtures
            acct = cleanup.execute(text("SELECT id FROM identity_projection.account WHERE subject = :s"), {"s": sub}).scalar()
            cleanup.execute(text("ALTER TABLE audit.audit_event DISABLE TRIGGER USER"))
            cleanup.execute(text("DELETE FROM audit.audit_event WHERE actor_account_id = :a OR resource_id = :r"),
                            {"a": acct, "r": str(acct)})
            cleanup.execute(text("ALTER TABLE audit.audit_event ENABLE TRIGGER USER"))
            cleanup.execute(text("DELETE FROM identity_projection.account WHERE id = :a"), {"a": acct})


# --- the person is told (WP-0034) ---------------------------------------------------------------

def inbox(user) -> list[tuple]:
    return [(n["kind"], n["outcome"], n["link_type"], n["link_id"])
            for n in user.get("/api/v1/notifications").json()["items"]]


def test_the_person_is_told_when_the_role_is_granted_and_when_it_is_removed(admin, admin2, candidate, conn) -> None:
    account(admin2)                                   # an administrator known to the platform (signed in once)
    grant = propose(admin, candidate).json()
    assert inbox(candidate) == []                                          # a proposal alone tells no one
    decide(admin2, grant["id"])
    assert inbox(candidate) == [("STAFF_ROLE_DECIDED", "VERIFIED", None, None)]
    assert admin.post(f"{URL}/{grant['id']}/revoke", json={"reason": "left the desk"}).status_code == 200
    assert inbox(candidate) == [("STAFF_ROLE_DECIDED", "REVOKED", None, None), ("STAFF_ROLE_DECIDED", "VERIFIED", None, None)]
    # WP-0139: only the second administrator hears of the proposal, never its maker or the person proposed.
    assert inbox(admin) == [] and inbox(admin2) == [("STAFF_ROLE_PROPOSED", "RECEIVED", None, None)]
    raw = candidate.get("/api/v1/notifications").text
    assert "appointment letter" not in raw and "left the desk" not in raw   # codes only, never the reasons
    subjects = conn.execute(text("SELECT DISTINCT subject_id FROM outbox.notification WHERE kind = 'STAFF_ROLE_DECIDED'")).scalars().all()
    assert [str(s) for s in subjects] == [grant["id"]]


def test_a_rejected_proposal_is_not_announced(admin, admin2, candidate) -> None:
    grant = propose(admin, candidate).json()
    decide(admin2, grant["id"], "REJECT", "not yet licensed")
    assert inbox(candidate) == []


def test_a_refused_decision_notifies_no_one(admin, candidate) -> None:
    grant = propose(admin, candidate).json()
    assert decide(admin, grant["id"]).status_code == 403                  # maker-checker refusal
    assert inbox(candidate) == []


def test_the_grant_and_its_notification_commit_together(admin, admin2, candidate, monkeypatch) -> None:
    from proptech_api.staff import router as staff

    def broken(*a, **kw):
        raise RuntimeError("outbox unavailable")
    grant = propose(admin, candidate).json()
    monkeypatch.setattr(staff, "notify", broken)
    with pytest.raises(RuntimeError):
        decide(admin2, grant["id"])
    monkeypatch.undo()
    assert "valuation_officer" not in roles(candidate)                     # no role without its notification
    assert admin.get(URL).json()[0]["status"] == "PROPOSED"


# --- WP-0102: grants expire at most 12 months after approval --------------------------------------

def _approve_backdated(conn, grant_id, checker, months_ago, valid_months=12):
    """Approve as if the decision was `months_ago` months ago, so the expiry may already have passed."""
    conn.execute(text("""UPDATE identity_projection.staff_role_grant
                         SET status = 'ACTIVE', decided_by_account = :c, decision_reason = 'approved then',
                             decided_at = now() - make_interval(months => :ago),
                             expires_at = now() - make_interval(months => :ago) + make_interval(months => :v)
                         WHERE id = :g"""), {"c": checker, "ago": months_ago, "v": valid_months, "g": grant_id})


def test_an_approval_expires_after_the_months_proposed(admin, admin2, candidate, conn) -> None:
    g = propose(admin, candidate).json()
    assert g["valid_months"] == 12 and g["expires_at"] is None
    approved = decide(admin2, g["id"]).json()
    span = conn.execute(text("""SELECT expires_at = decided_at + interval '12 months'
                                FROM identity_projection.staff_role_grant WHERE id = :g"""), {"g": g["id"]}).scalar()
    assert approved["status"] == "ACTIVE" and approved["expires_at"] and span is True


def test_a_shorter_term_can_be_proposed_but_never_more_than_twelve_months(admin, admin2, candidate) -> None:
    for months in (0, 13):
        r = admin.post(URL, json={"account_id": account(candidate), "role": "valuation_officer",
                                  "reason": "appointed", "valid_months": months})
        assert r.status_code == 422, months
    r = admin.post(URL, json={"account_id": account(candidate), "role": "valuation_officer",
                              "reason": "three-month pilot", "valid_months": 3})
    assert r.status_code == 201 and r.json()["valid_months"] == 3


def test_an_expired_grant_gives_no_role_and_the_person_can_be_approved_again(admin, admin2, candidate, conn) -> None:
    g = propose(admin, candidate).json()
    checker = account(admin2)
    _approve_backdated(conn, g["id"], checker, months_ago=13)
    assert "valuation_officer" not in roles(candidate)
    assert candidate.get(DESK).status_code == 403
    listed = {x["id"]: x["status"] for x in admin.get(URL).json()}
    assert listed[g["id"]] == "EXPIRED"
    assert [x["id"] for x in admin.get(URL, params={"status": "EXPIRED"}).json()] == [g["id"]]
    assert admin.get(URL, params={"status": "ACTIVE"}).json() == []
    again = propose(admin, candidate, reason="re-appointed for another year")
    assert again.status_code == 201, again.text
    assert conn.execute(text("SELECT status FROM identity_projection.staff_role_grant WHERE id = :g"),
                        {"g": g["id"]}).scalar() == "EXPIRED"
    assert audit(conn, "STAFF_ROLE_EXPIRED") == 1
    assert decide(admin2, again.json()["id"]).status_code == 200
    assert "valuation_officer" in roles(candidate)


def test_a_grant_from_before_expiry_existed_keeps_working(admin, admin2, candidate, conn) -> None:
    g = propose(admin, candidate).json()
    with conn.begin_nested():
        conn.execute(text("SET LOCAL session_replication_role = replica"))       # a row as migration 0013 left it
        conn.execute(text("""UPDATE identity_projection.staff_role_grant SET status = 'ACTIVE', decided_by_account = :c,
                             decided_at = now() - interval '2 years', decision_reason = 'before WP-0102' WHERE id = :g"""),
                     {"c": account(admin2), "g": g["id"]})
    assert "valuation_officer" in roles(candidate)


def test_the_database_enforces_expiry(conn) -> None:
    who, maker, checker = _accounts(conn, 3)
    grant = _proposed(conn, who, maker)
    decide_sql = """UPDATE identity_projection.staff_role_grant SET status = 'ACTIVE', decided_by_account = :c,
                    decided_at = now(), decision_reason = 'okay', expires_at = {expiry} WHERE id = :g"""
    _rejected(conn, decide_sql.format(expiry="NULL"), {"c": checker, "g": grant}, "not allowed")
    _rejected(conn, decide_sql.format(expiry="now() + interval '13 months'"), {"c": checker, "g": grant}, "not allowed")
    _rejected(conn, decide_sql.format(expiry="now() - interval '1 day'"), {"c": checker, "g": grant}, "not allowed")
    _rejected(conn, """INSERT INTO identity_projection.staff_role_grant
                           (account_id, role, proposed_by_account, proposal_reason, valid_months)
                       VALUES (:a, 'valuation_officer', :c, 'too long', 13)""", {"a": checker, "c": maker}, "valid_months")
    _rejected(conn, """INSERT INTO identity_projection.staff_role_grant
                           (account_id, role, proposed_by_account, proposal_reason, expires_at)
                       VALUES (:a, 'valuation_officer', :c, 'preset', now())""", {"a": checker, "c": maker}, "without an expiry")
    conn.execute(text(decide_sql.format(expiry="now() + interval '6 months'")), {"c": checker, "g": grant})
    expire = "UPDATE identity_projection.staff_role_grant SET status = 'EXPIRED' WHERE id = :g"
    _rejected(conn, expire, {"g": grant}, "not allowed")                     # not yet expired
    _rejected(conn, "UPDATE identity_projection.staff_role_grant SET expires_at = now() + interval '1 year' WHERE id = :g",
              {"g": grant}, "not allowed")                                 # an approval's expiry cannot be extended
    old = _proposed(conn, checker, maker)
    _approve_backdated(conn, old, who, months_ago=13)
    conn.execute(text(expire), {"g": old})
    _rejected(conn, "UPDATE identity_projection.staff_role_grant SET status = 'ACTIVE' WHERE id = :g", {"g": old}, "not allowed")
