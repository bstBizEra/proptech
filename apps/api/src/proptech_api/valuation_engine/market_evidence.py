"""Market-evidence aggregation (PRD v1.1 FR-MKT-01..05, WP-0008).

Turns heterogeneous price observations — appraisal-firm figures, recorded
transactions, portal / social-media listings, user-reported prices — into one
versioned reference unit price with a range and a confidence class:

    adjusted_unit_price = unit_price × basis_factor(price_basis)
    weight              = source_weight(source_class) × verification_factor
    reference           = weighted median of adjusted_unit_price
    range               = weighted P25 .. weighted P75
    confidence          = f(effective sample size, dispersion, anchor present)

Same discipline as engine.py: pure, deterministic, exact decimal, the as-of
date is injected, and every result binds a dataset digest over the eligible
evidence so it can be re-verified. Insufficient evidence fails closed: no
reference price is produced (INSUFFICIENT), never a guessed one.

All weights, factors and thresholds below are the ruleset MKT-R1-1.0 and are
PROPOSED (operator ratification pending, PRD v1.1 §4); changing any of them is
a valuation-methodology change (TF-001 §18) with a new ruleset version.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from enum import Enum

from proptech_api.shared_kernel.money import (
    quantize_money,
    require_currency,
    require_positive,
)

MARKET_RULESET_VERSION = "MKT-R1-1.0"


class SourceClass(str, Enum):
    APPRAISER_FIRM = "APPRAISER_FIRM"  # licensed/known valuation company report
    RECORDED_TRANSACTION = "RECORDED_TRANSACTION"  # sale with contract/receipt evidence
    PORTAL_LISTING = "PORTAL_LISTING"  # real-estate website listing
    SOCIAL_LISTING = "SOCIAL_LISTING"  # Facebook / TikTok / other social post
    USER_REPORTED = "USER_REPORTED"  # price a platform user reports without document


class PriceBasis(str, Enum):
    APPRAISED = "APPRAISED"
    TRANSACTION = "TRANSACTION"
    ASKING = "ASKING"


class Verification(str, Enum):
    VERIFIED = "VERIFIED"
    UNVERIFIED = "UNVERIFIED"
    REJECTED = "REJECTED"


class Confidence(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"
    INSUFFICIENT = "INSUFFICIENT"


SOURCE_WEIGHTS: dict[SourceClass, Decimal] = {
    SourceClass.APPRAISER_FIRM: Decimal("1.00"),
    SourceClass.RECORDED_TRANSACTION: Decimal("0.90"),
    SourceClass.PORTAL_LISTING: Decimal("0.50"),
    SourceClass.SOCIAL_LISTING: Decimal("0.30"),
    SourceClass.USER_REPORTED: Decimal("0.30"),
}
# Asking prices overstate realised prices; discount them to transaction basis.
BASIS_FACTORS: dict[PriceBasis, Decimal] = {
    PriceBasis.APPRAISED: Decimal("1.00"),
    PriceBasis.TRANSACTION: Decimal("1.00"),
    PriceBasis.ASKING: Decimal("0.90"),
}
VERIFICATION_FACTORS: dict[Verification, Decimal] = {
    Verification.VERIFIED: Decimal("1.00"),
    Verification.UNVERIFIED: Decimal("0.50"),
}
# Evidence anchors: the classes that are not self-declared asking prices.
ANCHOR_CLASSES = frozenset({SourceClass.APPRAISER_FIRM, SourceClass.RECORDED_TRANSACTION})

MAX_AGE_DAYS = 730
MIN_ELIGIBLE_OBSERVATIONS = 3
HIGH_MIN_EFFECTIVE_N = Decimal("6")
HIGH_MAX_DISPERSION = Decimal("0.25")
MEDIUM_MIN_EFFECTIVE_N = Decimal("3")
MEDIUM_MAX_DISPERSION = Decimal("0.50")

_RATIO_EXPONENT = Decimal("0.0001")


@dataclass(frozen=True)
class PriceObservation:
    observation_id: str
    zone_code: str  # e.g. village or price-zone code from reference data
    source_class: SourceClass
    price_basis: PriceBasis
    unit_price: Decimal  # per m², in `currency`
    currency: str
    observed_on: str  # ISO date
    verification: Verification
    contributor_id: str  # submitting user / analyst / firm; anti-poisoning key
    source_reference: str = ""  # URL, report no., or evidence object id

    def __post_init__(self) -> None:
        if not self.observation_id or not self.zone_code or not self.contributor_id:
            raise ValueError("observation_id, zone_code and contributor_id are required")
        require_positive("unit_price", self.unit_price)
        require_currency(self.currency)
        date.fromisoformat(self.observed_on)


@dataclass(frozen=True)
class Exclusion:
    observation_id: str
    reason: str


@dataclass(frozen=True)
class MarketReferencePrice:
    ruleset_version: str
    zone_code: str
    currency: str
    as_of: str
    confidence: Confidence
    reference_unit_price: Decimal | None
    range_low: Decimal | None
    range_high: Decimal | None
    eligible_count: int
    effective_n: Decimal
    dispersion: Decimal | None
    source_mix: tuple[tuple[str, int], ...]
    excluded: tuple[Exclusion, ...]
    dataset_digest: str = field(default="")


def _weight(obs: PriceObservation) -> Decimal:
    return SOURCE_WEIGHTS[obs.source_class] * VERIFICATION_FACTORS[obs.verification]


def _adjusted_price(obs: PriceObservation) -> Decimal:
    return obs.unit_price * BASIS_FACTORS[obs.price_basis]


def _weighted_quantile(points: list[tuple[Decimal, str, Decimal]], q: Decimal) -> Decimal:
    """Lower weighted quantile over (value, tiebreak_id, weight), sorted deterministically."""
    ordered = sorted(points, key=lambda p: (p[0], p[1]))
    total = sum(p[2] for p in ordered)
    threshold = total * q
    cumulative = Decimal("0")
    for value, _, weight in ordered:
        cumulative += weight
        if cumulative >= threshold:
            return value
    return ordered[-1][0]


def _select_eligible(
    observations: tuple[PriceObservation, ...], zone_code: str, currency: str, as_of: date
) -> tuple[list[PriceObservation], list[Exclusion]]:
    excluded: list[Exclusion] = []
    seen_ids: set[str] = set()
    candidates: list[PriceObservation] = []
    for obs in sorted(observations, key=lambda o: o.observation_id):
        if obs.observation_id in seen_ids:
            excluded.append(Exclusion(obs.observation_id, "DUPLICATE_ID"))
            continue
        seen_ids.add(obs.observation_id)
        observed = date.fromisoformat(obs.observed_on)
        if obs.zone_code != zone_code:
            excluded.append(Exclusion(obs.observation_id, "OTHER_ZONE"))
        elif obs.currency != currency:
            excluded.append(Exclusion(obs.observation_id, "CURRENCY_MISMATCH"))
        elif obs.verification is Verification.REJECTED:
            excluded.append(Exclusion(obs.observation_id, "REJECTED"))
        elif observed > as_of:
            excluded.append(Exclusion(obs.observation_id, "FUTURE_DATED"))
        elif (as_of - observed).days > MAX_AGE_DAYS:
            excluded.append(Exclusion(obs.observation_id, "STALE"))
        else:
            candidates.append(obs)

    # Anti-poisoning (AB-09): one contributor counts once per zone — their latest
    # observation; ties broken by observation_id so the choice is deterministic.
    latest: dict[str, PriceObservation] = {}
    for obs in candidates:
        current = latest.get(obs.contributor_id)
        if current is None or (obs.observed_on, obs.observation_id) > (
            current.observed_on,
            current.observation_id,
        ):
            latest[obs.contributor_id] = obs
    kept_ids = {o.observation_id for o in latest.values()}
    eligible = [o for o in candidates if o.observation_id in kept_ids]
    excluded.extend(
        Exclusion(o.observation_id, "SUPERSEDED_BY_SAME_CONTRIBUTOR")
        for o in candidates
        if o.observation_id not in kept_ids
    )
    excluded.sort(key=lambda e: e.observation_id)
    return eligible, excluded


def _confidence(
    eligible_count: int, effective_n: Decimal, dispersion: Decimal, has_anchor: bool
) -> Confidence:
    if eligible_count < MIN_ELIGIBLE_OBSERVATIONS:
        return Confidence.INSUFFICIENT
    if has_anchor and effective_n >= HIGH_MIN_EFFECTIVE_N and dispersion <= HIGH_MAX_DISPERSION:
        return Confidence.HIGH
    if effective_n >= MEDIUM_MIN_EFFECTIVE_N and dispersion <= MEDIUM_MAX_DISPERSION:
        return Confidence.MEDIUM
    return Confidence.LOW


def _dataset_digest(result: MarketReferencePrice, eligible: list[PriceObservation]) -> str:
    payload = {
        "ruleset_version": result.ruleset_version,
        "zone_code": result.zone_code,
        "currency": result.currency,
        "as_of": result.as_of,
        "observations": [
            {
                "observation_id": o.observation_id,
                "source_class": o.source_class.value,
                "price_basis": o.price_basis.value,
                "unit_price": str(o.unit_price),
                "observed_on": o.observed_on,
                "verification": o.verification.value,
                "contributor_id": o.contributor_id,
            }
            for o in sorted(eligible, key=lambda o: o.observation_id)
        ],
        "reference_unit_price": str(result.reference_unit_price),
        "range_low": str(result.range_low),
        "range_high": str(result.range_high),
        "confidence": result.confidence.value,
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()


def aggregate(
    observations: tuple[PriceObservation, ...], zone_code: str, currency: str, as_of: str
) -> MarketReferencePrice:
    require_currency(currency)
    as_of_date = date.fromisoformat(as_of)
    eligible, excluded = _select_eligible(observations, zone_code, currency, as_of_date)

    mix: dict[str, int] = {}
    for obs in eligible:
        mix[obs.source_class.value] = mix.get(obs.source_class.value, 0) + 1
    source_mix = tuple(sorted(mix.items()))

    weights = [_weight(o) for o in eligible]
    total = sum(weights, Decimal("0"))
    squares = sum((w * w for w in weights), Decimal("0"))
    effective_n = (total * total / squares).quantize(_RATIO_EXPONENT) if squares else Decimal("0")

    if len(eligible) < MIN_ELIGIBLE_OBSERVATIONS:
        result = MarketReferencePrice(
            ruleset_version=MARKET_RULESET_VERSION,
            zone_code=zone_code,
            currency=currency,
            as_of=as_of,
            confidence=Confidence.INSUFFICIENT,
            reference_unit_price=None,
            range_low=None,
            range_high=None,
            eligible_count=len(eligible),
            effective_n=effective_n,
            dispersion=None,
            source_mix=source_mix,
            excluded=tuple(excluded),
        )
    else:
        points = [(_adjusted_price(o), o.observation_id, w) for o, w in zip(eligible, weights)]
        median = quantize_money(_weighted_quantile(points, Decimal("0.5")))
        low = quantize_money(_weighted_quantile(points, Decimal("0.25")))
        high = quantize_money(_weighted_quantile(points, Decimal("0.75")))
        dispersion = ((high - low) / median).quantize(_RATIO_EXPONENT)
        has_anchor = any(o.source_class in ANCHOR_CLASSES for o in eligible)
        result = MarketReferencePrice(
            ruleset_version=MARKET_RULESET_VERSION,
            zone_code=zone_code,
            currency=currency,
            as_of=as_of,
            confidence=_confidence(len(eligible), effective_n, dispersion, has_anchor),
            reference_unit_price=median,
            range_low=low,
            range_high=high,
            eligible_count=len(eligible),
            effective_n=effective_n,
            dispersion=dispersion,
            source_mix=source_mix,
            excluded=tuple(excluded),
        )
    return MarketReferencePrice(
        **{**result.__dict__, "dataset_digest": _dataset_digest(result, eligible)}
    )
