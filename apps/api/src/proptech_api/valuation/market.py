"""Market price evidence for indicative valuation (WP-0021; FR-MKT-01..05, AB-08, AB-09; analysts hold the valuation_officer role, WP-0028).

- An analyst records a price with where it came from (report number, contract, listing URL).
  It starts UNVERIFIED and counts at half weight (MKT-R1-1.0).
- A different analyst decides it, once (maker ≠ checker — also enforced by the database).
  VERIFY needs at least one cited, scan-clean document attached to the observation; a portal or
  social-media listing also needs the analyst to confirm the screenshot is redacted (FR-MKT-02).
- Unverified listings never count: their screenshot may still carry a seller's personal data
  and nobody has confirmed the post exists (excluded as EVIDENCE_NOT_CONFIRMED).
- A price a customer added never counts before a valuer verified it (WP-0160, CONTRIBUTION_NOT_CHECKED).
- Zone datasets are built from the database deterministically and stored once per digest.
"""

from __future__ import annotations

import json
import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import Connection, text

from proptech_api.identity.access import Caller, _require_valuer, caller, transaction
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.evidence.citations import scoped_documents
from proptech_api.reference.db import get_connection
from proptech_api.valuation_engine import market_evidence as mkt

router = APIRouter(prefix="/api/v1/admin", tags=["admin-valuation"])

SourceClass = Literal["APPRAISER_FIRM", "RECORDED_TRANSACTION", "PORTAL_LISTING", "SOCIAL_LISTING", "USER_REPORTED"]
Currency = Literal["LAK", "USD", "THB"]
LISTINGS = {"PORTAL_LISTING", "SOCIAL_LISTING"}
OBSERVATIONS_PER_HOUR = 60


def user_contributor(account_id: uuid.UUID) -> str:
    """The contributor of every price one customer adds (WP-0160): one person, one vote."""
    return f"account:{account_id}"


class PriceObservationIn(Strict):
    district_id: uuid.UUID
    village_id: uuid.UUID | None = None
    source_class: SourceClass
    price_basis: Literal["APPRAISED", "TRANSACTION", "ASKING"]
    unit_price: Decimal = Field(gt=0, le=Decimal("1000000000000"), decimal_places=4)
    currency: Currency = "LAK"
    observed_on: date
    contributor: str = Field(min_length=2, max_length=200)
    source_reference: str = Field(min_length=3, max_length=500)

    @field_validator("observed_on")
    @classmethod
    def _not_future(cls, v: date) -> date:
        if v > date.today():
            raise ValueError("a price cannot be observed in the future")
        return v

    @model_validator(mode="after")
    def _listing_has_url(self) -> "PriceObservationIn":
        if self.source_class in LISTINGS and not self.source_reference.startswith(("https://", "http://")):
            raise ValueError("a portal or social-media listing needs the post's URL as its source reference")
        return self


class PriceDecisionIn(Strict):
    decision: Literal["VERIFY", "REJECT"]
    reason: str = Field(min_length=3, max_length=1000)
    evidence_document_ids: list[uuid.UUID] = Field(default_factory=list, max_length=10)
    redaction_confirmed: bool = False


class PriceObservation(BaseModel):
    id: uuid.UUID
    district_id: uuid.UUID
    village_id: uuid.UUID | None
    zone_name_lo: str
    source_class: str
    price_basis: str
    unit_price: Decimal
    currency: str
    observed_on: date
    contributor: str
    from_user: bool          # a customer added it (WP-0160); contributor then only tells customers apart
    source_reference: str
    verification: str
    redaction_confirmed: bool
    created_at: datetime
    created_by_me: bool
    decided_at: datetime | None
    decision_reason: str | None
    cited_document_ids: list[uuid.UUID]


class ZoneMarket(BaseModel):
    """A zone's reference price as MKT-R1-1.0 computes it now (preview; valuations store their own dataset)."""
    zone_level: str
    district_id: uuid.UUID
    village_id: uuid.UUID | None
    currency: str
    as_of: date
    ruleset_version: str
    confidence: str
    reference_unit_price: Decimal | None
    range_low: Decimal | None
    range_high: Decimal | None
    eligible_count: int
    effective_n: Decimal
    dispersion: Decimal | None
    source_mix: dict[str, int]
    excluded: list[dict[str, str]]
    dataset_digest: str


