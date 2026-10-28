"""Market-evidence aggregation + criteria catalog (PRD v1.1 FR-MKT-01..05, FR-VAL-07..09; WP-0008).

Exact string comparison on decimals, as in the engine golden vectors. The
hand-derived vector lives in contracts/valuation/market-evidence-vectors-v1.json.
"""

import json
import random
from decimal import Decimal
from pathlib import Path

import pytest

from proptech_api.valuation_engine.criteria import (
    CRITERIA_RULESET_VERSION,
    Building,
    BuildingType,
    ReviewRequired,
    depreciated_building_value,
    poi_proximity_level,
    resolve_adjustments,
)
from proptech_api.valuation_engine.engine import ValuationInput, evaluate
from proptech_api.valuation_engine.market_evidence import (
    MARKET_RULESET_VERSION,
    Confidence,
    PriceBasis,
    PriceObservation,
    SourceClass,
    Verification,
    aggregate,
)

VECTORS = json.loads(
    (
        Path(__file__).resolve().parents[3]
        / "contracts" / "valuation" / "market-evidence-vectors-v1.json"
    ).read_text()
)
TS = "2026-10-28T00:00:00Z"


def _obs(raw: dict) -> PriceObservation:
    return PriceObservation(
        observation_id=raw["observation_id"],
        zone_code=raw["zone_code"],
        source_class=SourceClass(raw["source_class"]),
        price_basis=PriceBasis(raw["price_basis"]),
        unit_price=Decimal(raw["unit_price"]),
        currency=raw["currency"],
        observed_on=raw["observed_on"],
        verification=Verification(raw["verification"]),
        contributor_id=raw["contributor_id"],
    )


def _vector_observations() -> tuple[PriceObservation, ...]:
    return tuple(_obs(o) for o in VECTORS["observations"])


def _aggregate(observations=None):
    return aggregate(
        observations if observations is not None else _vector_observations(),
        VECTORS["zone_code"], VECTORS["currency"], VECTORS["as_of"],
    )


def _simple(oid, price, source=SourceClass.APPRAISER_FIRM, basis=PriceBasis.APPRAISED,
            verification=Verification.VERIFIED, contributor=None, day="2026-09-01"):
    return PriceObservation(oid, "Z", source, basis, Decimal(price), "LAK", day,
                            verification, contributor or oid)


# --- market evidence -------------------------------------------------------

def test_hand_derived_vector() -> None:
    result = _aggregate()
    expected = VECTORS["expected"]
    assert result.ruleset_version == MARKET_RULESET_VERSION == VECTORS["ruleset_version"]
    assert result.confidence.value == expected["confidence"]
    assert str(result.reference_unit_price) == expected["reference_unit_price"]
    assert str(result.range_low) == expected["range_low"]
    assert str(result.range_high) == expected["range_high"]
    assert result.eligible_count == expected["eligible_count"]
    assert str(result.effective_n) == expected["effective_n"]
    assert str(result.dispersion) == expected["dispersion"]
    assert {e.observation_id: e.reason for e in result.excluded} == expected["excluded"]
    assert result.dataset_digest == expected["dataset_digest"]


def test_input_order_does_not_change_result() -> None:
    baseline = _aggregate()
    shuffled = list(_vector_observations())
    random.Random(7).shuffle(shuffled)
    assert _aggregate(tuple(shuffled)) == baseline


def test_insufficient_evidence_fails_closed() -> None:
    result = aggregate((_simple("a", "1000"), _simple("b", "1100")), "Z", "LAK", "2026-10-28")
    assert result.confidence is Confidence.INSUFFICIENT
    assert result.reference_unit_price is None and result.range_low is None


def test_single_contributor_cannot_flood_the_zone() -> None:
    honest = (_simple("a", "1000"), _simple("b", "1050"), _simple("c", "1100"))
    flood = tuple(
        _simple(f"spam-{i:02d}", "5000", source=SourceClass.USER_REPORTED,
                basis=PriceBasis.ASKING, verification=Verification.UNVERIFIED,
                contributor="attacker", day=f"2026-10-{(i % 27) + 1:02d}")
        for i in range(50)
    )
    result = aggregate(honest + flood, "Z", "LAK", "2026-10-28")
    assert result.eligible_count == 4
    assert str(result.reference_unit_price) == "1050.0000"


def test_social_only_evidence_is_never_high_confidence() -> None:
    social = tuple(
        _simple(f"s{i}", str(1000 + i), source=SourceClass.SOCIAL_LISTING,
                basis=PriceBasis.ASKING, verification=Verification.VERIFIED)
        for i in range(30)
    )
    result = aggregate(social, "Z", "LAK", "2026-10-28")
    assert result.confidence is not Confidence.HIGH
    # asking prices are discounted to transaction basis (0.90)
    assert result.reference_unit_price < Decimal("1000")


def test_anchored_tight_evidence_is_high_confidence() -> None:
    evidence = tuple(_simple(f"a{i}", str(1000 + 10 * i)) for i in range(8))
    assert aggregate(evidence, "Z", "LAK", "2026-10-28").confidence is Confidence.HIGH


