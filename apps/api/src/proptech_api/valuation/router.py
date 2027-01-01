"""Indicative valuation of assets (WP-0021; VS-2: FR-VAL-01..05/07/08/10, AB-03, AB-07).

Who may ask: a party of mine (me, or a company I represent) whose relationship to the asset is
claimed or verified, on a deed that has not been rejected. No admin review is needed (WP-0125,
operator decision 2026-12-03): what the owner entered is used as entered, and every result says
so (limitations UNVERIFIED_OWNERSHIP and UNVERIFIED_DEED). A deed field a reviewer rejected still
blocks, with the list of what is missing.

What is stored: one immutable evaluation per request — the frozen asset snapshot, the six
self-declared criteria plus the POI level derived from reference data, the zone dataset used,
every version and digest the engine bound, and either the result (value, range, confidence) or
the reason it needs a professional instead (no evidence, adjustments outside the guard band,
buildings without a cost table). A new evaluation supersedes the previous one; none is edited.

Who may see it: the requesting party's accounts while they can still see the asset, and reviewers.
"""

from __future__ import annotations

import hashlib
import json
import secrets
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import Connection, text
from sqlalchemy.exc import IntegrityError

from proptech_api.asset.router import current_title_id, my_parties, related_asset_ids, require_active
from proptech_api.notifications.outbox import notify
from proptech_api.shared_kernel import idempotency as idem
from proptech_api.shared_kernel.codes import ALPHABET
from proptech_api.identity.access import Caller, _require_consents, _require_valuer, caller, transaction
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.reference.db import get_connection
from proptech_api.reference.router import poi_proximity
from proptech_api.valuation.market import Currency, store_dataset, zone_market
from proptech_api.valuation_engine import criteria as crit
from proptech_api.valuation_engine import engine
from proptech_api.valuation_engine import market_evidence as mkt

router = APIRouter(prefix="/api/v1", tags=["valuation"])
admin_router = APIRouter(prefix="/api/v1/admin", tags=["admin-valuation"])

EVALUATIONS_PER_DAY = 10                       # per account (AB-03: repeated tweaking is visible and bounded)
REQUIRED_DOMAINS = ("TITLE_IDENTITY", "LOCATION", "PARCEL_REGISTRY")   # which deed, where, how large
USER_CRITERIA = ("ROAD_ACCESS", "CORNER_PLOT", "LAND_LEVEL", "FLOOD_EXPOSURE", "PLOT_SHAPE", "UTILITIES")
EVALUATION_TYPE = "AUTOMATED_INDICATIVE"
# Binding product copy (Mandate §4.2, FR-VAL-04): shown in both languages on every result surface.
DISCLAIMER = {
    "en": "Indicative Asset Evaluation — not an official government valuation, bank valuation or certified appraisal. "
          "It does not prove ownership and must not be used as the sole basis for a lending, sale or legal decision.",
    "lo": "ການປະເມີນມູນຄ່າຊັບສິນແບບຊີ້ບອກ — ບໍ່ແມ່ນການປະເມີນລາຄາທາງການຂອງລັດ, ຂອງທະນາຄານ ຫຼື ຂອງຜູ້ປະເມີນທີ່ໄດ້ຮັບອະນຸຍາດ. "
          "ບໍ່ແມ່ນຫຼັກຖານກຳມະສິດ ແລະ ບໍ່ຄວນໃຊ້ເປັນພື້ນຖານດຽວໃນການຕັດສິນໃຈປ່ອຍກູ້, ຊື້-ຂາຍ ຫຼື ທາງກົດໝາຍ.",
}
NOT_ELIGIBLE = "NOT_ELIGIBLE"


class EvaluationIn(Strict):
    party_id: uuid.UUID
    currency: Currency = "LAK"
    criteria: dict[str, str]


class PartyEligibility(BaseModel):
    party_id: uuid.UUID
    party_name_lo: str
    role: str
    missing: list[str]


