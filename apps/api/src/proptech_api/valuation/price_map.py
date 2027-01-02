"""The land price map and price contributions for signed-in people (WP-0160; FR-MKT-04, FR-MKT-06, NFR-PRV-01).

- One number per district, from verified prices of at least three different contributors, by the same ruleset that
  valuations use. That number is one contributor's adjusted price, so it is rounded to two significant digits, and the
  number of prices, their range and who gave them stay out. Customers' own assets and valuations never feed the map.
- Suggestions are published land posts whose asking price, adjusted as an asking price, is at or under the district's
  price. Under half of it is more likely a mistake or a lure than a bargain, so those are left out.
- A person may add a price they know. It stays UNVERIFIED and counts nowhere until a valuer verifies it on a document.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import Connection, text

from proptech_api.asset.router import related_asset_ids
from proptech_api.identity.access import Caller, _require_consents, caller, transaction
from proptech_api.posts.router import POST_SELECT, PUBLIC_POSTS, PostCard, PostPlace, post_fields
from proptech_api.reference.db import get_connection
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.valuation.market import Currency, user_contributor, zone_market
from proptech_api.subscriptions.access import NEEDED, require_service
from proptech_api.valuation.router import DISCLAIMER
from proptech_api.valuation_engine import market_evidence as mkt

router = APIRouter(prefix="/api/v1", tags=["price-map"])

SUGGESTIONS = 12
SUGGEST_FROM = Decimal("0.5")
CONTRIBUTIONS_PER_DAY = 10


class DistrictPrice(BaseModel):
    province: PostPlace
    district: PostPlace
    unit_price: Decimal = Field(description="Land price per square metre, rounded to two significant digits")
    confidence: str
    mine: bool = Field(description="The caller has an asset in this district")


class SuggestedPost(PostCard):
    unit_price: Decimal = Field(description="The post's asking price per square metre")


class PriceMap(BaseModel):
    currency: Currency
    as_of: date
    disclaimer: dict[str, str]
    districts: list[DistrictPrice]
    suggestions: list[SuggestedPost]


class PriceContributionIn(Strict):
    district_id: uuid.UUID
    price_basis: Literal["TRANSACTION", "ASKING"]
    unit_price: Decimal = Field(gt=0, le=Decimal("1000000000000"), decimal_places=4)
    currency: Currency = "LAK"
    observed_on: date
    note: str = Field(min_length=3, max_length=500, description="How the person knows this price")

    @field_validator("observed_on")
    @classmethod
    def _not_future(cls, v: date) -> date:
        if v > date.today():
            raise ValueError("a price cannot be observed in the future")
        return v


class PriceContribution(BaseModel):
    id: uuid.UUID
    district: PostPlace
    price_basis: str
    unit_price: Decimal
    currency: str
    observed_on: date
    note: str
    verification: str
    created_at: datetime


def _two_digits(price: Decimal) -> Decimal:
    return Decimal(f"{Decimal(f'{price:.1e}'):f}")   # the outer format turns 1.2E+6 into 1200000


_kept: dict[str, tuple[tuple, dict[uuid.UUID, tuple[Decimal, str]]]] = {}


def _district_prices(conn: Connection, currency: str, today: date) -> dict[uuid.UUID, tuple[Decimal, str]]:
    """Price and confidence by district, kept until a price is checked or the day changes (WP-0164). Observations are
    never deleted and are decided once, so their number and the latest decision say whether anything changed."""
    checked = conn.execute(text("""SELECT count(*), max(decided_at) FROM valuation.price_observation
                                   WHERE verification = 'VERIFIED' AND currency = :c"""), {"c": currency}).one()
    basis = (today, *checked)
    if (kept := _kept.get(currency)) and kept[0] == basis:
        return kept[1]
    prices = {}
    for d in conn.execute(text("""SELECT district_id FROM valuation.price_observation
                                  WHERE verification = 'VERIFIED' AND currency = :c
                                  GROUP BY district_id HAVING count(*) >= :n"""),
                          {"c": currency, "n": mkt.MIN_ELIGIBLE_OBSERVATIONS}).scalars().all():
        zone, *_ = zone_market(conn, d, None, currency, today, verified_only=True)
        if zone.reference_unit_price is not None:
            prices[d] = (_two_digits(zone.reference_unit_price), zone.confidence.value)
    _kept[currency] = (basis, prices)
    return prices


@router.get("/market/price-map", response_model=PriceMap, responses=NEEDED)
def price_map(currency: Currency = "LAK", c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> PriceMap:
    require_service(conn, c.account.id, "PRICES")
    today = date.today()
    mine = set(conn.execute(text("SELECT district_id FROM asset.asset WHERE id = ANY(:a) AND status <> 'ARCHIVED'"),
                            {"a": related_asset_ids(conn, c.account.id)}).scalars())
    prices = _district_prices(conn, currency, today)
    rows = conn.execute(text("""
        SELECT d.id, d.name_lo, d.name_en, p.id AS p_id, p.name_lo AS p_lo, p.name_en AS p_en
        FROM reference.admin_district d JOIN reference.admin_province p ON p.id = d.province_id
        WHERE d.id = ANY(:ids) ORDER BY p.name_en, d.name_en"""), {"ids": list(prices)})
    districts = [DistrictPrice(
        province=PostPlace(id=r.p_id, name_lo=r.p_lo, name_en=r.p_en),
        district=PostPlace(id=r.id, name_lo=r.name_lo, name_en=r.name_en),
        unit_price=prices[r.id][0], confidence=prices[r.id][1], mine=r.id in mine) for r in rows]
    return PriceMap(currency=currency, as_of=today, disclaimer=DISCLAIMER, districts=districts,
                    suggestions=_suggestions(conn, currency, districts))


def _suggestions(conn: Connection, currency: str, districts: list[DistrictPrice]) -> list[SuggestedPost]:
    """Land for sale at or under its district's price: the caller's districts first, then the newest."""
    unit = "CASE o.price_per WHEN 'SQM' THEN o.price ELSE o.price / o.area_sqm END"
    rows = conn.execute(text(f"""
        SELECT s.*, z.mine FROM ({POST_SELECT.replace('SELECT o.*', f'SELECT o.*, {unit} AS unit_price')}
            WHERE {PUBLIC_POSTS} AND o.purpose = 'SALE' AND o.property_type = 'LAND' AND o.currency = :c
              AND (o.price_per = 'SQM' OR o.area_sqm IS NOT NULL)) s
        JOIN unnest(CAST(:ids AS uuid[]), CAST(:prices AS numeric[]), CAST(:mine AS boolean[])) AS z(id, price, mine)
          ON z.id = s.district_id
        WHERE s.unit_price * :f BETWEEN z.price * :low AND z.price
        ORDER BY z.mine DESC, s.published_at DESC, s.id LIMIT :n"""),
        {"c": currency, "ids": [d.district.id for d in districts], "prices": [d.unit_price for d in districts],
         "mine": [d.mine for d in districts], "f": mkt.BASIS_FACTORS[mkt.PriceBasis.ASKING], "low": SUGGEST_FROM, "n": SUGGESTIONS})
    return [SuggestedPost(**{**post_fields(r), "unit_price": r.unit_price.quantize(Decimal("0.01"))}) for r in rows]


def _mine(conn: Connection, c: Caller, only: uuid.UUID | None = None) -> list[PriceContribution]:
    rows = conn.execute(text("""
        SELECT o.id, o.price_basis, o.unit_price, o.currency, o.observed_on, o.source_reference AS note, o.verification, o.created_at,
               d.id AS d_id, d.name_lo, d.name_en
        FROM valuation.price_observation o JOIN reference.admin_district d ON d.id = o.district_id
        WHERE o.created_by_account = :me AND o.contributor = :who AND (CAST(:only AS uuid) IS NULL OR o.id = :only)
        ORDER BY o.created_at DESC, o.id LIMIT 200"""),
        {"me": c.account.id, "who": user_contributor(c.account.id), "only": only})
    return [PriceContribution(**r._mapping, district=PostPlace(id=r.d_id, name_lo=r.name_lo, name_en=r.name_en)) for r in rows]


@router.get("/my/price-contributions", response_model=list[PriceContribution])
def my_price_contributions(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> list[PriceContribution]:
    return _mine(conn, c)


@router.post("/my/price-contributions", response_model=PriceContribution, status_code=201,
             responses={429: {"description": "TOO_MANY: too many prices in one day"}})
def contribute_price(body: PriceContributionIn, c: Caller = Depends(caller),
                     conn: Connection = Depends(get_connection)) -> PriceContribution:
    """Add a price the caller knows. All prices of one account count as one contributor."""
    if c.account.status != "ACTIVE":
        raise HTTPException(status_code=403, detail={"code": "ACCOUNT_NOT_ACTIVE", "detail": "verify your contact details first"})
    with transaction(conn):
        _require_consents(conn, c)
        who = {"me": c.account.id, "who": user_contributor(c.account.id)}
        conn.execute(text("SELECT pg_advisory_xact_lock(hashtext('price.contribution'), hashtext(:who))"), who)
        if conn.execute(text("""SELECT count(*) FROM valuation.price_observation WHERE created_by_account = :me
                                AND contributor = :who AND created_at > now() - INTERVAL '1 day'"""), who).scalar() >= CONTRIBUTIONS_PER_DAY:
            raise HTTPException(status_code=429, detail={"code": "TOO_MANY", "detail": "too many prices today; try again tomorrow"})
        if not conn.execute(text("SELECT 1 FROM reference.admin_district WHERE id = :d AND valid_to IS NULL"),
                            {"d": body.district_id}).first():
            raise HTTPException(status_code=422, detail="unknown district")
        oid = conn.execute(text("""
            INSERT INTO valuation.price_observation (district_id, source_class, price_basis, unit_price, currency, observed_on,
                contributor, source_reference, created_by_account)
            VALUES (:district_id, 'USER_REPORTED', :price_basis, :unit_price, :currency, :observed_on, :who, :note, :me) RETURNING id"""),
            {**body.model_dump(), **who}).scalar_one()
        # The note is the person's own words and may name someone, so the audit trail leaves it out.
        c.audit(conn, "PRICE_OBSERVATION_RECORDED", "price_observation", oid,
                after={**body.model_dump(mode="json", exclude={"note"}), "source_class": "USER_REPORTED", "verification": "UNVERIFIED"})
    return _mine(conn, c, only=oid)[0]
