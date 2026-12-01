"""Declare in the OpenAPI contract the statuses that shared dependencies can return (WP-0088).

A route that signs the caller in can answer 401; a route that takes a database connection, the
identity verifier or the document store can answer 503. Those raises live in the dependency, not
in the route, so FastAPI does not list them. This walks each route's dependency tree once at
start-up and adds the response, so a new route is covered without touching its decorator.
Statuses a route raises itself (its own 429 rate limit, for example) are declared on the route.
"""

from fastapi import FastAPI
from fastapi.dependencies.models import Dependant
from fastapi.routing import APIRoute, iter_route_contexts

from proptech_api.evidence.storage import get_store
from proptech_api.identity.router import get_verifier, require_principal
from proptech_api.reference.db import get_connection

UNAUTHORIZED = "Sign-in required: the bearer token is missing or invalid (WWW-Authenticate)"
UNAVAILABLE = {
    get_connection: "SERVICE_BUSY: no database connection was free in time (Retry-After)",
    get_verifier: "The identity provider is not configured",
    get_store: "Document storage is not configured",
}


def _calls(dependant: Dependant, out: set) -> set:
    if dependant.call is not None:
        out.add(dependant.call)
    for sub in dependant.dependencies:
        _calls(sub, out)
    return out


def declare_dependency_responses(app: FastAPI) -> None:
    # FastAPI >= 0.133 keeps included routers unflattened in app.routes and copies each route's
    # responses into a per-include context, which is what the OpenAPI document reads (WP-0109).
    for context in iter_route_contexts(app.routes):
        route = context.original_route
        if not isinstance(route, APIRoute):
            continue
        calls = _calls(route.dependant, set())
        reasons = [text for dep, text in UNAVAILABLE.items() if dep in calls]
        for responses in (route.responses, context.responses):
            if require_principal in calls:
                responses.setdefault(401, {"description": UNAUTHORIZED})
            if reasons and 503 not in responses:
                responses[503] = {"description": "; or ".join(reasons)}