class Eligibility(BaseModel):
    eligible_parties: list[PartyEligibility]
    blocked_parties: list[PartyEligibility]
    criteria: dict[str, list[str]]      # the questions the customer answers: code → levels
    disclaimer: dict[str, str]
    # WP-0129 (fix E): review reasons already certain before any answer, so the owner knows a valuer will decide.
    review_expected: list[str] = []


class AppliedAdjustment(BaseModel):
    criterion: str
    level: str
    version: str
    rate: Decimal


class MarketUsed(BaseModel):
    zone_level: str
    zone_name_lo: str
    confidence: str
    as_of: str
    reference_unit_price: Decimal | None
    range_low: Decimal | None
    range_high: Decimal | None
    eligible_count: int
    source_mix: dict[str, int]


class EvaluationSummary(BaseModel):
    id: uuid.UUID
    evaluation_no: str
    evaluation_type: str
    asset_id: uuid.UUID
    party_name_lo: str
    outcome: str
    review_reason: str | None
    currency: str
    indicative_value: Decimal | None
    range_low_value: Decimal | None
    range_high_value: Decimal | None
    confidence: str | None
    created_at: datetime
    superseded: bool


class ReviewQueueItem(EvaluationSummary):
    # WP-0139: whose move it is on an open review case; None outside REVIEW_REQUIRED.
    review_stage: Literal["NEEDS_PROPOSAL", "YOUR_DECISION", "YOUR_PROPOSAL"] | None


class Evaluation(EvaluationSummary):
    asset_code: str
    supersedes_id: uuid.UUID | None
    eligible_area_sqm: Decimal
    reference_unit_price: Decimal | None
    criteria: dict[str, str]
    adjustments: list[AppliedAdjustment]
    land_baseline: Decimal | None
    adjusted_land_value: Decimal | None
    building_value: Decimal | None
    market: MarketUsed | None
    limitations: list[str]
    versions: dict[str, str | None]
    snapshot: dict
    reproducible: bool
    disclaimer: dict[str, str]


# --- eligibility ------------------------------------------------------------------------------

def _eligibility(conn: Connection, c: Caller, asset_id: uuid.UUID) -> tuple[list[PartyEligibility], list[PartyEligibility]]:
    if asset_id not in related_asset_ids(conn, c.account.id):
        raise HTTPException(status_code=404, detail="asset not found")
    title_id = current_title_id(conn, asset_id)
    deed_missing: list[str] = []
    if title_id is None:
        deed_missing.append("NO_DEED")
    else:
        rejected = set(conn.execute(text("""SELECT domain FROM registry.title_field_verification
                                            WHERE title_id = :t AND status = 'REJECTED'"""), {"t": title_id}).scalars())
        deed_missing += [f"DEED_{d}_REJECTED" for d in REQUIRED_DOMAINS if d in rejected]
    rows = conn.execute(text("""
        SELECT r.party_id, COALESCE(pe.name_lo, o.legal_name_lo) AS party_name_lo, r.role, r.status
        FROM asset.party_relationship r
        LEFT JOIN customer.person pe ON pe.party_id = r.party_id
        LEFT JOIN customer.organization o ON o.party_id = r.party_id
        WHERE r.asset_id = :a AND r.party_id = ANY(:p) AND r.status IN ('CLAIMED', 'VERIFIED') ORDER BY r.created_at
    """), {"a": asset_id, "p": my_parties(conn, c.account.id)}).all()
    eligible, blocked = [], []
    for r in rows:
        missing = deed_missing                    # a claimed relationship is enough (WP-0125)
        item = PartyEligibility(party_id=r.party_id, party_name_lo=r.party_name_lo, role=r.role, missing=missing)
        (blocked if missing else eligible).append(item)
    return eligible, blocked


