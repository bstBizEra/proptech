"""Permission matrix fitness function (WP-0080, NFR-SEC-02).

docs/security/permission-matrix.yaml has one row per API operation. These tests fail when a route is
missing from the matrix, when the matrix lists a route that no longer exists, and, for the cells that can
be exercised without a database, when a denied caller gets through:
- every `anonymous: deny` row answers 401 without a bearer token, and every `anonymous: allow` row has no
  dependency on the signed-in principal;
- every role-gated staff row (only platform_admin, or only valuation_officer, allowed) answers 403 to a
  signed-in caller holding no staff role and to the other staff role.
Owner, customer and scoped cells need rows in PostgreSQL; the *_db.py suites cover them (see the doc).
"""

from __future__ import annotations

import asyncio
import inspect
import json
import uuid
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
import yaml
from fastapi import HTTPException
from fastapi.routing import APIRoute, iter_route_contexts
from fastapi.testclient import TestClient

from proptech_api.identity.access import Caller
from proptech_api.identity.router import get_verifier, require_principal
from proptech_api.identity.tokens import Principal
from proptech_api.main import app
from proptech_api.reference.db import get_connection

ROOT = Path(__file__).resolve().parents[3]
MATRIX = yaml.safe_load((ROOT / "docs" / "security" / "permission-matrix.yaml").read_text(encoding="utf-8"))
ROWS = {(r["method"], r["path"]): r for r in MATRIX["routes"]}
COLUMNS = ("anonymous", "customer", "owner", "valuation_officer", "platform_admin")
VALUES = {"allow", "deny", "scoped"}
# Action names of the SDD seed-role table (docs/spec/BPP-SDD-001/docs/PERMISSION_MATRIX.md), plus `none`.
SDD_ACTIONS = {
    "none", "membership.manage", "roles.manage", "property.read", "property.create", "property.edit",
    "property.archive", "geometry.edit", "poi.edit", "document.upload", "document.original.read",
    "document.review", "tax.read", "tax.entry.record", "tax.entry.approve", "price.observe", "share.draft",
    "share.publish", "share.revoke", "export.pdf", "policy.draft", "policy.approve", "contribution.request",
    "contribution.withdraw", "audit.read",
}
# FastAPI >= 0.133 keeps included routers unflattened in app.routes; walk their contexts (WP-0109).
ROUTES = {(m, c.path): c.original_route for c in iter_route_contexts(app.routes)
          if isinstance(c.original_route, APIRoute) for m in c.methods}


def _needs_principal(dependant) -> bool:
    return any(d.call is require_principal or _needs_principal(d) for d in dependant.dependencies)


def test_every_app_route_has_a_matrix_row() -> None:
    missing = sorted(set(ROUTES) - set(ROWS))
    assert not missing, f"routes without a permission-matrix row (add them to permission-matrix.yaml): {missing}"


def test_every_matrix_row_is_a_live_route() -> None:
    stale = sorted(set(ROWS) - set(ROUTES))
    assert not stale, f"permission-matrix rows for routes that no longer exist: {stale}"


def test_matrix_covers_the_committed_openapi_contract() -> None:
    spec = json.loads((ROOT / "contracts" / "openapi" / "openapi.json").read_text(encoding="utf-8"))
    ops = {(m.upper(), p) for p, item in spec["paths"].items() for m in item
           if m in {"get", "post", "put", "patch", "delete"}}
    assert ops == set(ROWS)


def test_rows_are_well_formed() -> None:
    assert MATRIX["columns"] == list(COLUMNS)
    assert len(ROWS) == len(MATRIX["routes"]), "duplicate (method, path) rows"
    for key, row in ROWS.items():
        assert {row[c] for c in COLUMNS} <= VALUES, key
        assert row["sdd_action"] in SDD_ACTIONS, key
        assert row["gate"].strip(), key


ANONYMOUS_DENIED = sorted(k for k, r in ROWS.items() if r["anonymous"] == "deny")


def test_anonymous_allow_rows_do_not_depend_on_a_principal() -> None:
    wrong = sorted(k for k, r in ROWS.items() if r["anonymous"] == "allow" and _needs_principal(ROUTES[k].dependant))
    assert not wrong, f"marked anonymous: allow but the route requires a bearer token: {wrong}"


@pytest.fixture()
def client():
    def no_db():
        yield MagicMock()   # a gate that touches the database before rejecting would show here

    app.dependency_overrides[get_verifier] = lambda: MagicMock()
    app.dependency_overrides[get_connection] = no_db
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def _concrete(path: str) -> str:
    return path.replace("{level}", "province").format_map(_Ids())


class _Ids(dict):
    def __missing__(self, key: str) -> str:
        return str(uuid.uuid4())


@pytest.mark.parametrize("key", ANONYMOUS_DENIED, ids=lambda k: f"{k[0]} {k[1]}")
def test_anonymous_is_rejected(client: TestClient, key: tuple[str, str]) -> None:
    method, path = key
    assert _needs_principal(ROUTES[key].dependant), f"{key} is anonymous: deny but has no principal dependency"
    assert client.request(method, _concrete(path)).status_code == 401


def _caller(*roles: str) -> Caller:
    principal = Principal(issuer="test", subject=str(uuid.uuid4()), roles=frozenset(roles),
                          contact_verified=True, preferred_language=None)
    return Caller(principal, SimpleNamespace(id=uuid.uuid4(), status="ACTIVE"), None)


def _staff_cases():
    for key, row in sorted(ROWS.items()):
        staff = (row["platform_admin"], row["valuation_officer"])
        if staff == ("allow", "deny"):
            denied = [("customer", ()), ("valuation_officer", ("valuation_officer",))]
        elif staff == ("deny", "allow"):
            denied = [("customer", ()), ("platform_admin", ("platform_admin",))]
        else:
            continue
        for who, roles in denied:
            yield pytest.param(key, roles, id=f"{who} {key[0]} {key[1]}")


@pytest.mark.parametrize(("key", "roles"), list(_staff_cases()))
def test_role_gate_rejects_other_roles(key: tuple[str, str], roles: tuple[str, ...]) -> None:
    # Called directly: request validation would otherwise answer 422 before the endpoint's own gate runs.
    endpoint = ROUTES[key].endpoint
    kwargs = {name: MagicMock() for name in inspect.signature(endpoint).parameters}
    kwargs["c"] = _caller(*roles)
    with pytest.raises(HTTPException) as denied:
        result = endpoint(**kwargs)
        if inspect.iscoroutine(result):
            asyncio.run(result)
    assert denied.value.status_code == 403, f"{key} let {roles or 'a customer'} through to {denied.value.status_code}"
