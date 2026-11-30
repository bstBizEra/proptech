"""Job queue and worker (WP-0098, BPP-BE-001 BE-13, decision B-2) on real PostgreSQL, rolled back per test."""

import os

import pytest
from sqlalchemy import text

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from proptech_api import worker  # noqa: E402
from proptech_api.evidence.rescan import rescan  # noqa: E402
from proptech_api.worker import queue  # noqa: E402
from tests.evidence_support import FakeScanner, FakeStore  # noqa: E402
from tests.profiles_support import client, conn, engine, idp, noy  # noqa: E402,F401  (pytest fixtures)


def job(conn, job_id):
    return conn.execute(text("SELECT * FROM workflow.job WHERE id = :j"), {"j": job_id}).one()


def expire_lease(conn, job_id):
    conn.execute(text("UPDATE workflow.job SET lease_expires_at = now() - interval '1 second' WHERE id = :j"),
                 {"j": job_id})


def make_due(conn, job_id):
    conn.execute(text("UPDATE workflow.job SET run_after = now() - interval '1 second' WHERE id = :j"), {"j": job_id})


def test_two_claims_never_get_the_same_job_and_a_claim_holds_a_lease(conn) -> None:
    a = queue.enqueue(conn, "test.echo")
    b = queue.enqueue(conn, "test.echo")
    first = queue.claim(conn, "w1", ["test.echo"])
    second = queue.claim(conn, "w2", ["test.echo"])
    assert {first.id, second.id} == {a, b}
    assert queue.claim(conn, "w3", ["test.echo"]) is None
    row = job(conn, first.id)
    assert (row.status, row.attempts, row.lease_owner) == ("RUNNING", 1, "w1") and row.lease_expires_at is not None


def test_a_job_locked_by_one_worker_is_skipped_by_another(engine) -> None:
    """Two live connections: while worker A's claim is uncommitted, worker B passes over that row (SKIP LOCKED)."""
    with engine.begin() as setup:
        ids = [queue.enqueue(setup, "test.race"), queue.enqueue(setup, "test.race")]
    try:
        with engine.connect() as a, engine.connect() as b:
            with a.begin():
                first = queue.claim(a, "wA", ["test.race"])
                with b.begin():
                    second = queue.claim(b, "wB", ["test.race"])       # returns at once, does not wait on A
                    third = queue.claim(b, "wB", ["test.race"])
            assert first.id != second.id and {first.id, second.id} == set(ids) and third is None
    finally:
        with engine.begin() as cleanup:
            cleanup.execute(text("DELETE FROM workflow.job WHERE kind = 'test.race'"))


def test_only_the_lease_holder_completes_a_job(conn) -> None:
    j = queue.enqueue(conn, "test.echo")
    queue.claim(conn, "w1", ["test.echo"])
    assert queue.complete(conn, j, "w2") is False
    assert queue.complete(conn, j, "w1") is True
    row = job(conn, j)
    assert (row.status, row.lease_owner) == ("DONE", None) and row.finished_at is not None


def test_a_job_whose_lease_expired_is_claimed_again(conn) -> None:
    j = queue.enqueue(conn, "test.echo")
    queue.claim(conn, "dead-worker", ["test.echo"])
    assert queue.claim(conn, "w2", ["test.echo"]) is None        # lease still held
    expire_lease(conn, j)
    again = queue.claim(conn, "w2", ["test.echo"])
    assert again.id == j and job(conn, j).attempts == 2 and job(conn, j).lease_owner == "w2"


def test_a_failed_job_backs_off_then_goes_dead(conn) -> None:
    j = queue.enqueue(conn, "test.echo", max_attempts=2)
    queue.claim(conn, "w1", ["test.echo"])
    queue.fail(conn, j, "w1", "ScannerUnavailable")
    row = job(conn, j)
    assert row.status == "QUEUED" and row.last_error == "ScannerUnavailable"
    assert conn.execute(text("SELECT run_after > now() FROM workflow.job WHERE id = :j"), {"j": j}).scalar()
    assert queue.claim(conn, "w1", ["test.echo"]) is None        # not due yet
    make_due(conn, j)
    queue.claim(conn, "w1", ["test.echo"])
    queue.fail(conn, j, "w1", "ScannerUnavailable")
    assert job(conn, j).status == "DEAD"
    make_due(conn, j)
    assert queue.claim(conn, "w1", ["test.echo"]) is None