@router.get("/assets/{asset_id}/valuation-eligibility", response_model=Eligibility)
def valuation_eligibility(asset_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    eligible, blocked = _eligibility(conn, c, asset_id)
    expected: list[str] = []
    if eligible:
        # The same checks request_valuation makes first, read-only; the guard band depends on the answers.
        snap = _snapshot(conn, asset_id, eligible[0].party_id)
        if snap["asset"]["type"] != "LAND":
            expected.append("BUILDING_VALUE_UNAVAILABLE")
        elif _select_zone(conn, snap, "LAK", datetime.now(timezone.utc).date())[0].confidence is mkt.Confidence.INSUFFICIENT:
            expected.append("INSUFFICIENT_MARKET_EVIDENCE")
    return Eligibility(eligible_parties=eligible, blocked_parties=blocked, disclaimer=DISCLAIMER,
                       criteria={k: list(crit.CRITERIA[k]) for k in USER_CRITERIA}, review_expected=expected)


# --- computing ---------------------------------------------------------------------------------

def _digest(payload: object) -> str:
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode()).hexdigest()


def _snapshot(conn: Connection, asset_id: uuid.UUID, party_id: uuid.UUID) -> dict:
    """The facts this evaluation rests on, frozen: later edits to the asset never change it."""
    x = conn.execute(text("""
        SELECT a.id, a.asset_code, a.asset_type, a.province_id, a.district_id, a.village_id,
               ST_Y(a.location) AS lat, ST_X(a.location) AS lon, a.location_source,
               t.id AS title_id, t.ltd_number, lp.deed_area_sqm, lp.survey_area_sqm, lp.plot_no
        FROM asset.asset a
        JOIN asset.asset_parcel ap ON ap.asset_id = a.id AND ap.relationship = 'PRIMARY' AND ap.effective_to IS NULL
        JOIN registry.land_parcel lp ON lp.id = ap.parcel_id
        JOIN registry.land_title t ON t.parcel_id = lp.id AND t.record_status = 'CURRENT'
        WHERE a.id = :a
    """), {"a": asset_id}).one()
    domains = dict(conn.execute(text("SELECT domain, status FROM registry.title_field_verification WHERE title_id = :t"),
                                {"t": x.title_id}).all())
    rel = conn.execute(text("""SELECT role, status FROM asset.party_relationship WHERE asset_id = :a AND party_id = :p
                               AND status IN ('CLAIMED', 'VERIFIED') ORDER BY status = 'VERIFIED' DESC, created_at LIMIT 1"""),
                       {"a": asset_id, "p": party_id}).one()
    return {
        "asset": {"id": str(x.id), "code": x.asset_code, "type": x.asset_type, "province_id": str(x.province_id),
                  "district_id": str(x.district_id), "village_id": str(x.village_id) if x.village_id else None,
                  "point": {"lat": x.lat, "lon": x.lon} if x.lat is not None else None,
                  "location_source": x.location_source},
        "deed": {"title_id": str(x.title_id), "ltd_number": x.ltd_number, "deed_area_sqm": str(x.deed_area_sqm),
                 "survey_area_sqm": str(x.survey_area_sqm) if x.survey_area_sqm is not None else None,
                 "plot_no": x.plot_no, "verification": {d: domains.get(d, "UNVERIFIED") for d in REQUIRED_DOMAINS}},
        "requesting_party": {"id": str(party_id), "role": rel.role, "relationship_status": rel.status},
    }


def _select_zone(conn: Connection, snap: dict, currency: str, as_of: date):
    """Village first; the whole district when the village has too little evidence (both recorded)."""
    district = uuid.UUID(snap["asset"]["district_id"])
    village = uuid.UUID(snap["asset"]["village_id"]) if snap["asset"]["village_id"] else None
    limitations: list[str] = []
    if village is not None:
        result, eligible, excluded = zone_market(conn, district, village, currency, as_of)
        if result.confidence is not mkt.Confidence.INSUFFICIENT:
            return result, district, village, eligible, excluded, limitations
        limitations.append("ZONE_DISTRICT_FALLBACK")
    else:
        limitations.append("ZONE_DISTRICT_NO_VILLAGE")
    result, eligible, excluded = zone_market(conn, district, None, currency, as_of)
    return result, district, None, eligible, excluded, limitations


