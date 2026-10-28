"""Profiles slice against real PostgreSQL (WP-0013; FR-PRO-01..03, FR-REG-01, FR-AUD-01, NFR-SEC-02).

Needs a DEDICATED migrated test database in TEST_DATABASE_URL.
"""

import json
import os
from datetime import date
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from fastapi.testclient import TestClient  # noqa: E402

from proptech_api.customer.router import CURRENT_DOCUMENTS  # noqa: E402
from proptech_api.identity.router import get_verifier  # noqa: E402
from proptech_api.main import app  # noqa: E402
from proptech_api.reference.db import get_connection  # noqa: E402
from proptech_api.reference.loaders import import_villages, load_admin_seed  # noqa: E402
from tests.identity_support import LocalIssuer  # noqa: E402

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


def audit(conn, action):
    return conn.execute(text("SELECT count(*) FROM audit.audit_event WHERE action = :a"), {"a": action}).scalar()


def unit_ids(conn, province_en, district_en):
    return conn.execute(text("""
        SELECT p.id AS p, d.id AS d FROM reference.admin_district d
        JOIN reference.admin_province p ON p.id = d.province_id
        WHERE p.name_en = :p AND d.name_en = :d AND d.valid_to IS NULL
    """), {"p": province_en, "d": district_en}).one()


# --- consent & individual profile -------------------------------------------

def test_profile_requires_current_consents(noy) -> None:
    r = noy.put("/api/v1/profile", json={"name_lo": "ທົດສອບ"})
    assert r.status_code == 428 and set(r.json()["detail"]["documents"]) == {"TERMS", "PRIVACY"}
    assert noy.post("/api/v1/consents", json={"document": "TERMS", "version": "OLD"}).status_code == 409
    noy.onboard()
    assert all(c["accepted"] for c in noy.get("/api/v1/consents").json())


def test_lao_name_round_trips_byte_exact_and_changes_are_audited(noy, conn) -> None:
    created = noy.onboard(name_lo="ທ້າວ ສົມໃຈ ໄຊຍະວົງ")
    assert created["name_lo"] == "ທ້າວ ສົມໃຈ ໄຊຍະວົງ" and created["verification_level"] == "BASIC"
    noy.put("/api/v1/profile", json={"name_lo": "ທ້າວ ສົມໃຈ", "occupation": "ຊາວກະສິກອນ"})
    assert noy.get("/api/v1/profile").json()["occupation"] == "ຊາວກະສິກອນ"
    assert audit(conn, "PERSON_PROFILE_CREATED") == 1 and audit(conn, "PERSON_PROFILE_UPDATED") == 1
    assert audit(conn, "CONSENT_ACCEPTED") == 2


@pytest.mark.parametrize("field", [{"verification_level": "ENHANCED_DUE_DILIGENCE"}, {"party_id": "x"}])
def test_profile_edit_cannot_self_escalate(noy, field) -> None:
    noy.onboard()
    assert noy.put("/api/v1/profile", json={"name_lo": "ກ", **field}).status_code == 422


# --- organizations -----------------------------------------------------------

def test_organization_creation_preconditions(client, idp, noy) -> None:
    pending = User(client, idp, "pending-user", verified=False)
    pending.onboard()
    assert pending.create_org().status_code == 403             # contact not verified (FR-REG-02)
    for doc, ver in CURRENT_DOCUMENTS.items():
        noy.post("/api/v1/consents", json={"document": doc, "version": ver})
    assert noy.create_org().status_code == 409                 # no personal profile yet


def test_create_organization_claims_mandate_and_audits(noy, conn) -> None:
    noy.onboard()
    r = noy.create_org(tax_id="1234-5678-9012", registration_date="2020-05-01", my_role="DIRECTOR")
    assert r.status_code == 201, r.text
    org = r.json()
    assert org["verification_level"] == "BASIC" and org["tax_id"] == "123456789012"
    assert org["my_mandate"]["status"] == "CLAIMED" and org["my_mandate"]["role"] == "DIRECTOR"
    assert [o["id"] for o in noy.get("/api/v1/organizations").json()] == [org["id"]]
    assert audit(conn, "ORGANIZATION_CREATED") == 1 and audit(conn, "MANDATE_CLAIMED") == 1


@pytest.mark.parametrize("tin", ["12345678901", "1234567890123", "ABCDEFGHIJKL"])
def test_tax_id_must_be_12_digits(noy, tin) -> None:
    noy.onboard()
    assert noy.create_org(tax_id=tin).status_code == 422