# --- zone datasets ------------------------------------------------------------------------

def zone_market(conn: Connection, district_id: uuid.UUID, village_id: uuid.UUID | None, currency: str,
                as_of: date, verified_only: bool = False) -> tuple[mkt.MarketReferencePrice, list[uuid.UUID], list[mkt.Exclusion]]:
    """Aggregate a zone (a village, or a whole district) from stored observations. Pure given the rows."""
    rows = conn.execute(text("""
        SELECT id, source_class, price_basis, unit_price, currency, observed_on, verification, contributor, created_by_account
        FROM valuation.price_observation
        WHERE district_id = :d AND (CAST(:v AS uuid) IS NULL OR village_id = :v) AND (NOT :only OR verification = 'VERIFIED')
    """), {"d": district_id, "v": village_id, "only": verified_only}).all()
    zone = f"V:{village_id}" if village_id else f"D:{district_id}"
    pre_excluded: list[mkt.Exclusion] = []
    observations: list[mkt.PriceObservation] = []
    for r in rows:
        if r.source_class in LISTINGS and r.verification == "UNVERIFIED":
            pre_excluded.append(mkt.Exclusion(str(r.id), "EVIDENCE_NOT_CONFIRMED"))
            continue
        if r.verification == "UNVERIFIED" and r.contributor == user_contributor(r.created_by_account):
            pre_excluded.append(mkt.Exclusion(str(r.id), "CONTRIBUTION_NOT_CHECKED"))
            continue
        observations.append(mkt.PriceObservation(
            observation_id=str(r.id), zone_code=zone, source_class=mkt.SourceClass(r.source_class),
            price_basis=mkt.PriceBasis(r.price_basis), unit_price=r.unit_price, currency=r.currency,
            observed_on=r.observed_on.isoformat(), verification=mkt.Verification(r.verification),
            # One contributor, one vote (AB-09): the same firm or person typed differently is still one source.
            contributor_id=" ".join(r.contributor.casefold().split()), source_reference=""))
    result = mkt.aggregate(tuple(observations), zone, currency, as_of.isoformat())
    excluded = sorted([*result.excluded, *pre_excluded], key=lambda e: e.observation_id)
    excluded_ids = {e.observation_id for e in result.excluded}
    eligible = sorted(uuid.UUID(o.observation_id) for o in observations if o.observation_id not in excluded_ids)
    return result, eligible, excluded


def store_dataset(conn: Connection, result: mkt.MarketReferencePrice, district_id: uuid.UUID,
                  village_id: uuid.UUID | None, eligible: list[uuid.UUID], excluded: list[mkt.Exclusion]) -> uuid.UUID:
    """Persist the aggregation once per digest; a dataset row is never changed afterwards."""
    conn.execute(text("""
        INSERT INTO valuation.market_dataset (dataset_digest, ruleset_version, zone_level, district_id, village_id,
            currency, as_of, confidence, reference_unit_price, range_low, range_high, eligible_count, effective_n,
            dispersion, source_mix, excluded, observation_ids)
        VALUES (:digest, :rs, :lvl, :d, :v, :cur, :as_of, :conf, :ref, :lo, :hi, :n, :eff, :disp,
                CAST(:mix AS jsonb), CAST(:exc AS jsonb), :ids)
        ON CONFLICT (dataset_digest) DO NOTHING
    """), {"digest": result.dataset_digest, "rs": result.ruleset_version, "lvl": "VILLAGE" if village_id else "DISTRICT",
           "d": district_id, "v": village_id, "cur": result.currency, "as_of": result.as_of,
           "conf": result.confidence.value, "ref": result.reference_unit_price, "lo": result.range_low,
           "hi": result.range_high, "n": result.eligible_count, "eff": result.effective_n, "disp": result.dispersion,
           "mix": json.dumps(dict(result.source_mix)),
           "exc": json.dumps([{"observation_id": e.observation_id, "reason": e.reason} for e in excluded]),
           "ids": eligible})
    return conn.execute(text("SELECT id FROM valuation.market_dataset WHERE dataset_digest = :d"),
                        {"d": result.dataset_digest}).scalar_one()