# WP-0154: an answer given in a valuation fills the matching site fact while it is still unknown, so the owner is not
# asked again; a known fact is never overwritten here (the site facts panel is where a fact is changed).
ANSWER_FACTS = {"ROAD_ACCESS": "road_access", "CORNER_PLOT": "corner_plot", "LAND_LEVEL": "land_level",
                "FLOOD_EXPOSURE": "flood_exposure", "PLOT_SHAPE": "plot_shape"}
UTILITY_FACTS = {"FULL": "YES", "NONE": "NO"}          # PARTIAL does not say which of the two is missing


def _fill_site_facts(conn: Connection, c: Caller, asset_id: uuid.UUID, criteria: dict[str, str]) -> None:
    fill = {col: criteria[code] for code, col in ANSWER_FACTS.items()}
    if utility := UTILITY_FACTS.get(criteria["UTILITIES"]):
        fill |= {"utility_electricity": utility, "utility_water": utility}
    before = conn.execute(text(f"SELECT {', '.join(fill)} FROM asset.asset WHERE id = :a FOR UPDATE"),
                          {"a": asset_id}).one()._asdict()
    new = {k: v for k, v in fill.items() if before[k] is None}
    if not new:
        return
    conn.execute(text(f"""UPDATE asset.asset SET {", ".join(f"{k} = :{k}" for k in new)},
                          record_version = record_version + 1, updated_at = now() WHERE id = :a"""), {**new, "a": asset_id})
    c.audit(conn, "ASSET_SITE_FACTS_UPDATED", "asset", asset_id, before={k: None for k in new}, after=new)


def _new_evaluation_no(conn: Connection) -> str:
    while True:
        code = "EV-" + "".join(secrets.choice(ALPHABET) for _ in range(8))
        if not conn.execute(text("SELECT 1 FROM valuation.evaluation WHERE evaluation_no = :c"), {"c": code}).first():
            return code


def _engine_input(area: Decimal, unit_price: Decimal, currency: str, adjustments: tuple[engine.Adjustment, ...],
                  dataset_version: str, building_value: Decimal = Decimal("0")) -> engine.ValuationInput:
    return engine.ValuationInput(eligible_area_sqm=area, reference_unit_price=unit_price, currency=currency,
                                 adjustments=adjustments, depreciated_building_value=building_value,
                                 ruleset_version=crit.CRITERIA_RULESET_VERSION, market_dataset_version=dataset_version)


@router.post("/assets/{asset_id}/valuations", response_model=Evaluation, status_code=201,
             responses={**idem.RESPONSES, 429: {"description": "Too many requests: valuations per day; try again later"}})
