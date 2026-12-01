"""Representative invitations and the admin review queues (WP-0014; FR-PRO-02/03, S-E2-04/05).

Real PostgreSQL, rolled back per test. Run with TEST_DATABASE_URL set (CI db-tests job).
"""

import hashlib
import re

import pytest
from sqlalchemy import text

from proptech_api.company import invitations as inv
from tests.profiles_support import (  # noqa: F401  (pytest fixtures)
    User,
    admin,
    audit,
    client,
    conn,
    engine,
    idp,
    noy,
    other,
)

pytestmark = pytest.mark.skipif(not __import__("os").environ.get("TEST_DATABASE_URL"),
                                reason="needs TEST_DATABASE_URL (PostgreSQL + PostGIS)")

DECIDE = {"decision": "VERIFY", "evidence_ref": "ERC scan DOC-77", "reason": "ERC and ID match"}
CODE = re.compile(r"^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$")


def verified_org(noy, admin):
    """noy creates an organization and an admin verifies noy's mandate."""
    noy.onboard()
    org = noy.create_org().json()
    assert admin.post(f"/api/v1/admin/mandates/{org['my_mandate']['id']}/decision", json=DECIDE).status_code == 200
    return org


def invite(user, org_id, role="DELEGATE", **extra):
    return user.post(f"/api/v1/organizations/{org_id}/invitations", json={"role": role, **extra})


def accept(user, code):
    return user.post("/api/v1/invitations/accept", json={"code": code})


# --- code format -------------------------------------------------------------------

def test_codes_are_crockford_base32_and_input_is_forgiving() -> None:
    codes = {inv.new_code() for _ in range(200)}
    assert len(codes) == 200 and all(CODE.match(c) for c in codes)
    c = "AB01-CD23-EF45"
    assert inv.digest(c) == inv.digest("ab01cd23ef45") == inv.digest(" abO1 cd23-ef45 ")
    assert inv.normalize("IL0O") == "1100"
    assert inv.digest(c) == hashlib.sha256(b"AB01CD23EF45").hexdigest()


# --- creating ----------------------------------------------------------------------

def test_only_verified_representatives_can_invite(noy, admin, other) -> None:
    noy.onboard()
    org = noy.create_org().json()
    assert invite(noy, org["id"]).status_code == 403              # CLAIMED is not enough
    assert invite(other, org["id"]).status_code == 404            # non-member: no existence oracle
    admin.post(f"/api/v1/admin/mandates/{org['my_mandate']['id']}/decision", json=DECIDE)
    r = invite(noy, org["id"], role="DIRECTOR", expires_in_hours=24)
    assert r.status_code == 201 and CODE.match(r.json()["code"])


@pytest.mark.parametrize("body", [{"role": "OWNER"}, {"role": "DELEGATE", "expires_in_hours": 0},
                                  {"role": "DELEGATE", "expires_in_hours": 337},
                                  {"role": "DELEGATE", "status": "ACCEPTED"}])
def test_invitation_input_is_strict(noy, admin, body) -> None:
    org = verified_org(noy, admin)
    assert noy.post(f"/api/v1/organizations/{org['id']}/invitations", json=body).status_code == 422


def test_code_is_shown_once_and_only_its_hash_is_stored(noy, admin, conn) -> None:
    org = verified_org(noy, admin)
    created = invite(noy, org["id"]).json()
    code = created["code"]
    row = conn.execute(text("SELECT code_sha256, code_hint FROM customer.representative_invitation WHERE id = :i"),
                       {"i": created["id"]}).one()
    assert row.code_sha256 == inv.digest(code) and row.code_hint == code[-4:]
    listed = noy.get(f"/api/v1/organizations/{org['id']}/invitations").json()
    assert len(listed) == 1 and "code" not in listed[0] and listed[0]["code_hint"] == code[-4:]
    assert listed[0]["status"] == "PENDING" and listed[0]["expired"] is False
    stored = conn.execute(text("SELECT count(*) FROM audit.audit_event WHERE after::text LIKE :c"),
                          {"c": f"%{inv.normalize(code)}%"}).scalar()
    assert stored == 0                                              # never written to the audit log either
    assert audit(conn, "INVITATION_CREATED") == 1


def test_open_invitations_are_capped(noy, admin) -> None:
    org = verified_org(noy, admin)
    for _ in range(inv.MAX_PENDING):
        assert invite(noy, org["id"]).status_code == 201
    assert invite(noy, org["id"]).status_code == 429


# --- accepting ---------------------------------------------------------------------

def test_accept_creates_a_claimed_mandate_with_provenance(noy, admin, other, conn) -> None:
    org = verified_org(noy, admin)
    code = invite(noy, org["id"], role="AUTHORIZED_SIGNATORY").json()["code"]
    other.onboard("ທ້າວ ສົມໃຈ ທົດສອບ")
    r = accept(other, code.lower().replace("-", " "))
    assert r.status_code == 200, r.text
    assert r.json()["id"] == org["id"] and r.json()["my_mandate"]["status"] == "CLAIMED"
    assert r.json()["my_mandate"]["role"] == "AUTHORIZED_SIGNATORY"
    # The new representative still needs an admin decision, and the queue shows who invited them.
    queue = admin.get("/api/v1/admin/mandates").json()
    mine = [m for m in queue if m["id"] == r.json()["my_mandate"]["id"]]
    assert mine and mine[0]["invited_by_name_lo"] == "ນາງ ນ້ອຍ ທົດສອບ"
    assert noy.get(f"/api/v1/organizations/{org['id']}/invitations").json()[0]["status"] == "ACCEPTED"
    assert audit(conn, "INVITATION_ACCEPTED") == 1 and audit(conn, "MANDATE_CLAIMED") == 2


