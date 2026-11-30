"""WP-0071 finding P1 on real PostgreSQL: a reviewer can verify a link request while the owner's archive is in flight.

WP-0062 promises that nobody joins an archived asset; decide_claim checks it with require_active, a plain SELECT.
The TLA+ model (apps/api/formal/claim_archive, skill verify-claim-archive) found that at READ COMMITTED that
SELECT does not wait for archive_asset's FOR UPDATE lock. This test drives the real endpoints over separate
pooled connections: archive_asset is paused inside its transaction after its UPDATE (before commit), the reviewer's
VERIFY runs meanwhile, then the archive commits. The promise holds only if the asset does not end up ARCHIVED
with the request VERIFIED.

It needs committed data seen by two connections, so it builds its own database (migrated with alembic from
database/, which needs `uv`) and drops it afterwards; the shared test database is not touched.
Needs TEST_DATABASE_URL with a role that may CREATE DATABASE; skipped without it.
"""

import json
import os
import subprocess
import threading
import uuid
from datetime import date

import pytest

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402

from proptech_api.identity.access import Caller  # noqa: E402
from proptech_api.identity.router import get_verifier  # noqa: E402
from proptech_api.main import app  # noqa: E402
from proptech_api.reference import db  # noqa: E402
from proptech_api.reference.loaders import load_admin_seed  # noqa: E402
from tests.identity_support import LocalIssuer  # noqa: E402
from tests.profiles_support import ROOT, SEED, User  # noqa: E402
from tests.test_asset_requests_db import ask  # noqa: E402
from tests.test_assets_db import deed, onboarded, register  # noqa: E402


@pytest.fixture(scope="module")
def race_db():
    base = make_url(DB_URL)
    name = f"{base.database}_race_{uuid.uuid4().hex[:8]}"
    url = base.set(database=name).render_as_string(hide_password=False)
    server = create_engine(base, isolation_level="AUTOCOMMIT")
    with server.connect() as c:
        c.execute(text(f'CREATE DATABASE "{name}"'))
    try:
        subprocess.run(["uv", "run", "--frozen", "alembic", "-c", "migrations/alembic.ini", "upgrade", "head"],
                       cwd=ROOT / "database", env={**os.environ, "DATABASE_URL": url}, check=True,
                       capture_output=True)
        eng = create_engine(url)
        with eng.begin() as c:
            load_admin_seed(c, json.loads((SEED / "lao-provinces.json").read_text(encoding="utf-8")),
                            json.loads((SEED / "lao-districts-ngd-2019.geojson").read_text(encoding="utf-8")),
                            date(2019, 1, 1))
        eng.dispose()
        yield url
    finally:
        with server.connect() as c:
            c.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
        server.dispose()


@pytest.fixture
def api(race_db, monkeypatch):
    """The app on the race database with its real per-request connections (no shared test connection)."""
    eng = create_engine(race_db, pool_size=6)
    monkeypatch.setattr(db, "engine", lambda: eng)
    idp = LocalIssuer()
    verifier = idp.verifier()
    app.dependency_overrides.pop(db.get_connection, None)
    app.dependency_overrides[get_verifier] = lambda: verifier
    with TestClient(app) as client, eng.connect() as conn:
        yield client, idp, conn, eng
    app.dependency_overrides.clear()
    eng.dispose()


@pytest.mark.xfail(strict=True, reason="WP-0071 finding P1: require_active does not wait for an in-flight archive. "
                                       "When fixed, remove this mark and flip P1 in apps/api/formal/claim_archive/expected.txt.")
def test_a_request_cannot_be_verified_while_the_asset_is_being_archived(api, monkeypatch) -> None:
    client, idp, conn, eng = api
    noy, other = User(client, idp, "noy"), User(client, idp, "somchai")
    admin = User(client, idp, "admin-1", roles=("customer", "platform_admin"))
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    onboarded(other, "ທ້າວ ສົມໃຈ")
    request = ask(other, role="BORROWER")                      # not an ownership role: VERIFY needs no document
    assert request.status_code == 201, request.text
    version = noy.get(f"/api/v1/assets/{asset['id']}").json()["record_version"]

    # Pause archive_asset after its UPDATE, inside its transaction: _set_status audits just before commit.
    written, release = threading.Event(), threading.Event()
    real_audit = Caller.audit

    def audit_then_pause(self, c, action, *args, **kw):
        real_audit(self, c, action, *args, **kw)
        if action == "ASSET_ARCHIVED":
            written.set()
            release.wait(timeout=30)

    monkeypatch.setattr(Caller, "audit", audit_then_pause)
    answers = {}
    archive = threading.Thread(target=lambda: answers.__setitem__("archive", noy.post(
        f"/api/v1/assets/{asset['id']}/archive", json={"reason": "Sold the land"},
        headers={"If-Match": f'"{version}"'})))
    decide = threading.Thread(target=lambda: answers.__setitem__("decide", admin.post(
        f"/api/v1/admin/asset-claims/{request.json()['id']}/decision",
        json={"decision": "VERIFY", "evidence_ref": "loan agreement LN-7", "reason": "lender named in agreement"})))
    archive.start()
    assert written.wait(timeout=15), "archive_asset never reached its audit"
    decide.start()
    decide.join(timeout=3)                    # on main it returns at once; a locking fix makes it wait for the archive
    release.set()
    archive.join(timeout=15)
    decide.join(timeout=15)
    assert answers["archive"].status_code == 200, answers["archive"].text

    with eng.connect() as fresh:
        asset_status = fresh.execute(text("SELECT status FROM asset.asset WHERE id = :a"), {"a": asset["id"]}).scalar()
        request_status = fresh.execute(text("SELECT status FROM asset.party_relationship WHERE id = :r"),
                                       {"r": request.json()["id"]}).scalar()
    assert asset_status == "ARCHIVED"
    assert request_status != "VERIFIED", (
        f"joined an archived asset: decide_claim answered {answers['decide'].status_code}, "
        f"asset {asset_status}, request {request_status}")