def request_valuation(asset_id: uuid.UUID, body: EvaluationIn, response: Response,
                      idempotency_key: idem.IdempotencyKey = None, c: Caller = Depends(caller),
                      conn: Connection = Depends(get_connection)):
    if c.account.status != "ACTIVE":
        raise HTTPException(status_code=403, detail="verify your email or phone before requesting a valuation")
    if set(body.criteria) != set(USER_CRITERIA):
        raise HTTPException(status_code=422, detail={"code": "CRITERIA_INCOMPLETE",
                            "detail": f"answer every criterion: {', '.join(USER_CRITERIA)}"})
    for code, level in body.criteria.items():
        if level not in crit.CRITERIA[code]:
            raise HTTPException(status_code=422, detail=f"unknown level {level!r} for {code}")
    request_digest = idem.digest(asset_id, body.model_dump_json())
    with transaction(conn):
        if replay := idem.replayed(conn, c.account.id, idempotency_key, "request_valuation", request_digest):
            if not _visible(conn, c, replay):
                raise HTTPException(status_code=404, detail="valuation not found")
            idem.mark_replayed(response)
            return _load(conn, replay)
        _require_consents(conn, c)
        eligible, blocked = _eligibility(conn, c, asset_id)
        require_active(conn, asset_id)                     # WP-0062: no new valuation of an archived asset
        if body.party_id not in {p.party_id for p in eligible}:
            missing = next((p.missing for p in blocked if p.party_id == body.party_id), ["NOT_A_VERIFIED_PARTY"])
            raise HTTPException(status_code=409, detail={"code": NOT_ELIGIBLE, "missing": missing,
                                "detail": "a valuation needs your relationship to the asset and a deed that was not rejected"})
        recent = conn.execute(text("""SELECT count(*) FROM audit.audit_event WHERE actor_account_id = :a
                                      AND action = 'VALUATION_REQUESTED' AND occurred_at > now() - interval '1 day'"""),
                              {"a": c.account.id}).scalar()
        if recent >= EVALUATIONS_PER_DAY:
            raise HTTPException(status_code=429, detail="too many valuations today; try again tomorrow")

        _fill_site_facts(conn, c, asset_id, body.criteria)
        snap = _snapshot(conn, asset_id, body.party_id)
        as_of = datetime.now(timezone.utc)
        calculated_at = as_of.isoformat(timespec="seconds")
        limitations = ["SELF_DECLARED_CRITERIA", "NO_SITE_INSPECTION", "PROPOSED_METHOD_PARAMETERS", "LAND_ONLY"]
        if snap["requesting_party"]["relationship_status"] != "VERIFIED":
            limitations.append("UNVERIFIED_OWNERSHIP")
        if any(v != "VERIFIED" for v in snap["deed"]["verification"].values()):
            limitations.append("UNVERIFIED_DEED")
        selections = dict(body.criteria)
        point = snap["asset"]["point"]
        if point:
            selections["POI_PROXIMITY"] = poi_proximity(point["lat"], point["lon"], conn).level
        else:
            limitations.append("POI_NOT_APPLIED_NO_POINT")

        market, district, village, obs_ids, excluded, zone_limits = _select_zone(conn, snap, body.currency, as_of.date())
        limitations += zone_limits
        dataset_id = store_dataset(conn, market, district, village, obs_ids, excluded)
        area = Decimal(snap["deed"]["deed_area_sqm"])
        values: dict[str, object] = {}
        review_reason = None
        adjustments: tuple[engine.Adjustment, ...] | None = None
        if snap["asset"]["type"] != "LAND":
            review_reason = "BUILDING_VALUE_UNAVAILABLE"      # EF-11: no provenance-tagged replacement-cost table yet
        elif market.confidence is mkt.Confidence.INSUFFICIENT:
            review_reason = "INSUFFICIENT_MARKET_EVIDENCE"
        else:
            try:
                adjustments = crit.resolve_adjustments(selections)
            except crit.ReviewRequired:
                review_reason = "ADJUSTMENTS_OUTSIDE_GUARD_BAND"
        if review_reason is None and adjustments is not None:
            main = engine.evaluate(_engine_input(area, market.reference_unit_price, body.currency, adjustments,
                                                 market.dataset_digest), calculated_at)
            low = engine.evaluate(_engine_input(area, market.range_low, body.currency, adjustments,
                                                market.dataset_digest), calculated_at)
            high = engine.evaluate(_engine_input(area, market.range_high, body.currency, adjustments,
                                                 market.dataset_digest), calculated_at)
            values = {"land_baseline": main.land_baseline, "adjusted_land_value": main.adjusted_land_value,
                      "building_value": Decimal("0"), "indicative_value": main.indicative_asset_value,
                      "range_low_value": low.indicative_asset_value, "range_high_value": high.indicative_asset_value,
                      "input_digest": main.input_digest, "result_digest": main.result_digest}
        previous = conn.execute(text("""
            SELECT e.id FROM valuation.evaluation e WHERE e.asset_id = :a AND e.requesting_party_id = :p
            AND NOT EXISTS (SELECT 1 FROM valuation.evaluation n WHERE n.supersedes_id = e.id)
        """), {"a": asset_id, "p": body.party_id}).scalar()
        record = {
            "no": _new_evaluation_no(conn), "a": asset_id, "p": body.party_id, "acct": c.account.id, "type": EVALUATION_TYPE,
            "outcome": "ISSUED" if values else "REVIEW_REQUIRED", "reason": review_reason, "sup": previous,
            "snap": json.dumps(snap, sort_keys=True), "sd": _digest(snap), "crit": json.dumps(selections, sort_keys=True),
            "lim": sorted(set(limitations)), "ds": dataset_id, "mv": engine.MODEL_VERSION,
            "rs": crit.CRITERIA_RULESET_VERSION, "mrs": mkt.MARKET_RULESET_VERSION, "cur": body.currency, "area": area,
            "ref": market.reference_unit_price,
            "adj": json.dumps([{"criterion_code": x.criterion_code, "criterion_version": x.criterion_version,
                                "rate": str(x.rate)} for x in adjustments]) if adjustments is not None else None,
            "conf": market.confidence.value if values else None, "at": calculated_at,
            **{k: values.get(k) for k in ("land_baseline", "adjusted_land_value", "building_value", "indicative_value",
                                          "range_low_value", "range_high_value", "input_digest", "result_digest")},
        }
        try:
            with transaction(conn):
                eid = conn.execute(text("""
                    INSERT INTO valuation.evaluation (evaluation_no, asset_id, requesting_party_id, requested_by_account,
                        evaluation_type, outcome, review_reason, supersedes_id, snapshot, snapshot_digest, criteria,
                        limitations, market_dataset_id, model_version, ruleset_version, market_ruleset_version, currency,
                        eligible_area_sqm, reference_unit_price, adjustments, land_baseline, adjusted_land_value,
                        building_value, indicative_value, range_low_value, range_high_value, confidence, input_digest,
                        result_digest, calculated_at)
                    VALUES (:no, :a, :p, :acct, :type, :outcome, :reason, :sup, CAST(:snap AS jsonb), :sd, CAST(:crit AS jsonb),
                        :lim, :ds, :mv, :rs, :mrs, :cur, :area, :ref, CAST(:adj AS jsonb), :land_baseline,
                        :adjusted_land_value, :building_value, :indicative_value, :range_low_value, :range_high_value,
                        :conf, :input_digest, :result_digest, :at)
                    RETURNING id
                """), record).scalar_one()
                if record["outcome"] == "REVIEW_REQUIRED":
                    # Fix E: every active valuation officer hears of the new case, except the person who asked.
                    for valuer in active_valuers(conn, c.account.id):
                        notify(conn, valuer, "VALUATION_REVIEW_NEEDED", "RECEIVED", eid)
        except IntegrityError:
            raise HTTPException(status_code=409, detail={"code": "VALUATION_SUPERSEDED",
                                "detail": "another valuation of this asset was just issued; reload and retry"})
        c.audit(conn, "VALUATION_REQUESTED", "evaluation", eid,
                after={"asset_id": str(asset_id), "party_id": str(body.party_id), "outcome": record["outcome"],
                       "review_reason": review_reason, "result_digest": record["result_digest"]})
        idem.record(conn, c.account.id, idempotency_key, "request_valuation", request_digest, eid)
    return _load(conn, eid)