def test_codes_are_single_use(noy, admin, other, client, idp) -> None:
    org = verified_org(noy, admin)
    code = invite(noy, org["id"]).json()["code"]
    other.onboard()
    assert accept(other, code).status_code == 200
    third = User(client, idp, "third")
    third.onboard()
    r = accept(third, code)
    assert r.status_code == 404 and r.json()["code"] == "INVALID_INVITATION"


def test_expired_revoked_and_wrong_codes_get_the_same_answer(noy, admin, other, conn) -> None:
    org = verified_org(noy, admin)
    expired = invite(noy, org["id"]).json()
    conn.execute(text("""UPDATE customer.representative_invitation
                         SET created_at = now() - interval '2 days', expires_at = now() - interval '1 hour'
                         WHERE id = :i"""), {"i": expired["id"]})
    revoked = invite(noy, org["id"]).json()
    assert noy.post(f"/api/v1/organizations/{org['id']}/invitations/{revoked['id']}/revoke").status_code == 204
    other.onboard()
    answers = [accept(other, c) for c in (expired["code"], revoked["code"], "ZZZZ-ZZZZ-ZZZZ")]
    assert {(a.status_code, a.json()["code"]) for a in answers} == {(404, "INVALID_INVITATION")}
    assert len({a.text for a in answers}) == 1                    # byte-identical: no oracle
    assert audit(conn, "INVITATION_ACCEPT_FAILED") == 3           # committed despite the error answer
    listed = {i["id"]: i for i in noy.get(f"/api/v1/organizations/{org['id']}/invitations").json()}
    assert listed[expired["id"]]["expired"] is True and listed[revoked["id"]]["status"] == "REVOKED"


def test_code_dies_when_the_inviter_loses_verification(noy, admin, other) -> None:
    org = verified_org(noy, admin)
    code = invite(noy, org["id"]).json()["code"]
    revoke = {"decision": "REVOKE", "evidence_ref": "Board resolution 12", "reason": "resigned"}
    assert admin.post(f"/api/v1/admin/mandates/{org['my_mandate']['id']}/decision", json=revoke).status_code == 200
    other.onboard()
    assert accept(other, code).status_code == 404


def test_failed_attempts_are_throttled(noy, admin, other) -> None:
    org = verified_org(noy, admin)
    code = invite(noy, org["id"]).json()["code"]
    other.onboard()
    for i in range(inv.FAILED_ACCEPT_LIMIT):
        assert accept(other, f"ZZZZ-ZZZZ-ZZZ{i}").status_code == 404
    assert accept(other, code).status_code == 429                 # even a valid code is refused now


def test_accept_preconditions(noy, admin, other, client, idp) -> None:
    org = verified_org(noy, admin)
    code = invite(noy, org["id"]).json()["code"]
    assert accept(other, code).status_code == 428                 # no consents yet
    unverified = User(client, idp, "unverified", verified=False)
    unverified.onboard()
    assert accept(unverified, code).status_code == 403            # contact not verified
    assert accept(noy, code).status_code == 409                   # already a representative
    # None of the above consumed the code.
    other.onboard()
    assert accept(other, code).status_code == 200


def test_revoke_requires_a_verified_member_and_an_open_invitation(noy, admin, other) -> None:
    org = verified_org(noy, admin)
    created = invite(noy, org["id"]).json()
    url = f"/api/v1/organizations/{org['id']}/invitations/{created['id']}/revoke"
    assert other.post(url).status_code == 404
    assert noy.post(url).status_code == 204
    assert noy.post(url).status_code == 404                       # already closed


# --- admin queues ------------------------------------------------------------------

def test_admin_queues_and_decision_history(noy, admin, other) -> None:
    org = verified_org(noy, admin)
    for path in ("/api/v1/admin/organizations", "/api/v1/admin/mandates",
                 f"/api/v1/admin/decisions?subject_id={org['id']}"):
        assert noy.get(path).status_code == 403
    queue = admin.get("/api/v1/admin/organizations?level=BASIC").json()
    item = next(o for o in queue if o["id"] == org["id"])
    assert item["live_mandates"] == 1 and item["verified_mandates"] == 1
    assert admin.get("/api/v1/admin/mandates?status=BOGUS").status_code == 422
    assert any(m["id"] == org["my_mandate"]["id"] for m in admin.get("/api/v1/admin/mandates?status=VERIFIED").json())
    r = admin.post(f"/api/v1/admin/parties/{org['id']}/verification-level",
                   json={"level": "IDENTITY_VERIFIED", "expected_level": "BASIC", "evidence_ref": "ERC DOC-77", "reason": "registry check"})
    assert r.status_code == 204
    assert all(o["id"] != org["id"] for o in admin.get("/api/v1/admin/organizations?level=BASIC").json())
    history = admin.get(f"/api/v1/admin/decisions?subject_id={org['id']}").json()
    assert [(d["from_value"], d["to_value"]) for d in history] == [("BASIC", "IDENTITY_VERIFIED")]
    mandate_history = admin.get(f"/api/v1/admin/decisions?subject_id={org['my_mandate']['id']}").json()
    assert [(d["from_value"], d["to_value"], d["evidence_ref"]) for d in mandate_history] == \
        [("CLAIMED", "VERIFIED", "ERC scan DOC-77")]
