"""Contract fitness function: committed OpenAPI == app's OpenAPI (TF-001 §8, §14)."""

from pathlib import Path

from proptech_api.export_openapi import render

CONTRACT = Path(__file__).resolve().parents[3] / "contracts" / "openapi" / "openapi.json"


def test_committed_openapi_matches_app() -> None:
    assert CONTRACT.read_text(encoding="utf-8") == render(), (
        "OpenAPI drift: run `uv run python -m proptech_api.export_openapi "
        "../../contracts/openapi/openapi.json` and regenerate packages/api-client"
    )


def test_contract_is_openapi_3_1() -> None:
    assert '"openapi": "3.1' in CONTRACT.read_text(encoding="utf-8")


# --- WP-0088: statuses the API can return are declared ------------------------------------

import ast
import inspect
import re
import sys

from fastapi.routing import APIRoute, iter_route_contexts

from proptech_api.main import app

DECLARED_STATUSES = ("401", "429", "503")


def _api_routes() -> list[tuple[str, set[str], APIRoute]]:
    """(path, methods, route) for every API route; FastAPI >= 0.133 no longer flattens app.routes (WP-0109)."""
    routes = [(c.path_format, c.methods, c.original_route) for c in iter_route_contexts(app.routes)
              if isinstance(c.original_route, APIRoute)]
    assert len(routes) > 50, "route walk found almost no API routes; the checks below would pass vacuously"
    return routes


def _reachable(fn, seen: set) -> None:
    """fn plus every same-module function it names, recursively (helpers like _store_document)."""
    fn = inspect.unwrap(fn)
    if fn in seen or not inspect.isfunction(fn):
        return
    seen.add(fn)
    module = sys.modules[fn.__module__]
    for node in ast.walk(ast.parse(inspect.cleandoc("\n" + inspect.getsource(fn)))):
        if isinstance(node, ast.Name):
            target = getattr(module, node.id, None)
            if inspect.isfunction(target) and target.__module__ == fn.__module__:
                _reachable(target, seen)


def _callables(dependant, seen: set) -> None:
    if dependant.call is not None:
        _reachable(dependant.call, seen)
    for sub in dependant.dependencies:
        _callables(sub, seen)


def test_every_401_429_503_a_route_can_raise_is_declared() -> None:
    spec = app.openapi()["paths"]
    missing = []
    for path, methods, route in _api_routes():
        fns: set = set()
        _callables(route.dependant, fns)
        raised = {code for fn in fns for code in re.findall(r"status_code=(\d{3})", inspect.getsource(fn))}
        for method in methods:
            declared = set(spec[path][method.lower()]["responses"])
            missing += [f"{method} {path}: {code}" for code in DECLARED_STATUSES
                        if code in raised and code not in declared]
    assert not missing, "undeclared statuses:\n" + "\n".join(sorted(missing))


# --- WP-0103: 404 is declared on new routes; the routes below predate the rule (shrink only) ----------

UNDECLARED_404_BACKLOG = frozenset({
    "GET /api/v1/admin/reference/districts/{district_id}/villages",
    "GET /api/v1/admin/reference/{level}/{unit_id}",
    "GET /api/v1/admin/reference/{level}/{unit_id}/revisions",
    "GET /api/v1/admin/titles/{title_id}",
    "GET /api/v1/assets/{asset_id}",
    "GET /api/v1/assets/{asset_id}/valuation-eligibility",
    "GET /api/v1/assets/{asset_id}/valuations",
    "GET /api/v1/documents",
    "GET /api/v1/organizations/{org_id}",
    "GET /api/v1/organizations/{org_id}/representatives",
    "GET /api/v1/profile",
    "GET /api/v1/profile/address",
    "GET /api/v1/reference/districts/{district_id}/subdistricts",
    "GET /api/v1/reference/districts/{district_id}/villages",
    "GET /api/v1/reference/locate",
    "GET /api/v1/reference/provinces/{province_id}/districts",
    "GET /api/v1/reference/{level}/{unit_id}/boundary",
    "PATCH /api/v1/admin/reference/{level}/{unit_id}",
    "PATCH /api/v1/assets/{asset_id}",
    "PATCH /api/v1/organizations/{org_id}",
    "POST /api/v1/admin/asset-claims/{claim_id}/decision",
    "POST /api/v1/admin/contact/{enquiry_id}/handled",
    "POST /api/v1/admin/mandates/{mandate_id}/decision",
    "POST /api/v1/admin/parties/{party_id}/verification-level",
    "POST /api/v1/admin/price-observations/{observation_id}/decision",
    "POST /api/v1/admin/reference/districts/{district_id}/villages",
    "POST /api/v1/admin/reference/villages/{village_id}/retire",
    "POST /api/v1/admin/reference/{level}/{unit_id}/verification",
    "POST /api/v1/admin/staff-roles",
    "POST /api/v1/admin/staff-roles/{grant_id}/decision",
    "POST /api/v1/admin/staff-roles/{grant_id}/revoke",
    "POST /api/v1/admin/titles/{title_id}/verification",
    "POST /api/v1/admin/valuation-proposals/{proposal_id}/decision",
    "POST /api/v1/admin/valuations/{evaluation_id}/proposals",
    "POST /api/v1/asset-claims/{request_id}/withdraw",
    "POST /api/v1/assets",
    "POST /api/v1/assets/{asset_id}/archive",
    "POST /api/v1/assets/{asset_id}/restore",
    "POST /api/v1/assets/{asset_id}/valuations",
    "POST /api/v1/documents",
    "POST /api/v1/documents/{document_id}/url",
    "POST /api/v1/notifications/{notification_id}/read",
    "POST /api/v1/organizations/{org_id}/invitations/{invitation_id}/revoke",
    "PUT /api/v1/assets/{asset_id}/site-facts",
    "PUT /api/v1/assets/{asset_id}/title",
    "PUT /api/v1/organizations/{org_id}/registered-address",
})


def test_404_a_route_can_raise_is_declared_or_in_the_shrinking_backlog() -> None:
    spec = app.openapi()["paths"]
    undeclared = set()
    for path, methods, route in _api_routes():
        fns: set = set()
        _callables(route.dependant, fns)
        raised = {code for fn in fns for code in re.findall(r"status_code=(\d{3})", inspect.getsource(fn))}
        for method in methods:
            if "404" in raised and "404" not in spec[path][method.lower()]["responses"]:
                undeclared.add(f"{method} {path}")
    assert not undeclared - UNDECLARED_404_BACKLOG, "declare 404 on: " + ", ".join(sorted(undeclared - UNDECLARED_404_BACKLOG))
    assert not UNDECLARED_404_BACKLOG - undeclared, (
        "now declared, remove from the backlog: " + ", ".join(sorted(UNDECLARED_404_BACKLOG - undeclared)))