def test_dispersed_evidence_is_low_confidence() -> None:
    evidence = (_simple("a", "500"), _simple("b", "1000"), _simple("c", "3000"))
    assert aggregate(evidence, "Z", "LAK", "2026-10-28").confidence is Confidence.LOW


def test_future_dated_and_wrong_currency_are_excluded() -> None:
    future = _simple("f", "1000", day="2026-12-01")
    usd = PriceObservation("u", "Z", SourceClass.APPRAISER_FIRM, PriceBasis.APPRAISED,
                           Decimal("50"), "USD", "2026-09-01", Verification.VERIFIED, "u")
    result = aggregate((future, usd), "Z", "LAK", "2026-10-28")
    assert {e.observation_id: e.reason for e in result.excluded} == {
        "f": "FUTURE_DATED", "u": "CURRENCY_MISMATCH"}


@pytest.mark.parametrize("price", ["0", "-5"])
def test_non_positive_price_rejected(price: str) -> None:
    with pytest.raises(ValueError):
        _simple("x", price)


def test_float_price_rejected() -> None:
    with pytest.raises(TypeError):
        PriceObservation("x", "Z", SourceClass.APPRAISER_FIRM, PriceBasis.APPRAISED, 1000.0,
                         "LAK", "2026-09-01", Verification.VERIFIED, "x")


# --- criteria and buildings ------------------------------------------------

def test_criteria_resolve_in_canonical_order() -> None:
    adjustments = resolve_adjustments({"FLOOD_EXPOSURE": "OCCASIONAL", "ROAD_ACCESS": "PAVED_MAIN_ROAD"})
    assert [a.criterion_code for a in adjustments] == [
        "ROAD_ACCESS:PAVED_MAIN_ROAD", "FLOOD_EXPOSURE:OCCASIONAL"]
    assert CRITERIA_RULESET_VERSION == VECTORS["criteria_ruleset_version"]


@pytest.mark.parametrize("selection", [{"VIEW": "RIVER"}, {"ROAD_ACCESS": "HELIPAD"}])
def test_unknown_criterion_or_level_fails_closed(selection: dict) -> None:
    with pytest.raises(ValueError):
        resolve_adjustments(selection)


def test_extreme_stacked_discount_routes_to_review() -> None:
    with pytest.raises(ReviewRequired):
        resolve_adjustments({
            "ROAD_ACCESS": "NO_LEGAL_ACCESS", "FLOOD_EXPOSURE": "FREQUENT",
            "LAND_LEVEL": "BELOW_ROAD_OVER_1M", "UTILITIES": "NONE",
        })


@pytest.mark.parametrize("distances,level", [
    ({"MARKET": 800, "SCHOOL": 1500, "HOSPITAL_OR_CLINIC": 2500, "MAIN_ROAD": 100}, "HIGH"),
    ({"MARKET": 800, "SCHOOL": 1500, "HOSPITAL_OR_CLINIC": 9000}, "MEDIUM"),
    ({"MARKET": 5000}, "LOW"),
    ({}, "LOW"),
])
def test_poi_proximity_levels(distances: dict, level: str) -> None:
    assert poi_proximity_level(distances) == level


def test_poi_unknown_category_fails_closed() -> None:
    with pytest.raises(ValueError):
        poi_proximity_level({"CASINO": 10})


def test_building_depreciation_with_residual_floor() -> None:
    value = depreciated_building_value((
        Building(BuildingType.REINFORCED_CONCRETE, Decimal("100"), 10, Decimal("3000000")),
        Building(BuildingType.WOOD, Decimal("50"), 40, Decimal("2000000")),
    ))
    assert str(value) == "260000000.0000"  # 240M (80% left) + 20M (20% floor)


# --- end to end: evidence -> criteria -> engine ----------------------------

def test_end_to_end_indicative_value_and_range() -> None:
    e2e = VECTORS["end_to_end"]
    market = _aggregate()
    adjustments = resolve_adjustments(e2e["criteria"])
    building = depreciated_building_value(tuple(
        Building(BuildingType(b["building_type"]), Decimal(b["floor_area_sqm"]),
                 b["age_years"], Decimal(b["replacement_cost_per_sqm"]))
        for b in e2e["buildings"]
    ))

    def run(unit_price: Decimal):
        return evaluate(ValuationInput(
            eligible_area_sqm=Decimal(e2e["eligible_area_sqm"]),
            reference_unit_price=unit_price, currency="LAK", adjustments=adjustments,
            depreciated_building_value=building, ruleset_version=CRITERIA_RULESET_VERSION,
            market_dataset_version=market.dataset_digest,
        ), TS)

    point = run(market.reference_unit_price)
    assert str(point.land_baseline) == e2e["expected_land_baseline"]
    assert str(point.adjusted_land_value) == e2e["expected_adjusted_land_value"]
    assert str(building) == e2e["expected_building_value"]
    assert str(point.indicative_asset_value) == e2e["expected_indicative_value"]
    assert str(run(market.range_low).indicative_asset_value) == e2e["expected_value_range_low"]
    assert str(run(market.range_high).indicative_asset_value) == e2e["expected_value_range_high"]
