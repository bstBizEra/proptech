"""Races in the link-request flow on real PostgreSQL (WP-0071 findings P1-P3; fixed in WP-0073 and WP-0074).

The TLA+ model (apps/api/formal/claim_archive, skill verify-claim-archive) found them at READ COMMITTED. These tests
drive the real endpoints over separate pooled connections and pause one request inside its transaction, before
commit, while the other runs:
- P1: archive_asset is paused after its UPDATE while the reviewer's VERIFY runs. Nobody may join an archived asset
  (WP-0062), so the request must not end VERIFIED.
- P2: a link request is paused after its first transaction read the asset as ACTIVE while the owner archives it.
  request_link must answer TITLE_ARCHIVED (WP-0069) and leave no request on the archived asset.
- P3: a link request is paused after its INSERT while a second representative of the same company asks with another
  role. request_link promises one live request or relationship per party and asset (ALREADY_LINKED).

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
from tests.test_assets_db import DECIDE_MANDATE, deed, onboarded, register  # noqa: E402


@pytest.fixture
def race_db():
    """A fresh migrated database per test: each race commits its own deed, people and requests."""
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
    assert answers["decide"].status_code == 409, answers["decide"].text   # the reviewer is told the asset is archived
    assert answers["decide"].json()["detail"]["code"] == "ASSET_ARCHIVED"


def test_a_company_cannot_keep_two_live_requests_for_one_asset(api, monkeypatch) -> None:
    """Two verified representatives of one company ask for it at once, with different roles.

    Requests from one account cannot overlap (the paused request's foreign keys hold a key-share lock on the account
    row, and the next request's sync_account reads that row FOR UPDATE), so the race needs two accounts.
    """
    client, idp, conn, eng = api
    noy, other = User(client, idp, "noy"), User(client, idp, "somchai")
    khamla = User(client, idp, "khamla")
    admin = User(client, idp, "admin-1", roles=("customer", "platform_admin"))
    onboarded(noy)
    register(noy, conn, title=deed())
    onboarded(other, "ທ້າວ ສົມໃຈ")
    org = other.create_org().json()
    assert admin.post(f"/api/v1/admin/mandates/{org['my_mandate']['id']}/decision", json=DECIDE_MANDATE).status_code == 200
    code = other.post(f"/api/v1/organizations/{org['id']}/invitations", json={"role": "DELEGATE"}).json()["code"]
    onboarded(khamla, "ທ້າວ ຄຳຫຼ້າ")
    joined = khamla.post("/api/v1/invitations/accept", json={"code": code}).json()
    assert admin.post(f"/api/v1/admin/mandates/{joined['my_mandate']['id']}/decision",
                      json=DECIDE_MANDATE).status_code == 200

    # Pause the first request after its INSERT, inside its transaction: request_link audits just before commit.
    written, release = threading.Event(), threading.Event()
    real_audit = Caller.audit

    def audit_then_pause(self, c, action, *args, **kw):
        real_audit(self, c, action, *args, **kw)
        if action == "ASSET_RELATIONSHIP_REQUESTED" and not written.is_set():
            written.set()
            release.wait(timeout=30)

    monkeypatch.setattr(Caller, "audit", audit_then_pause)
    answers = {}
    first = threading.Thread(target=lambda: answers.__setitem__(
        "first", ask(other, role="BORROWER", holder=org["id"])))
    second = threading.Thread(target=lambda: answers.__setitem__(
        "second", ask(khamla, role="BENEFICIAL_OWNER", holder=org["id"])))
    first.start()
    assert written.wait(timeout=15), "the first request never reached its audit"
    second.start()
    second.join(timeout=3)
    release.set()
    first.join(timeout=15)
    second.join(timeout=15)
    assert answers["first"].status_code == 201, answers["first"].text

    with eng.connect() as fresh:
        live = fresh.execute(text("""SELECT role FROM asset.party_relationship
                                     WHERE party_id = :p AND status IN ('REQUESTED', 'CLAIMED', 'VERIFIED')
                                     ORDER BY role"""), {"p": org["id"]}).scalars().all()
    assert live == ["BORROWER"], f"live requests from one company for one asset: {live}; second answered " \
                                 f"{answers['second'].status_code}"
    assert answers["second"].status_code == 409, answers["second"].text   # the company already asked
    assert answers["second"].json()["detail"]["code"] == "ALREADY_LINKED"


def test_a_request_does_not_land_on_an_asset_archived_while_it_was_made(api, monkeypatch) -> None:
    client, idp, conn, eng = api
    noy, other = User(client, idp, "noy"), User(client, idp, "somchai")
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    onboarded(other, "ທ້າວ ສົມໃຈ")

    # Pause request_link inside its first transaction, after it read the asset as ACTIVE: it audits the attempt last.
    read_active, release = threading.Event(), threading.Event()
    real_audit = Caller.audit

    def audit_then_pause(self, c, action, *args, **kw):
        real_audit(self, c, action, *args, **kw)
        if action == "ASSET_LINK_REQUESTED":
            read_active.set()
            release.wait(timeout=30)

    monkeypatch.setattr(Caller, "audit", audit_then_pause)
    answers = {}
    request = threading.Thread(target=lambda: answers.__setitem__("request", ask(other, role="BORROWER")))
    request.start()
    assert read_active.wait(timeout=15), "request_link never reached its audit"
    version = noy.get(f"/api/v1/assets/{asset['id']}").json()["record_version"]
    archived = noy.post(f"/api/v1/assets/{asset['id']}/archive", json={"reason": "Sold the land"},
                        headers={"If-Match": f'"{version}"'})
    assert archived.status_code == 200, archived.text          # the owner is not held up by the pending request
    release.set()
    request.join(timeout=15)

    with eng.connect() as fresh:
        requested = fresh.execute(text("""SELECT status FROM asset.party_relationship
                                          WHERE asset_id = :a AND origin = 'CLAIM_EXISTING'"""),
                                  {"a": asset["id"]}).scalars().all()
    assert requested == [], (f"a request landed on the archived asset: {requested}; request_link answered "
                             f"{answers['request'].status_code}")
    assert answers["request"].status_code == 409, answers["request"].text   # the person is sent to support
    assert answers["request"].json()["detail"]["code"] == "TITLE_ARCHIVED"
