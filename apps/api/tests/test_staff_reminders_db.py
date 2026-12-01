"""Grant expiry reminders (WP-0106) on real PostgreSQL, rolled back per test."""

import os

import pytest
from sqlalchemy import text

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from proptech_api import worker  # noqa: E402
from proptech_api.staff.reminders import remind_expiring  # noqa: E402
from proptech_api.worker.handlers import HANDLERS, SCHEDULE  # noqa: E402
from tests.profiles_support import conn, engine  # noqa: E402,F401  (pytest fixtures)


def account(conn, subject, admin=False):
    return conn.execute(text("""INSERT INTO identity_projection.account (issuer, subject, status, platform_admin)
                                VALUES ('test', :s, 'ACTIVE', :a) RETURNING id"""), {"s": subject, "a": admin}).scalar()


def grant(conn, officer, maker, checker, expires_in_days=None, status="ACTIVE"):
    """A grant approved long enough ago that it now expires in `expires_in_days` (within its 12 months)."""
    g = conn.execute(text("""INSERT INTO identity_projection.staff_role_grant (account_id, role, proposed_by_account, proposal_reason)
                             VALUES (:a, 'valuation_officer', :m, 'appointed') RETURNING id"""),
                     {"a": officer, "m": maker}).scalar()
    if status == "ACTIVE":
        conn.execute(text("""UPDATE identity_projection.staff_role_grant
                             SET status = 'ACTIVE', decided_by_account = :c, decision_reason = 'approved',
                                 expires_at = now() + make_interval(days => :d),
                                 decided_at = now() + make_interval(days => :d) - interval '12 months'
                             WHERE id = :g"""), {"c": checker, "d": expires_in_days, "g": g})
    return g


def sent(conn):
    return sorted(conn.execute(text("""SELECT recipient_account::text, outcome FROM outbox.notification
                                       WHERE kind = 'STAFF_ROLE_EXPIRING'""")).all())


@pytest.fixture
def people(conn):
    return {"officer": account(conn, "officer"), "maker": account(conn, "admin-a", admin=True),
            "checker": account(conn, "admin-b", admin=True), "customer": account(conn, "someone")}


def test_a_grant_expiring_within_30_days_tells_its_officer_and_the_other_admins_once(conn, people) -> None:
    g = grant(conn, people["officer"], people["maker"], people["checker"], expires_in_days=10)
    assert remind_expiring(conn) == {"due": 1}
    assert remind_expiring(conn) == {"due": 1}                         # the daily rerun sends nothing new
    assert sent(conn) == sorted([(str(people["officer"]), "EXPIRING"), (str(people["maker"]), "RENEWAL_DUE"),
                                 (str(people["checker"]), "RENEWAL_DUE")])
    assert conn.execute(text("SELECT count(*) FROM outbox.notification WHERE subject_id = :g AND link_id IS NOT NULL"),
                        {"g": g}).scalar() == 0


def test_grants_not_due_tell_no_one(conn, people) -> None:
    officers = [account(conn, f"officer-{i}") for i in range(4)]
    grant(conn, officers[0], people["maker"], people["checker"], expires_in_days=60)      # later
    grant(conn, officers[1], people["maker"], people["checker"], expires_in_days=-1)      # already lapsed
    grant(conn, officers[2], people["maker"], people["checker"], status="PROPOSED")       # not approved
    legacy = grant(conn, officers[3], people["maker"], people["checker"], status="PROPOSED")
    with conn.begin_nested():
        conn.execute(text("SET LOCAL session_replication_role = replica"))               # approved before WP-0102
        conn.execute(text("""UPDATE identity_projection.staff_role_grant SET status = 'ACTIVE', decided_by_account = :c,
                             decided_at = now() - interval '2 years', decision_reason = 'old' WHERE id = :g"""),
                     {"c": people["checker"], "g": legacy})
    assert remind_expiring(conn) == {"due": 0}
    assert sent(conn) == []


def test_an_officer_who_is_also_an_admin_gets_the_officer_message_only(conn, people) -> None:
    both = account(conn, "officer-admin", admin=True)
    grant(conn, both, people["maker"], people["checker"], expires_in_days=5)
    remind_expiring(conn)
    assert (str(both), "RENEWAL_DUE") not in sent(conn) and (str(both), "EXPIRING") in sent(conn)


def test_inactive_admins_are_not_told(conn, people) -> None:
    gone = account(conn, "admin-gone", admin=True)
    conn.execute(text("UPDATE identity_projection.account SET status = 'SUSPENDED' WHERE id = :a"), {"a": gone})
    grant(conn, people["officer"], people["maker"], people["checker"], expires_in_days=10)
    remind_expiring(conn)
    assert str(gone) not in {r for r, _ in sent(conn)}


def test_the_worker_runs_the_reminders_daily(conn, people) -> None:
    assert SCHEDULE["staff.expiry_reminders"] == 86400 and "staff.expiry_reminders" in HANDLERS
    grant(conn, people["officer"], people["maker"], people["checker"], expires_in_days=10)
    done = worker.run_once(conn, "w1", {"staff.expiry_reminders": HANDLERS["staff.expiry_reminders"]},
                           intervals={"staff.expiry_reminders": 86400})
    assert done == 1 and len(sent(conn)) == 3
