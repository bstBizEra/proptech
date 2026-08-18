"""Golden-vector conformance for the R1 valuation engine (TF-001 §7, §14, §19).

Comparisons are EXACT string equality on decimal results and digests — never
approximate float comparison (TF-001 §14). A failure here means the frozen
calculation contract changed; that requires a valuation-methodology change
decision (TF-001 §18), not a test update.
"""

import json
from decimal import Decimal
from pathlib import Path

import pytest

from proptech_api.valuation_engine.engine import (
    MODEL_VERSION,
    Adjustment,
    ValuationInput,
    evaluate,
)

VECTORS_PATH = (
    Path(__file__).resolve().parents[3] / "contracts" / "valuation" / "golden-vectors-v1.json"
)

VECTOR_SET = json.loads(VECTORS_PATH.read_text())


def _build_input(raw: dict) -> ValuationInput:
    return ValuationInput(
        eligible_area_sqm=Decimal(raw["eligible_area_sqm"]),
        reference_unit_price=Decimal(raw["reference_unit_price"]),
        currency=raw["currency"],
        adjustments=tuple(
            Adjustment(
                criterion_code=a["criterion_code"],
                criterion_version=a["criterion_version"],
                rate=Decimal(a["rate"]),
            )
            for a in raw["adjustments"]
        ),
        depreciated_building_value=Decimal(raw["depreciated_building_value"]),
        ruleset_version=raw["ruleset_version"],
        market_dataset_version=raw["market_dataset_version"],
    )


@pytest.mark.parametrize("vector", VECTOR_SET["vectors"], ids=lambda v: v["id"])
def test_golden_vector(vector: dict) -> None:
    result = evaluate(_build_input(vector["inputs"]), VECTOR_SET["calculation_timestamp"])
    expected = vector["expected"]

    assert result.model_version == expected["model_version"] == MODEL_VERSION
    assert str(result.land_baseline) == expected["land_baseline"]
    assert str(result.adjusted_land_value) == expected["adjusted_land_value"]
    assert str(result.indicative_asset_value) == expected["indicative_asset_value"]
    assert result.input_digest == expected["input_digest"]
    assert result.result_digest == expected["result_digest"]


def test_determinism_same_inputs_same_digests() -> None:
    vector = VECTOR_SET["vectors"][0]
    ts = VECTOR_SET["calculation_timestamp"]
    first = evaluate(_build_input(vector["inputs"]), ts)
    second = evaluate(_build_input(vector["inputs"]), ts)
    assert first == second


def test_timestamp_changes_result_digest_but_not_values_or_input_digest() -> None:
    vector = VECTOR_SET["vectors"][0]
    a = evaluate(_build_input(vector["inputs"]), "2026-08-19T00:00:00Z")
    b = evaluate(_build_input(vector["inputs"]), "2026-08-19T00:00:01Z")
    assert a.input_digest == b.input_digest
    assert a.indicative_asset_value == b.indicative_asset_value
    assert a.result_digest != b.result_digest


def test_float_inputs_rejected() -> None:
    with pytest.raises(TypeError):
        ValuationInput(
            eligible_area_sqm=400.0,  # type: ignore[arg-type]  — floats are prohibited (TF-001 §6.4)
            reference_unit_price=Decimal("1500000"),
            currency="LAK",
        )


def test_adjustment_rate_at_or_below_minus_one_rejected() -> None:
    with pytest.raises(ValueError):
        Adjustment(criterion_code="X", criterion_version="v1", rate=Decimal("-1"))


def test_unsupported_currency_rejected() -> None:
    with pytest.raises(ValueError):
        ValuationInput(
            eligible_area_sqm=Decimal("1"),
            reference_unit_price=Decimal("1"),
            currency="EUR",
        )


def test_zero_area_rejected() -> None:
    with pytest.raises(ValueError):
        ValuationInput(
            eligible_area_sqm=Decimal("0"),
            reference_unit_price=Decimal("1"),
            currency="LAK",
        )
