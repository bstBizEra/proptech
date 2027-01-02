"""PropTech API entrypoint (TF-001 §2: Python + FastAPI).

Domain routes are mounted per module under /api/v1/ (TF-001 §8).
"""

import os

from fastapi import Depends, FastAPI
from sqlalchemy import Connection, text

from proptech_api.asset.admin import router as asset_admin_router
from proptech_api.asset.register import router as asset_register_router
from proptech_api.asset.buildings import router as asset_buildings_router
from proptech_api.asset.pledges import router as asset_pledges_router
from proptech_api.asset.requests import router as asset_requests_router
from proptech_api.asset.router import router as asset_router
from proptech_api.company.invitations import router as invitations_router
from proptech_api.company.router import router as company_router
from proptech_api.profile.router import router as profile_router
from proptech_api.evidence.router import router as evidence_router
from proptech_api.identity.router import router as identity_router
from proptech_api.reference.db import get_connection
from proptech_api.reference.router import router as reference_router
from proptech_api.subscriptions.router import router as subscriptions_router
from proptech_api.valuation_engine.engine import MODEL_VERSION
from proptech_api.valuation.market import router as market_admin_router
from proptech_api.valuation.price_map import router as price_map_router
from proptech_api.valuation.review import router as review_admin_router
from proptech_api.valuation.router import admin_router as valuation_admin_router, router as valuation_router
from proptech_api.valuation.share import router as valuation_share_router
from proptech_api.analytics.router import router as analytics_router
from proptech_api.contact.router import router as contact_router
from proptech_api.notifications.router import router as notifications_router
from proptech_api.ocr.router import router as ocr_router
from proptech_api.posts.plots import router as plots_router
from proptech_api.posts.router import router as posts_router
from proptech_api.staff.router import router as staff_router
from proptech_api.staff.inbox import router as staff_inbox_router
from proptech_api.reference.admin import router as reference_admin_router
from proptech_api.observability.request_log import RequestLog
from proptech_api.openapi_responses import declare_dependency_responses

app = FastAPI(title="PropTech Asset Evaluation API", version="0.11.0")
if os.environ.get("PROPTECH_REQUEST_LOG") == "1":       # CI evidence: which requests arrived and which never ended
    app.add_middleware(RequestLog)
app.include_router(reference_router)
app.include_router(identity_router)
app.include_router(profile_router)
app.include_router(company_router)
app.include_router(invitations_router)
app.include_router(evidence_router)
app.include_router(asset_router)
app.include_router(asset_buildings_router)
app.include_router(asset_pledges_router)
app.include_router(asset_requests_router)
app.include_router(asset_admin_router)
app.include_router(asset_register_router)
app.include_router(valuation_router)
app.include_router(valuation_admin_router)
app.include_router(valuation_share_router)
app.include_router(analytics_router)
app.include_router(market_admin_router)
app.include_router(review_admin_router)
app.include_router(notifications_router)
app.include_router(staff_router)
app.include_router(staff_inbox_router)
app.include_router(reference_admin_router)
app.include_router(ocr_router)
app.include_router(contact_router)
app.include_router(posts_router)
app.include_router(plots_router)
app.include_router(price_map_router)
app.include_router(subscriptions_router)
declare_dependency_responses(app)    # WP-0088: 401/503 raised by shared dependencies appear in the contract


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "valuation_model_version": MODEL_VERSION}


@app.get("/ready", responses={503: {"description": "The database is busy; try again"}})
def ready(conn: Connection = Depends(get_connection)) -> dict[str, str]:
    """WP-0158: can this API serve a request right now? Fails (5xx) while the database does not answer."""
    conn.execute(text("SELECT 1"))
    return {"status": "ok"}