@pytest.mark.parametrize("variant", ["0123456789", "0123 456 789", "0123-456789", "  0123.456.789 "])
def test_same_registration_number_in_any_format_is_a_duplicate(noy, other, conn, variant) -> None:
    noy.onboard(); other.onboard(name_lo="ທ້າວ ສົມໃຈ")
    assert noy.create_org(reg="0123-456789").status_code == 201
    r = other.create_org(reg=variant)
    assert r.status_code == 409 and r.json()["code"] == "DUPLICATE_REGISTRATION"
    assert "Test Co" not in r.text                             # reveals nothing about the holder
    assert audit(conn, "ORGANIZATION_DUPLICATE_REJECTED") == 1  # fraud signal survives the 409


def test_non_members_cannot_see_or_touch_an_organization(noy, other) -> None:
    noy.onboard(); other.onboard(name_lo="ທ້າວ ສົມໃຈ")
    org = noy.create_org().json()
    for call in (lambda: other.get(f"/api/v1/organizations/{org['id']}"),
                 lambda: other.patch(f"/api/v1/organizations/{org['id']}", json={"legal_name_en": "Hijack"}),
                 lambda: other.get(f"/api/v1/organizations/{org['id']}/representatives")):
        assert call().status_code == 404
    assert other.get("/api/v1/organizations").json() == []
    assert other.get("/api/v1/organizations/00000000-0000-0000-0000-000000000000").status_code == 404


@pytest.mark.parametrize("field", [{"verification_level": "OWNERSHIP_VERIFIED"}, {"status": "CLOSED"},
                                   {"my_mandate": {"status": "VERIFIED"}}])
def test_organization_edit_cannot_self_escalate(noy, field) -> None:
    noy.onboard()
    org = noy.create_org().json()
    assert noy.patch(f"/api/v1/organizations/{org['id']}", json=field).status_code == 422


def test_representatives_never_expose_contact_or_id_data(noy) -> None:
    noy.onboard()
    noy.put("/api/v1/profile", json={"name_lo": "ນາງ ນ້ອຍ", "phone": "+856 20 5555 5555",
                                     "id_document_ref": "ID-SECRET-1"})
    org = noy.create_org().json()
    reps = noy.get(f"/api/v1/organizations/{org['id']}/representatives")
    assert reps.status_code == 200 and reps.json()[0]["is_me"] is True
    assert "5555" not in reps.text and "ID-SECRET" not in reps.text


# --- registered address --------------------------------------------------------

def test_registered_address_hierarchy_is_enforced_and_history_kept(noy, conn) -> None:
    noy.onboard()
    org = noy.create_org().json()
    vte = unit_ids(conn, "Vientiane Capital", "Chanthabuly")
    pakse = unit_ids(conn, "Champasak", "Pakse")
    url = f"/api/v1/organizations/{org['id']}/registered-address"
    ok = {"province_id": str(vte.p), "district_id": str(vte.d), "village_missing_reason": "NO_VILLAGE_DATA",
          "address_line": "ຖະໜົນ ລ້ານຊ້າງ", "point": {"lat": 17.9667, "lon": 102.6}, "point_source": "MAP"}
    assert noy.put(url, json=ok).status_code == 204
    # district from another province → rejected by the composite FK
    assert noy.put(url, json={**ok, "district_id": str(pakse.d)}).status_code == 422
    assert noy.put(url, json={**ok, "point": None}).status_code == 422               # source without point
    assert noy.put(url, json={**ok, "village_missing_reason": None}).status_code == 422  # neither village nor reason
    moved = {**ok, "province_id": str(pakse.p), "district_id": str(pakse.d), "point": None, "point_source": None}
    assert noy.put(url, json=moved).status_code == 204
    shown = noy.get(f"/api/v1/organizations/{org['id']}").json()["registered_address"]
    assert shown["district"]["name_en"] == "Pakse" and shown["location_source"] == "DROPDOWN"
    rows = conn.execute(text("""SELECT count(*) AS n, count(*) FILTER (WHERE valid_to IS NULL) AS cur
                                FROM customer.address WHERE party_id = :p"""), {"p": org["id"]}).one()
    assert (rows.n, rows.cur) == (2, 1)


