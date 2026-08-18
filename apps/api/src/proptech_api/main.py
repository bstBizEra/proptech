"""PropTech API entrypoint (TF-001 §2: Python + FastAPI).

Release-1 slice 1 exposes only a health probe. Domain routes arrive with their
modules under /api/v1/ (TF-001 §8).
"""

from fastapi import FastAPI

from proptech_api.valuation_engine.engine import MODEL_VERSION

app = FastAPI(title="PropTech Asset Evaluation API", version="0.1.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "valuation_model_version": MODEL_VERSION}
