"""Shared fixtures for DB-backed profile/invitation tests (real PostgreSQL, rolled back per test)."""

import json
import os
from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from proptech_api.customer.router import CURRENT_DOCUMENTS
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

    def put(self, url, **kw):
        return self.client.put(url, headers=self.h(), **kw)

    def post(self, url, **kw):
        return self.client.post(url, headers=self.h(), **kw)

    def patch(self, url, **kw):
        return self.client.patch(url, headers=self.h(), **kw)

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


@pytest.fixture
def valuer(client, idp):
    """Market prices and valuation review (WP-0028): a valuer, not a platform admin."""
    return User(client, idp, "valuer-1", roles=("customer", "valuation_officer"))


def audit(conn, action):
    return conn.execute(text("SELECT count(*) FROM audit.audit_event WHERE action = :a"), {"a": action}).scalar()


def unit_ids(conn, province_en, district_en):
    return conn.execute(text("""
        SELECT p.id AS p, d.id AS d FROM reference.admin_district d
        JOIN reference.admin_province p ON p.id = d.province_id
        WHERE p.name_en = :p AND d.name_en = :d AND d.valid_to IS NULL
    """), {"p": province_en, "d": district_en}).one()