def test_village_must_belong_to_the_district_and_be_used_when_data_exists(noy, conn) -> None:
    import_villages(conn, json.loads((FIXTURES / "villages-sample.geojson").read_text(encoding="utf-8")),
                    source_id="TEST", source_version="t1", valid_from=date(2019, 1, 1), id_property="vid",
                    name_lo_property="name_lo", name_en_property="name_en")
    noy.onboard()
    org = noy.create_org().json()
    xs = unit_ids(conn, "Vientiane Capital", "Xaysetha")
    pakse = unit_ids(conn, "Champasak", "Pakse")
    pakse_village = conn.execute(text("SELECT id FROM reference.admin_village WHERE district_id = :d"),
                                 {"d": pakse.d}).scalar()
    url = f"/api/v1/organizations/{org['id']}/registered-address"
    base = {"province_id": str(xs.p), "district_id": str(xs.d)}
    assert noy.put(url, json={**base, "village_id": str(pakse_village)}).status_code == 422
    assert noy.put(url, json={**base, "village_missing_reason": "NO_VILLAGE_DATA"}).status_code == 422


# --- admin decisions ---------------------------------------------------------------

def test_only_admins_decide_and_decisions_need_evidence(noy, admin, conn) -> None:
    noy.onboard()
    org = noy.create_org().json()
    mandate = org["my_mandate"]["id"]
    decide = {"decision": "VERIFY", "evidence_ref": "ERC scan DOC-77", "reason": "ERC and ID match"}
    assert noy.post(f"/api/v1/admin/mandates/{mandate}/decision", json=decide).status_code == 403
    assert admin.post(f"/api/v1/admin/mandates/{mandate}/decision",
                      json={**decide, "evidence_ref": ""}).status_code == 422
    r = admin.post(f"/api/v1/admin/mandates/{mandate}/decision", json=decide)
    assert r.status_code == 200 and r.json()["status"] == "VERIFIED"
    assert admin.post(f"/api/v1/admin/mandates/{mandate}/decision", json=decide).status_code == 409
    assert noy.get(f"/api/v1/organizations/{org['id']}").json()["my_mandate"]["status"] == "VERIFIED"
    assert audit(conn, "MANDATE_DECIDED") == 1
    with pytest.raises(DBAPIError, match="append-only"):
        with conn.begin_nested():
            conn.execute(text("UPDATE customer.verification_decision SET reason = 'rewritten'"))


def test_admin_cannot_decide_own_mandate_or_own_organization(admin) -> None:
    admin.onboard(name_lo="ຜູ້ບໍລິຫານ")
    org = admin.create_org(reg="ADMIN-ORG-1").json()
    r = admin.post(f"/api/v1/admin/mandates/{org['my_mandate']['id']}/decision",
                   json={"decision": "VERIFY", "evidence_ref": "self", "reason": "self approve"})
    assert r.status_code == 403
    r = admin.post(f"/api/v1/admin/parties/{org['id']}/verification-level",
                   json={"level": "OWNERSHIP_VERIFIED", "evidence_ref": "self", "reason": "self approve"})
    assert r.status_code == 403


def test_registration_fields_lock_after_verification(noy, admin, conn) -> None:
    noy.onboard()
    org = noy.create_org().json()
    r = admin.post(f"/api/v1/admin/parties/{org['id']}/verification-level",
                   json={"level": "IDENTITY_VERIFIED", "evidence_ref": "ERC DOC-9", "reason": "checked at MOIC"})
    assert r.status_code == 204
    url = f"/api/v1/organizations/{org['id']}"
    assert noy.patch(url, json={"registration_number": "9999"}).status_code == 409
    assert noy.patch(url, json={"enterprise_form": "PUBLIC_COMPANY"}).status_code == 409
    assert noy.patch(url, json={"legal_name_en": "Renamed Co."}).json()["legal_name_en"] == "Renamed Co."
    assert noy.get(url).json()["verification_level"] == "IDENTITY_VERIFIED"
    assert audit(conn, "PARTY_VERIFICATION_CHANGED") == 1


def test_concurrent_duplicate_registration_is_a_clean_409(noy, other, monkeypatch) -> None:
    """Two people register the same number at once: both pass the pre-check, the DB unique
    constraint decides, and the loser gets the normal 409 — not a 500."""
    from proptech_api.customer import router as profiles
    noy.onboard(); other.onboard(name_lo="ທ້າວ ສົມໃຈ")
    assert noy.create_org(reg="RACE-1").status_code == 201
    monkeypatch.setattr(profiles, "_duplicate", lambda *a, **k: False)  # simulate the lost race
    r = other.create_org(reg="race 1")
    assert r.status_code == 409 and r.json()["code"] == "DUPLICATE_REGISTRATION"
    org2 = other.create_org(reg="RACE-2").json()
    r = other.patch(f"/api/v1/organizations/{org2['id']}", json={"registration_number": "race-1"})
    assert r.status_code == 409