# --- reading -----------------------------------------------------------------------------------

def _rows(conn: Connection, where: str, params: dict):
    return conn.execute(text(f"""
        SELECT e.*, x.asset_code, COALESCE(pe.name_lo, o.legal_name_lo) AS party_name_lo,
               EXISTS (SELECT 1 FROM valuation.evaluation n WHERE n.supersedes_id = e.id) AS superseded
        FROM valuation.evaluation e
        JOIN asset.asset x ON x.id = e.asset_id
        LEFT JOIN customer.person pe ON pe.party_id = e.requesting_party_id
        LEFT JOIN customer.organization o ON o.party_id = e.requesting_party_id
        WHERE {where} ORDER BY e.created_at DESC, e.id LIMIT 100
    """), params).all()


def active_valuers(conn: Connection, except_account: uuid.UUID) -> list[uuid.UUID]:
    """Every valuation officer whose grant is in force, except one account (the person acting)."""
    return conn.execute(text("""SELECT DISTINCT account_id FROM identity_projection.staff_role_grant
        WHERE role = 'valuation_officer' AND status = 'ACTIVE' AND (expires_at IS NULL OR expires_at > now())
          AND account_id <> :me"""), {"me": except_account}).scalars().all()


def _summary(r) -> EvaluationSummary:
    return EvaluationSummary(**{k: r._mapping[k] for k in EvaluationSummary.model_fields})