def _zone(result: mkt.MarketReferencePrice, district_id: uuid.UUID, village_id: uuid.UUID | None,
          excluded: list[mkt.Exclusion]) -> ZoneMarket:
    return ZoneMarket(zone_level="VILLAGE" if village_id else "DISTRICT", district_id=district_id, village_id=village_id,
                      currency=result.currency, as_of=date.fromisoformat(result.as_of),
                      ruleset_version=result.ruleset_version, confidence=result.confidence.value,
                      reference_unit_price=result.reference_unit_price, range_low=result.range_low,
                      range_high=result.range_high, eligible_count=result.eligible_count,
                      effective_n=result.effective_n, dispersion=result.dispersion, source_mix=dict(result.source_mix),
                      excluded=[{"observation_id": e.observation_id, "reason": e.reason} for e in excluded],
                      dataset_digest=result.dataset_digest)


# --- endpoints ----------------------------------------------------------------------------

def _load(conn: Connection, c: Caller, only: uuid.UUID | None = None, district_id: uuid.UUID | None = None,
          verification: str | None = None) -> list[PriceObservation]:
    rows = conn.execute(text("""
        SELECT o.*, COALESCE(v.name_lo, v.name_en, d.name_lo, d.name_en) AS zone_name_lo, o.created_by_account = :me AS created_by_me,
               o.contributor = 'account:' || o.created_by_account AS from_user
        FROM valuation.price_observation o
        JOIN reference.admin_district d ON d.id = o.district_id
        LEFT JOIN reference.admin_village v ON v.id = o.village_id
        WHERE (CAST(:only AS uuid) IS NULL OR o.id = :only) AND (CAST(:d AS uuid) IS NULL OR o.district_id = :d)
          AND (CAST(:ver AS text) IS NULL OR o.verification = :ver)
        ORDER BY o.created_at DESC, o.id LIMIT 200
    """), {"me": c.account.id, "only": only, "d": district_id, "ver": verification})
    return [PriceObservation(**{k: v for k, v in r._mapping.items() if k in PriceObservation.model_fields}) for r in rows]


@router.post("/price-observations", response_model=PriceObservation, status_code=201,
             responses={429: {"description": "Too many requests: price observations per hour; try again later"}})
