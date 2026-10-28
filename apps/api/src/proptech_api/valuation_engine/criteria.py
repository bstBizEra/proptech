"""R1 adjustment-criteria catalog and building depreciation (PRD v1.1 FR-VAL-07..09, WP-0008).

Converts structured asset facts (road access, land level against the road,
flood exposure, plot shape, utilities, proximity to points of interest, and
buildings) into the engine's inputs: a tuple of versioned `Adjustment`s and a
depreciated building value. Unknown criteria or levels fail closed; a stacked
adjustment factor outside the guard band fails closed and routes the request to
professional review rather than issuing an extreme indicative value.

Ruleset RS-MVP-1.0 — every rate, life and band below is PROPOSED pending
operator ratification (PRD v1.1 §4). Changing one is a methodology change
(TF-001 §18) under a new ruleset version; golden vectors pin the current one.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import Enum

from proptech_api.shared_kernel.money import (
    quantize_money,
    require_non_negative,
    require_positive,
)
from proptech_api.valuation_engine.engine import Adjustment

CRITERIA_RULESET_VERSION = "RS-MVP-1.0"
CRITERION_VERSION = "v1"

# criterion_code -> level -> fractional rate. Order of this mapping is the
# canonical order adjustments are emitted in (determinism of input digests).
CRITERIA: dict[str, dict[str, Decimal]] = {
    "ROAD_ACCESS": {
        "PAVED_MAIN_ROAD": Decimal("0.10"),
        "PAVED_SECONDARY": Decimal("0.00"),
        "UNPAVED": Decimal("-0.05"),
        "FOOTPATH_ONLY": Decimal("-0.15"),
        "NO_LEGAL_ACCESS": Decimal("-0.25"),
    },
    "CORNER_PLOT": {
        "YES": Decimal("0.05"),
        "NO": Decimal("0.00"),
    },
    "LAND_LEVEL": {  # parcel surface relative to the adjoining road
        "ABOVE_ROAD": Decimal("0.00"),
        "LEVEL_WITH_ROAD": Decimal("0.00"),
        "BELOW_ROAD_UP_TO_1M": Decimal("-0.05"),
        "BELOW_ROAD_OVER_1M": Decimal("-0.10"),
    },
    "FLOOD_EXPOSURE": {
        "NONE_KNOWN": Decimal("0.00"),
        "OCCASIONAL": Decimal("-0.05"),
        "FREQUENT": Decimal("-0.12"),
    },
    "PLOT_SHAPE": {
        "REGULAR": Decimal("0.00"),
        "IRREGULAR": Decimal("-0.07"),
    },
    "UTILITIES": {  # grid electricity + piped water
        "FULL": Decimal("0.00"),
        "PARTIAL": Decimal("-0.03"),
        "NONE": Decimal("-0.08"),
    },
    "POI_PROXIMITY": {
        "HIGH": Decimal("0.05"),
        "MEDIUM": Decimal("0.02"),
        "LOW": Decimal("0.00"),
    },
}

# Stacked factor ∏(1+rᵢ) must stay inside this band (AB-03 gaming guard).
MIN_COMBINED_FACTOR = Decimal("0.60")
MAX_COMBINED_FACTOR = Decimal("1.30")

# POI categories that count toward proximity, and the radius each counts within.
POI_RADIUS_M: dict[str, int] = {
    "MARKET": 2000,
    "SCHOOL": 2000,
    "HOSPITAL_OR_CLINIC": 3000,
    "MAIN_ROAD": 500,
    "BANK": 3000,
    "GOVERNMENT_OFFICE": 3000,
}
POI_HIGH_MIN = 4
POI_MEDIUM_MIN = 2


class ReviewRequired(ValueError):
    """Inputs are valid but outside autonomous bounds: route to professional review."""


def resolve_adjustments(selections: dict[str, str]) -> tuple[Adjustment, ...]:
    """Map {criterion_code: level} to engine Adjustments; zero-rate levels are kept for transparency."""
    unknown = set(selections) - set(CRITERIA)
    if unknown:
        raise ValueError(f"unknown criteria: {sorted(unknown)}")
    adjustments: list[Adjustment] = []
    factor = Decimal("1")
    for code, levels in CRITERIA.items():
        if code not in selections:
            continue
        level = selections[code]
        if level not in levels:
            raise ValueError(f"unknown level {level!r} for {code}")
        rate = levels[level]
        factor *= Decimal("1") + rate
        adjustments.append(
            Adjustment(criterion_code=f"{code}:{level}", criterion_version=CRITERION_VERSION, rate=rate)
        )
    if not MIN_COMBINED_FACTOR <= factor <= MAX_COMBINED_FACTOR:
        raise ReviewRequired(f"combined adjustment factor {factor} outside guard band")
    return tuple(adjustments)


def poi_proximity_level(nearest_distance_m: dict[str, int]) -> str:
    """Classify POI proximity from nearest distances (metres) per category; unknown categories fail closed."""
    unknown = set(nearest_distance_m) - set(POI_RADIUS_M)
    if unknown:
        raise ValueError(f"unknown POI categories: {sorted(unknown)}")
    within = 0
    for category, distance in nearest_distance_m.items():
        if distance < 0:
            raise ValueError(f"negative distance for {category}")
        if distance <= POI_RADIUS_M[category]:
            within += 1
    if within >= POI_HIGH_MIN:
        return "HIGH"
    if within >= POI_MEDIUM_MIN:
        return "MEDIUM"
    return "LOW"


class BuildingType(str, Enum):
    REINFORCED_CONCRETE = "REINFORCED_CONCRETE"
    MIXED_CONCRETE_WOOD = "MIXED_CONCRETE_WOOD"
    WOOD = "WOOD"
    LIGHT_STRUCTURE = "LIGHT_STRUCTURE"


USEFUL_LIFE_YEARS: dict[BuildingType, int] = {
    BuildingType.REINFORCED_CONCRETE: 50,
    BuildingType.MIXED_CONCRETE_WOOD: 35,
    BuildingType.WOOD: 25,
    BuildingType.LIGHT_STRUCTURE: 15,
}
RESIDUAL_FLOOR = Decimal("0.20")  # a standing, used building keeps ≥ 20% of replacement cost


@dataclass(frozen=True)
class Building:
    building_type: BuildingType
    floor_area_sqm: Decimal
    age_years: int
    # Replacement cost per m² comes from a versioned, provenance-tagged cost table
    # (operator-supplied, FR-VAL-09) — never hardcoded here.
    replacement_cost_per_sqm: Decimal

    def __post_init__(self) -> None:
        require_positive("floor_area_sqm", self.floor_area_sqm)
        require_positive("replacement_cost_per_sqm", self.replacement_cost_per_sqm)
        if self.age_years < 0:
            raise ValueError("age_years must be >= 0")


def depreciated_building_value(buildings: tuple[Building, ...]) -> Decimal:
    """Straight-line depreciation with a residual floor, summed over buildings."""
    total = Decimal("0")
    for b in buildings:
        life = USEFUL_LIFE_YEARS[b.building_type]
        remaining = max(Decimal("1") - Decimal(b.age_years) / Decimal(life), RESIDUAL_FLOOR)
        total += b.floor_area_sqm * b.replacement_cost_per_sqm * remaining
    return require_non_negative("depreciated_building_value", quantize_money(total))
