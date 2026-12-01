"""Shared fixtures for DB-backed profile/invitation tests (real PostgreSQL, rolled back per test)."""

import json
import os
from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from proptech_api.identity.access import CURRENT_DOCUMENTS
from proptech_api.identity.router import get_verifier
from proptech_api.main import app
from proptech_api.reference.db import get_connection
from proptech_api.reference.loaders import load_admin_seed
from tests.identity_support import LocalIssuer

DB_URL = os.environ.get("TEST_DATABASE_URL")

ROOT = Path(__file__).resolve().parents[3]
SEED = ROOT / "database" / "seed" / "geo"
FIXTURES = Path(__file__).parent / "fixtures"


@pytest.fixture(scope="module")
def engine():
    eng = create_engine(DB_URL)
    yield eng
    eng.dispose()


@pytest.fixture
def conn(engine):
    connection = engine.connect()
    tx = connection.begin()
    load_admin_seed(connection, json.loads((SEED / "lao-provinces.json").read_text(encoding="utf-8")),
                    json.loads((SEED / "lao-districts-ngd-2019.geojson").read_text(encoding="utf-8")),
                    date(2019, 1, 1))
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


class User:
    def __init__(self, client, idp, sub, roles=("customer",), verified=True):
        self.client, self.idp, self.sub, self.roles, self.verified = client, idp, sub, list(roles), verified

    def h(self):
        return {"Authorization": "Bearer " + self.idp.token(sub=self.sub, roles=self.roles,
                                                          email_verified=self.verified)}

    def get(self, url, **kw):
        return self.client.get(url, headers=self.h(), **kw)

    def put(self, url, headers=None, **kw):
        return self.client.put(url, headers={**self.h(), **(headers or {})}, **kw)

    def post(self, url, headers=None, **kw):
        return self.client.post(url, headers={**self.h(), **(headers or {})}, **kw)

    def patch(self, url, headers=None, **kw):
        return self.client.patch(url, headers={**self.h(), **(headers or {})}, **kw)

    def onboard(self, name_lo="ນາງ ນ້ອຍ ທົດສອບ"):
        for doc, ver in CURRENT_DOCUMENTS.items():
            assert self.post("/api/v1/consents", json={"document": doc, "version": ver}).status_code == 204
        r = self.put("/api/v1/profile", json={"name_lo": name_lo, "name_en": "Noy Test"})
        assert r.status_code == 200, r.text
        return r.json()

    def create_org(self, reg="0123-456789", **extra):
        body = {"legal_name_lo": "ບໍລິສັດ ທົດສອບ ຈຳກັດ", "legal_name_en": "Test Co., Ltd.",
                "enterprise_form": "LIMITED_COMPANY", "registration_number": reg, **extra}
        return self.post("/api/v1/organizations", json=body)


@pytest.fixture
def noy(client, idp):
    return User(client, idp, "noy")


@pytest.fixture
def other(client, idp):
    return User(client, idp, "somchai")


@pytest.fixture
def admin(client, idp):
    return User(client, idp, "admin-1", roles=("customer", "platform_admin"))


def grant_valuer(conn, user):
    """Give `user` the valuation officer role the only way it exists (WP-0031): an ACTIVE grant in PropTech,
    proposed and approved by two other accounts. A token claim for the role is ignored."""
    account = user.get("/api/v1/me").json()["account_id"]
    staff = []
    for sub in ("grant-maker", "grant-checker"):
        conn.execute(text("""INSERT INTO identity_projection.account (issuer, subject, status) VALUES ('test', :s, 'ACTIVE')
                             ON CONFLICT (issuer, subject) DO NOTHING"""), {"s": sub})
        staff.append(conn.execute(text("SELECT id FROM identity_projection.account WHERE issuer = 'test' AND subject = :s"),
                                  {"s": sub}).scalar())
    grant = conn.execute(text("""INSERT INTO identity_projection.staff_role_grant
                                     (account_id, role, proposed_by_account, proposal_reason)
                                 VALUES (:a, 'valuation_officer', :m, 'test fixture') RETURNING id"""),
                         {"a": account, "m": staff[0]}).scalar()
    conn.execute(text("""UPDATE identity_projection.staff_role_grant SET status = 'ACTIVE', decided_by_account = :c,
                             decided_at = now(), decision_reason = 'test fixture',
                             expires_at = now() + interval '12 months' WHERE id = :g"""), {"c": staff[1], "g": grant})
    return user


@pytest.fixture
def valuer(client, idp, conn):
    """Market prices and valuation review (WP-0028): a valuer, not a platform admin; role granted in PropTech (WP-0031)."""
    return grant_valuer(conn, User(client, idp, "valuer-1"))


def audit(conn, action):
    return conn.execute(text("SELECT count(*) FROM audit.audit_event WHERE action = :a"), {"a": action}).scalar()


def unit_ids(conn, province_en, district_en):
    return conn.execute(text("""
        SELECT p.id AS p, d.id AS d FROM reference.admin_district d
        JOIN reference.admin_province p ON p.id = d.province_id
        WHERE p.name_en = :p AND d.name_en = :d AND d.valid_to IS NULL
    """), {"p": province_en, "d": district_en}).one()


