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

from fastapi.routing import APIRoute

from proptech_api.main import app

DECLARED_STATUSES = ("401", "429", "503")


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
    for route in app.routes:
        if not isinstance(route, APIRoute):
            continue
        fns: set = set()
        _callables(route.dependant, fns)
        raised = {code for fn in fns for code in re.findall(r"status_code=(\d{3})", inspect.getsource(fn))}
        for method in route.methods:
            declared = set(spec[route.path_format][method.lower()]["responses"])
            missing += [f"{method} {route.path_format}: {code}" for code in DECLARED_STATUSES
                        if code in raised and code not in declared]
    assert not missing, "undeclared statuses:\n" + "\n".join(sorted(missing))
