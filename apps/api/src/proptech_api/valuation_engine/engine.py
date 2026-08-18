"""Release-1 deterministic valuation engine (TF-001 §7).

    Land Baseline          = Eligible Area × Reference Unit Price
    Adjusted Land Value    = Land Baseline × ∏(1 + rᵢ)
    Indicative Asset Value = Adjusted Land Value + Depreciated Building Value

Design constraints frozen by TF-001:
- Pure and deterministic: no clock, no I/O, no randomness. The calculation
  timestamp is injected by the caller and excluded from the input digest.
- Exact decimal arithmetic; quantization to 4 dp HALF_UP once per published
  figure (see shared_kernel.money).
- Every result binds the §7.2 artifact set, including canonical input and
  result digests, so a historical result can be re-verified but never
  recalculated in place.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from decimal import Decimal

from proptech_api.shared_kernel.money import (
    quantize_money,
    require_currency,
    require_non_negative,
    require_positive,
)

MODEL_VERSION = "R1-DETERMINISTIC-1.0"

# An adjustment rate of -1 (or below) would zero or invert a value; the R1
# ruleset treats that as a data error, not a valuation.
_MIN_RATE_EXCLUSIVE = Decimal("-1")


@dataclass(frozen=True)
class Adjustment:
    """One applied criterion (TF-001 §7.3): rate is fractional, e.g. +10% = 0.10."""

    criterion_code: str
    criterion_version: str
    rate: Decimal

    def __post_init__(self) -> None:
        if not isinstance(self.rate, Decimal):
            raise TypeError("Adjustment.rate must be Decimal")
        if self.rate <= _MIN_RATE_EXCLUSIVE:
            raise ValueError(f"adjustment rate must be > -1, got {self.rate}")


@dataclass(frozen=True)
class ValuationInput:
    eligible_area_sqm: Decimal
    reference_unit_price: Decimal
    currency: str
    adjustments: tuple[Adjustment, ...] = ()
    depreciated_building_value: Decimal = Decimal("0")
    ruleset_version: str = "unversioned"
    market_dataset_version: str = "unversioned"

    def __post_init__(self) -> None:
        require_positive("eligible_area_sqm", self.eligible_area_sqm)
        require_positive("reference_unit_price", self.reference_unit_price)
        require_currency(self.currency)
        require_non_negative(
            "depreciated_building_value", self.depreciated_building_value
        )


@dataclass(frozen=True)
class ValuationResult:
    model_version: str
    ruleset_version: str
    market_dataset_version: str
    currency: str
    land_baseline: Decimal
    adjusted_land_value: Decimal
    indicative_asset_value: Decimal
    adjustments: tuple[Adjustment, ...]
    calculation_timestamp: str
    input_digest: str
    result_digest: str = field(default="")


def land_baseline(inputs: ValuationInput) -> Decimal:
    return quantize_money(inputs.eligible_area_sqm * inputs.reference_unit_price)


def adjusted_land_value(baseline: Decimal, adjustments: tuple[Adjustment, ...]) -> Decimal:
    factor = Decimal("1")
    for adjustment in adjustments:
        factor *= Decimal("1") + adjustment.rate
    return quantize_money(baseline * factor)


def indicative_asset_value(adjusted_land: Decimal, building_value: Decimal) -> Decimal:
    return quantize_money(adjusted_land + building_value)


def _canonical_json(payload: object) -> bytes:
    return json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")


def input_digest(inputs: ValuationInput) -> str:
    payload = {
        "model_version": MODEL_VERSION,
        "ruleset_version": inputs.ruleset_version,
        "market_dataset_version": inputs.market_dataset_version,
        "currency": inputs.currency,
        "eligible_area_sqm": str(inputs.eligible_area_sqm),
        "reference_unit_price": str(inputs.reference_unit_price),
        "depreciated_building_value": str(inputs.depreciated_building_value),
        "adjustments": [
            {
                "criterion_code": a.criterion_code,
                "criterion_version": a.criterion_version,
                "rate": str(a.rate),
            }
            for a in inputs.adjustments
        ],
    }
    return hashlib.sha256(_canonical_json(payload)).hexdigest()


def result_digest(in_digest: str, result: ValuationResult) -> str:
    payload = {
        "input_digest": in_digest,
        "land_baseline": str(result.land_baseline),
        "adjusted_land_value": str(result.adjusted_land_value),
        "indicative_asset_value": str(result.indicative_asset_value),
        "calculation_timestamp": result.calculation_timestamp,
    }
    return hashlib.sha256(_canonical_json(payload)).hexdigest()


def evaluate(inputs: ValuationInput, calculation_timestamp: str) -> ValuationResult:
    baseline = land_baseline(inputs)
    adjusted = adjusted_land_value(baseline, inputs.adjustments)
    indicative = indicative_asset_value(adjusted, inputs.depreciated_building_value)
    in_digest = input_digest(inputs)
    result = ValuationResult(
        model_version=MODEL_VERSION,
        ruleset_version=inputs.ruleset_version,
        market_dataset_version=inputs.market_dataset_version,
        currency=inputs.currency,
        land_baseline=baseline,
        adjusted_land_value=adjusted,
        indicative_asset_value=indicative,
        adjustments=inputs.adjustments,
        calculation_timestamp=calculation_timestamp,
        input_digest=in_digest,
    )
    return ValuationResult(
        **{**result.__dict__, "result_digest": result_digest(in_digest, result)}
    )