def record_observation(body: PriceObservationIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _require_valuer(c)
    with transaction(conn):
        recent = conn.execute(text("""SELECT count(*) FROM valuation.price_observation WHERE created_by_account = :a
                                      AND created_at > now() - interval '1 hour'"""), {"a": c.account.id}).scalar()
        if recent >= OBSERVATIONS_PER_HOUR:
            raise HTTPException(status_code=429, detail="too many price observations this hour")
        if body.village_id is not None and not conn.execute(text(
                "SELECT 1 FROM reference.admin_village WHERE id = :v AND district_id = :d"),
                {"v": body.village_id, "d": body.district_id}).first():
            raise HTTPException(status_code=422, detail="the village is not in this district")
        if not conn.execute(text("SELECT 1 FROM reference.admin_district WHERE id = :d"), {"d": body.district_id}).first():
            raise HTTPException(status_code=422, detail="unknown district")
        oid = conn.execute(text("""
            INSERT INTO valuation.price_observation (district_id, village_id, source_class, price_basis, unit_price,
                currency, observed_on, contributor, source_reference, created_by_account)
            VALUES (:district_id, :village_id, :source_class, :price_basis, :unit_price, :currency, :observed_on,
                    :contributor, :source_reference, :a) RETURNING id
        """), {**body.model_dump(), "a": c.account.id}).scalar_one()
        c.audit(conn, "PRICE_OBSERVATION_RECORDED", "price_observation", oid,
                after={**body.model_dump(mode="json"), "verification": "UNVERIFIED"})
    return _load(conn, c, only=oid)[0]


class ListingLead(BaseModel):
    """What an asset's own post says, for a price observation the valuer still records and a second valuer decides (WP-0149)."""
    asset_code: str
    province_id: uuid.UUID
    district_id: uuid.UUID
    village_id: uuid.UUID | None
    source_url: str | None
    asking_price: Decimal | None
    asking_currency: str
    deed_area_sqm: Decimal | None


@router.get("/valuations/{evaluation_id}/listing", response_model=ListingLead,
            responses={404: {"description": "No such valuation"}})
def listing_lead(evaluation_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    """The live post link and asking price of the asset a valuation is about. Read only: nothing is recorded here."""
    _require_valuer(c)
    row = conn.execute(text("""
        SELECT x.asset_code, x.province_id, x.district_id, x.village_id, x.source_url, x.asking_price, x.asking_currency,
               lp.deed_area_sqm
        FROM valuation.evaluation e
        JOIN asset.asset x ON x.id = e.asset_id
        LEFT JOIN asset.asset_parcel ap ON ap.asset_id = x.id AND ap.relationship = 'PRIMARY' AND ap.effective_to IS NULL
        LEFT JOIN registry.land_parcel lp ON lp.id = ap.parcel_id
        WHERE e.id = :e
    """), {"e": evaluation_id}).first()
    if row is None:
        raise HTTPException(status_code=404, detail="valuation not found")
    return ListingLead(**row._mapping)


@router.get("/price-observations", response_model=list[PriceObservation])
def list_observations(district_id: uuid.UUID | None = None,
                      verification: Literal["UNVERIFIED", "VERIFIED", "REJECTED"] | None = None,
                      c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _require_valuer(c)
    return _load(conn, c, district_id=district_id, verification=verification)


@router.post("/price-observations/{observation_id}/decision", response_model=PriceObservation)
def decide_observation(observation_id: uuid.UUID, body: PriceDecisionIn, c: Caller = Depends(caller),
                       conn: Connection = Depends(get_connection)):
    _require_valuer(c)
    with transaction(conn):
        row = conn.execute(text("""SELECT source_class, verification, created_by_account FROM valuation.price_observation
                                   WHERE id = :o FOR UPDATE"""), {"o": observation_id}).first()
        if row is None:
            raise HTTPException(status_code=404, detail="price observation not found")
        if row.created_by_account == c.account.id:
            raise HTTPException(status_code=403, detail={"code": "MAKER_CHECKER",
                                                         "detail": "another analyst must decide a price you recorded"})
        if row.verification != "UNVERIFIED":
            raise HTTPException(status_code=409, detail=f"this price was already {row.verification.lower()}")
        if body.decision == "VERIFY":
            if not body.evidence_document_ids:
                raise HTTPException(status_code=422, detail={"code": "PRICE_NEEDS_DOCUMENT",
                                    "detail": "verify a price on a stored report, contract or screenshot"})
            if row.source_class in LISTINGS and not body.redaction_confirmed:
                raise HTTPException(status_code=422, detail={"code": "LISTING_NOT_REDACTED",
                                    "detail": "confirm the listing screenshot hides the seller's personal data"})
        usable = {d.id for d in scoped_documents(conn, "PRICE_OBSERVATION", observation_id) if d.scan_status == "CLEAN"}
        if any(d not in usable for d in body.evidence_document_ids):
            raise HTTPException(status_code=422, detail={"code": "DOCUMENT_NOT_CITABLE",
                                "detail": "cited documents must be attached to this price and scan-clean"})
        new = "VERIFIED" if body.decision == "VERIFY" else "REJECTED"
        conn.execute(text("""
            UPDATE valuation.price_observation SET verification = :v, decided_by_account = :a, decided_at = now(),
                   decision_reason = :r, cited_document_ids = :docs, redaction_confirmed = :red
            WHERE id = :o
        """), {"v": new, "a": c.account.id, "r": body.reason, "docs": body.evidence_document_ids,
               "red": body.redaction_confirmed and new == "VERIFIED", "o": observation_id})
        c.audit(conn, "PRICE_OBSERVATION_DECIDED", "price_observation", observation_id,
                before={"verification": "UNVERIFIED"}, after={"verification": new,
                "documents": [str(d) for d in body.evidence_document_ids], "redaction_confirmed": body.redaction_confirmed},
                reason=body.reason)
    return _load(conn, c, only=observation_id)[0]


@router.get("/market/zone", response_model=ZoneMarket)
def zone_preview(district_id: uuid.UUID, village_id: uuid.UUID | None = None, currency: Currency = "LAK",
                 c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _require_valuer(c)
    result, _, excluded = zone_market(conn, district_id, village_id, currency, date.today())
    return _zone(result, district_id, village_id, excluded)