def _reproduces(r) -> bool:
    """Re-run the engine on the stored inputs: an issued figure must come out identical (FR-VAL-02)."""
    if _digest(r.snapshot) != r.snapshot_digest:
        return False
    if r.outcome != "ISSUED":
        return True
    adjustments = tuple(engine.Adjustment(a["criterion_code"], a["criterion_version"], Decimal(a["rate"]))
                        for a in r.adjustments)
    # A reviewed figure rests on the reviewer's price (bound to their proposal, not a market dataset) and on the
    # building value they entered; an automated figure is land only and was computed with a building value of 0.
    if r.evaluation_type == "PROFESSIONAL_REVIEW":
        basis, building = f"REVIEW:{r.review_proposal_id}", r.building_value
    else:
        basis, building = r.market_digest, Decimal("0")
    again = engine.evaluate(_engine_input(r.eligible_area_sqm, r.reference_unit_price, r.currency, adjustments,
                                          basis, building), r.calculated_at)
    return again.input_digest == r.input_digest and again.result_digest == r.result_digest


def _load(conn: Connection, evaluation_id: uuid.UUID) -> Evaluation:
    r = conn.execute(text("""
        SELECT e.*, x.asset_code, COALESCE(pe.name_lo, o.legal_name_lo) AS party_name_lo,
               EXISTS (SELECT 1 FROM valuation.evaluation n WHERE n.supersedes_id = e.id) AS superseded,
               m.dataset_digest AS market_digest, m.zone_level, m.confidence AS market_confidence, m.as_of,
               m.range_low AS m_low, m.range_high AS m_high, m.eligible_count, m.source_mix, m.ruleset_version AS m_rs,
               COALESCE(v.name_lo, v.name_en, d.name_lo, d.name_en) AS zone_name_lo
        FROM valuation.evaluation e
        JOIN asset.asset x ON x.id = e.asset_id
        LEFT JOIN customer.person pe ON pe.party_id = e.requesting_party_id
        LEFT JOIN customer.organization o ON o.party_id = e.requesting_party_id
        LEFT JOIN valuation.market_dataset m ON m.id = e.market_dataset_id
        LEFT JOIN reference.admin_district d ON d.id = m.district_id
        LEFT JOIN reference.admin_village v ON v.id = m.village_id
        WHERE e.id = :e
    """), {"e": evaluation_id}).one()
    adjustments = []
    for a in r.adjustments or []:
        code, level = a["criterion_code"].split(":", 1)
        adjustments.append(AppliedAdjustment(criterion=code, level=level, version=a["criterion_version"],
                                             rate=Decimal(a["rate"])))
    market = None if r.market_digest is None else MarketUsed(
        zone_level=r.zone_level, zone_name_lo=r.zone_name_lo, confidence=r.market_confidence,
        as_of=r.as_of.isoformat(), reference_unit_price=r.reference_unit_price, range_low=r.m_low,
        range_high=r.m_high, eligible_count=r.eligible_count, source_mix=r.source_mix)
    return Evaluation(
        **_summary(r).model_dump(), asset_code=r.asset_code,
        supersedes_id=r.supersedes_id, eligible_area_sqm=r.eligible_area_sqm,
        reference_unit_price=r.reference_unit_price, criteria=r.criteria, adjustments=adjustments,
        land_baseline=r.land_baseline, adjusted_land_value=r.adjusted_land_value, building_value=r.building_value,
        market=market, limitations=list(r.limitations),
        versions={"model": r.model_version, "criteria_ruleset": r.ruleset_version,
                  "market_ruleset": r.market_ruleset_version, "market_dataset": r.market_digest,
                  "review_proposal": str(r.review_proposal_id) if r.review_proposal_id else None,
                  "snapshot_digest": r.snapshot_digest, "input_digest": r.input_digest, "result_digest": r.result_digest,
                  "calculated_at": r.calculated_at},
        snapshot=r.snapshot, reproducible=_reproduces(r), disclaimer=DISCLAIMER)