def test_a_job_that_keeps_crashing_its_worker_goes_dead(conn) -> None:
    j = queue.enqueue(conn, "test.echo", max_attempts=1)
    queue.claim(conn, "w1", ["test.echo"])
    expire_lease(conn, j)
    assert queue.claim(conn, "w2", ["test.echo"]) is None
    queue.bury_expired(conn)
    assert job(conn, j).status == "DEAD" and job(conn, j).last_error == "LeaseExpired"


def test_a_scheduled_kind_is_queued_once(conn) -> None:
    worker.schedule(conn, {"test.echo": 300})
    worker.schedule(conn, {"test.echo": 300})
    assert conn.execute(text("SELECT count(*) FROM workflow.job WHERE kind = 'test.echo'")).scalar() == 1


def test_after_a_scheduled_run_the_next_waits_for_its_interval(conn) -> None:
    worker.schedule(conn, {"test.echo": 300})
    done = worker.run_once(conn, "w1", {"test.echo": lambda c, payload: {"ok": True}}, intervals={})
    assert done == 1
    worker.schedule(conn, {"test.echo": 300})
    later = conn.execute(text("""SELECT run_after > now() + interval '4 minutes' FROM workflow.job
                                 WHERE kind = 'test.echo' AND status = 'QUEUED'""")).scalar()
    assert later is True


def test_a_handler_error_is_recorded_by_class_name_only(conn) -> None:
    j = queue.enqueue(conn, "test.boom")

    def boom(c, payload):
        raise ValueError("secret detail about a person")

    assert worker.run_once(conn, "w1", {"test.boom": boom}, intervals={}) == 0
    row = job(conn, j)
    assert row.status == "QUEUED" and row.last_error == "ValueError" and row.attempts == 1


def test_one_pass_runs_the_real_rescan_and_purge(conn, noy) -> None:
    store, scanner = FakeStore(), FakeScanner()
    store.objects["t01/other/x"] = b"%PDF-1.4 test"
    assert noy.get("/api/v1/me").status_code == 200                # the account row the document needs
    conn.execute(text("""INSERT INTO evidence.document (id, object_key, document_type, media_type, size_bytes, sha256,
                             original_filename, uploaded_by_account, scan_status, encryption_status, classification)
                         SELECT gen_random_uuid(), 't01/other/x', 'OTHER', 'application/pdf', 13, repeat('a', 64),
                                'x.pdf', id, 'PENDING', 'NONE', 'CONFIDENTIAL'
                         FROM identity_projection.account LIMIT 1"""))
    handlers = {"evidence.rescan": lambda c, p: rescan(c, store, scanner, p.get("limit", 50)),
                "contact.purge": worker.handlers.HANDLERS["contact.purge"]}
    queue.enqueue(conn, "evidence.rescan")
    queue.enqueue(conn, "contact.purge")
    assert worker.run_once(conn, "w1", handlers, intervals={}) == 2
    assert conn.execute(text("SELECT count(*) FROM workflow.job WHERE status = 'DONE'")).scalar() == 2
    assert conn.execute(text("SELECT count(*) FROM evidence.document WHERE scan_status = 'PENDING'")).scalar() == 0


def test_the_worker_does_nothing_unless_enabled(monkeypatch, capsys) -> None:
    from proptech_api.worker import __main__ as entry
    monkeypatch.delenv("WORKER_ENABLED", raising=False)
    monkeypatch.setattr(entry, "engine", lambda: (_ for _ in ()).throw(AssertionError("touched the database")))
    assert entry.main() == 0
    assert "WORKER_ENABLED" in capsys.readouterr().err
