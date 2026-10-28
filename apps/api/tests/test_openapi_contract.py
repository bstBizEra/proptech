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
