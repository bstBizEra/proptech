"""PropTech API entrypoint (TF-001 §2: Python + FastAPI).

Domain routes are mounted per module under /api/v1/ (TF-001 §8).
"""

from fastapi import FastAPI

from proptech_api.asset.admin import router as asset_admin_router
from proptech_api.asset.requests import router as asset_requests_router
from proptech_api.asset.router import router as asset_router
from proptech_api.customer.invitations import router as invitations_router
from proptech_api.customer.router import router as customer_router
from proptech_api.evidence.router import router as evidence_router
from proptech_api.identity.router import router as identity_router
from proptech_api.reference.router import router as reference_router
from proptech_api.valuation_engine.engine import MODEL_VERSION

app = FastAPI(title="PropTech Asset Evaluation API", version="0.8.0")
app.include_router(reference_router)
app.include_router(identity_router)
app.include_router(customer_router)
app.include_router(invitations_router)
app.include_router(evidence_router)
app.include_router(asset_router)
app.include_router(asset_requests_router)
app.include_router(asset_admin_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "valuation_model_version": MODEL_VERSION}