def _visible(conn: Connection, c: Caller, evaluation_id: uuid.UUID) -> bool:
    row = conn.execute(text("SELECT asset_id, requesting_party_id FROM valuation.evaluation WHERE id = :e"),
                       {"e": evaluation_id}).first()
    return (row is not None and row.requesting_party_id in my_parties(conn, c.account.id)
            and row.asset_id in related_asset_ids(conn, c.account.id))


@router.get("/assets/{asset_id}/valuations", response_model=list[EvaluationSummary])
def list_valuations(asset_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    if asset_id not in related_asset_ids(conn, c.account.id):
        raise HTTPException(status_code=404, detail="asset not found")
    return [_summary(r) for r in _rows(conn, "e.asset_id = :a AND e.requesting_party_id = ANY(:p)",
                                       {"a": asset_id, "p": my_parties(conn, c.account.id)})]


@router.get("/valuations/{evaluation_id}", response_model=Evaluation,
            responses={404: {"description": "Valuation not found, or not visible to the caller (same answer)"}})
def get_valuation(evaluation_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    if not _visible(conn, c, evaluation_id):
        raise HTTPException(status_code=404, detail="valuation not found")
    return _load(conn, evaluation_id)


@admin_router.get("/valuations", response_model=list[ReviewQueueItem])
def admin_valuations(outcome: Literal["ISSUED", "REVIEW_REQUIRED", "DECLINED"] = "REVIEW_REQUIRED",
                     open_only: bool = True, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    """Review cases still waiting (not yet superseded by a reviewed result or a newer request) by default."""
    _require_valuer(c)
    where = "e.outcome = :o" + (" AND NOT EXISTS (SELECT 1 FROM valuation.evaluation n WHERE n.supersedes_id = e.id)"
                                if open_only else "")
    rows = _rows(conn, where, {"o": outcome})
    # The undecided proposal of each case, if any (one at a time per case, review.py).
    pending = dict(conn.execute(text("""SELECT p.evaluation_id, p.proposed_by_account FROM valuation.review_proposal p
        WHERE p.evaluation_id = ANY(:ids)
          AND NOT EXISTS (SELECT 1 FROM valuation.review_decision d WHERE d.proposal_id = p.id)"""),
        {"ids": [r.id for r in rows]}).all())
    def stage(r):
        if r.outcome != "REVIEW_REQUIRED":
            return None
        maker = pending.get(r.id)
        return "NEEDS_PROPOSAL" if maker is None else "YOUR_PROPOSAL" if maker == c.account.id else "YOUR_DECISION"
    return [ReviewQueueItem(**_summary(r).model_dump(), review_stage=stage(r)) for r in rows]


@admin_router.get("/valuations/{evaluation_id}", response_model=Evaluation,
                  responses={404: {"description": "Valuation not found"}})
def admin_valuation(evaluation_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _require_valuer(c)
    if not conn.execute(text("SELECT 1 FROM valuation.evaluation WHERE id = :e"), {"e": evaluation_id}).first():
        raise HTTPException(status_code=404, detail="valuation not found")
    return _load(conn, evaluation_id)
