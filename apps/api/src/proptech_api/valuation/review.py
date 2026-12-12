"""Professional review of valuations that need a person (WP-0022; reviewers hold the valuation_officer role, WP-0028).

A REVIEW_REQUIRED evaluation (no automated figure: too little evidence, adjustments outside the
guard band, or buildings without the EF-11 cost table) is worked maker-checker:

1. A reviewer PROPOSES — either to ISSUE (land price per m² with its range, the six site criteria
   as they confirm them, a building value while no cost table exists, a confidence, and at least
   one cited scan-clean document) or to DECLINE (a reason code: the customer is told why).
2. A different reviewer APPROVES or RETURNS it, once. Neither may be related to the asset or to
   the requesting party.
3. An approval issues a NEW evaluation (PROFESSIONAL_REVIEW, ISSUED or DECLINED) that supersedes
   the case; the engine computes the figure from the proposal, so it reproduces like any other.

A reviewer's figure is still indicative — not a certified appraisal — and says so.
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import Connection, text
from sqlalchemy.exc import IntegrityError

from proptech_api.asset.admin import _admin_parties, _conflicted_assets
from proptech_api.asset.buildings import COLUMNS as BUILDING_COLUMNS, Building
from proptech_api.identity.access import Caller, _require_valuer, caller, transaction
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.evidence.citations import scoped_documents
from proptech_api.notifications.outbox import notify
from proptech_api.reference.db import get_connection
from proptech_api.valuation.router import (
    USER_CRITERIA, _engine_input, _new_evaluation_no, active_valuers,
)
from proptech_api.valuation_engine import criteria as crit
from proptech_api.valuation_engine import engine

router = APIRouter(prefix="/api/v1/admin", tags=["admin-valuation"])

DeclineReason = Literal["SITE_INSPECTION_NEEDED", "INSUFFICIENT_INFORMATION", "OUTSIDE_SCOPE", "TITLE_CONCERN"]
Money = Field(default=None, gt=0, le=Decimal("1000000000000"), decimal_places=4)


class ProposalIn(Strict):
    kind: Literal["ISSUE", "DECLINE"]
    reason: str = Field(min_length=3, max_length=2000)
    evidence_document_ids: list[uuid.UUID] = Field(default_factory=list, max_length=10)
    criteria: dict[str, str] | None = None
    reference_unit_price: Decimal | None = Money
    range_low_unit_price: Decimal | None = Money
    range_high_unit_price: Decimal | None = Money
    building_value: Decimal | None = Field(default=None, ge=0, le=Decimal("100000000000000"), decimal_places=4)
    confidence: Literal["HIGH", "MEDIUM", "LOW"] | None = None
    decline_reason: DeclineReason | None = None

    @model_validator(mode="after")
    def _shape(self) -> "ProposalIn":
        if self.kind == "DECLINE":
            if self.decline_reason is None or any(v is not None for v in (
                    self.criteria, self.reference_unit_price, self.range_low_unit_price, self.range_high_unit_price,
                    self.building_value, self.confidence)):
                raise ValueError("a decline gives its reason code and no figures")
            return self
        if self.decline_reason is not None or None in (self.criteria, self.reference_unit_price, self.range_low_unit_price,
                                                       self.range_high_unit_price, self.building_value, self.confidence):
            raise ValueError("an issue proposal gives criteria, price, range, building value and confidence")
        if not self.range_low_unit_price <= self.reference_unit_price <= self.range_high_unit_price:  # type: ignore[operator]
            raise ValueError("the range must contain the price")
        if set(self.criteria) != set(USER_CRITERIA):  # type: ignore[arg-type]
            raise ValueError(f"confirm every criterion: {', '.join(USER_CRITERIA)}")
        for code, level in self.criteria.items():  # type: ignore[union-attr]
            if level not in crit.CRITERIA[code]:
                raise ValueError(f"unknown level {level!r} for {code}")
        return self


class DecisionIn(Strict):
    decision: Literal["APPROVE", "RETURN"]
    reason: str = Field(min_length=3, max_length=2000)


class Preview(BaseModel):
    indicative_value: Decimal
    range_low_value: Decimal
    range_high_value: Decimal
    combined_factor: Decimal
    guard_band_overridden: bool


class Proposal(BaseModel):
    id: uuid.UUID
    kind: str
    reason: str
    criteria: dict[str, str] | None
    reference_unit_price: Decimal | None
    range_low_unit_price: Decimal | None
    range_high_unit_price: Decimal | None
    building_value: Decimal | None
    confidence: str | None
    decline_reason: str | None
    cited_document_ids: list[uuid.UUID]
    proposed_at: datetime
    proposed_by_me: bool
    preview: Preview | None
    decision: str | None
    decision_reason: str | None
    decided_at: datetime | None
    resulting_evaluation_id: uuid.UUID | None


class ReviewCase(BaseModel):
    evaluation_id: uuid.UUID
    open: bool
    asset_type: str
    pending_proposal_id: uuid.UUID | None
    proposals: list[Proposal]
    criteria: dict[str, list[str]]           # what a reviewer confirms: code → levels (same catalog as customers)
    buildings: list[Building] = []           # the asset's current buildings, to judge a building value (WP-0137)


# --- the figure a proposal would issue --------------------------------------------------------

def _adjustments(selections: dict[str, str]) -> tuple[tuple[engine.Adjustment, ...], Decimal]:
    """The catalog's rates for the confirmed levels — without the automated guard band: a reviewer may exceed it."""
    out, factor = [], Decimal("1")
    for code, levels in crit.CRITERIA.items():
        if code in selections:
            rate = levels[selections[code]]
            factor *= Decimal("1") + rate
            out.append(engine.Adjustment(f"{code}:{selections[code]}", crit.CRITERION_VERSION, rate))
    return tuple(out), factor


def _figures(case, p, calculated_at: str):
    selections = dict(p.criteria)
    if "POI_PROXIMITY" in case.criteria:                      # derived from map data, never re-declared
        selections["POI_PROXIMITY"] = case.criteria["POI_PROXIMITY"]
    adjustments, factor = _adjustments(selections)
    basis = f"REVIEW:{p.id}"
    run = lambda price: engine.evaluate(_engine_input(case.eligible_area_sqm, price, case.currency, adjustments,  # noqa: E731
                                                      basis, p.building_value), calculated_at)
    return selections, adjustments, factor, run(p.reference_unit_price), run(p.range_low_unit_price), \
        run(p.range_high_unit_price)


def _case(conn: Connection, evaluation_id: uuid.UUID, lock: bool = False):
    row = conn.execute(text(f"""
        SELECT e.*, x.asset_type, EXISTS (SELECT 1 FROM valuation.evaluation n WHERE n.supersedes_id = e.id) AS superseded
        FROM valuation.evaluation e JOIN asset.asset x ON x.id = e.asset_id WHERE e.id = :e
        {"FOR UPDATE OF e" if lock else ""}
    """), {"e": evaluation_id}).first()
    if row is None:
        raise HTTPException(status_code=404, detail="valuation not found")
    return row


def _is_open(case) -> bool:
    return case.outcome == "REVIEW_REQUIRED" and not case.superseded


def _require_independent(conn: Connection, c: Caller, case) -> None:
    if case.asset_id in _conflicted_assets(conn, c) or case.requesting_party_id in _admin_parties(conn, c):
        raise HTTPException(status_code=403, detail={"code": "RELATED_TO_ASSET",
                            "detail": "you cannot decide on a valuation of an asset you or your company are related to"})


def _pending(conn: Connection, evaluation_id: uuid.UUID):
    return conn.execute(text("""
        SELECT p.* FROM valuation.review_proposal p
        WHERE p.evaluation_id = :e AND NOT EXISTS (SELECT 1 FROM valuation.review_decision d WHERE d.proposal_id = p.id)
    """), {"e": evaluation_id}).first()


@router.get("/valuations/{evaluation_id}/review", response_model=ReviewCase,
            responses={404: {"description": "Valuation not found"}})
def review_case(evaluation_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _require_valuer(c)
    case = _case(conn, evaluation_id)
    rows = conn.execute(text("""
        SELECT p.*, d.decision, d.reason AS decision_reason, d.decided_at, d.resulting_evaluation_id
        FROM valuation.review_proposal p LEFT JOIN valuation.review_decision d ON d.proposal_id = p.id
        WHERE p.evaluation_id = :e ORDER BY p.proposed_at, p.id
    """), {"e": evaluation_id}).all()
    proposals = []
    for p in rows:
        preview = None
        if p.kind == "ISSUE":
            _, _, factor, main, low, high = _figures(case, p, "preview")
            preview = Preview(indicative_value=main.indicative_asset_value, range_low_value=low.indicative_asset_value,
                              range_high_value=high.indicative_asset_value, combined_factor=factor,
                              guard_band_overridden=not crit.MIN_COMBINED_FACTOR <= factor <= crit.MAX_COMBINED_FACTOR)
        proposals.append(Proposal(**{k: v for k, v in p._mapping.items() if k in Proposal.model_fields},
                                  proposed_by_me=p.proposed_by_account == c.account.id, preview=preview))
    pending = next((p.id for p in proposals if p.decision is None), None)
    return ReviewCase(evaluation_id=evaluation_id, open=_is_open(case), asset_type=case.asset_type,
                      pending_proposal_id=pending, proposals=proposals,
                      criteria={k: list(crit.CRITERIA[k]) for k in USER_CRITERIA},
                      buildings=[Building(**b._mapping) for b in conn.execute(text(f"""SELECT {BUILDING_COLUMNS} FROM asset.building
                          WHERE asset_id = :a AND status = 'ACTIVE' ORDER BY created_at, id"""), {"a": case.asset_id})])


@router.post("/valuations/{evaluation_id}/proposals", response_model=ReviewCase, status_code=201)
def propose(evaluation_id: uuid.UUID, body: ProposalIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _require_valuer(c)
    with transaction(conn):
        case = _case(conn, evaluation_id, lock=True)            # one proposal at a time per case
        if not _is_open(case):
            raise HTTPException(status_code=409, detail={"code": "CASE_CLOSED",
                                "detail": "this valuation is not waiting for review"})
        _require_independent(conn, c, case)
        if _pending(conn, evaluation_id) is not None:
            raise HTTPException(status_code=409, detail={"code": "PROPOSAL_PENDING",
                                "detail": "another proposal is waiting for a decision"})
        if body.kind == "ISSUE":
            if not body.evidence_document_ids:
                raise HTTPException(status_code=422, detail={"code": "REVIEW_NEEDS_DOCUMENT",
                                    "detail": "cite the worksheet, comparables or site photos behind the figure"})
            has_building = case.asset_type != "LAND"
            if has_building != (body.building_value > 0):     # type: ignore[operator]
                raise HTTPException(status_code=422, detail={"code": "BUILDING_VALUE_MISMATCH",
                                    "detail": "give a building value exactly when the asset has buildings"})
        usable = {d.id for d in scoped_documents(conn, "EVALUATION", evaluation_id) if d.scan_status == "CLEAN"}
        if any(d not in usable for d in body.evidence_document_ids):
            raise HTTPException(status_code=422, detail={"code": "DOCUMENT_NOT_CITABLE",
                                "detail": "cited documents must belong to this valuation, its asset or its deed, and be scan-clean"})
        pid = conn.execute(text("""
            INSERT INTO valuation.review_proposal (evaluation_id, kind, criteria, reference_unit_price, range_low_unit_price,
                range_high_unit_price, building_value, confidence, decline_reason, reason, cited_document_ids,
                proposed_by_account)
            VALUES (:e, :kind, CAST(:crit AS jsonb), :ref, :lo, :hi, :bv, :conf, :dr, :reason, :docs, :a) RETURNING id
        """), {"e": evaluation_id, "kind": body.kind, "crit": json.dumps(body.criteria) if body.criteria else None,
               "ref": body.reference_unit_price, "lo": body.range_low_unit_price, "hi": body.range_high_unit_price,
               "bv": body.building_value, "conf": body.confidence, "dr": body.decline_reason, "reason": body.reason,
               "docs": body.evidence_document_ids, "a": c.account.id}).scalar_one()
        c.audit(conn, "VALUATION_REVIEW_PROPOSED", "review_proposal", pid,
                after={"evaluation_id": str(evaluation_id), **body.model_dump(mode="json")})
        for valuer in active_valuers(conn, c.account.id):     # WP-0139: a second officer must decide it
            notify(conn, valuer, "VALUATION_PROPOSED", "RECEIVED", pid)
    return review_case(evaluation_id, c, conn)


@router.post("/valuation-proposals/{proposal_id}/decision", response_model=ReviewCase)
def decide(proposal_id: uuid.UUID, body: DecisionIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _require_valuer(c)
    with transaction(conn):
        p = conn.execute(text("SELECT * FROM valuation.review_proposal WHERE id = :p"), {"p": proposal_id}).first()
        if p is None:
            raise HTTPException(status_code=404, detail="proposal not found")
        case = _case(conn, p.evaluation_id, lock=True)
        if conn.execute(text("SELECT 1 FROM valuation.review_decision WHERE proposal_id = :p"), {"p": proposal_id}).first():
            raise HTTPException(status_code=409, detail={"code": "ALREADY_DECIDED", "detail": "this proposal was already decided"})
        if p.proposed_by_account == c.account.id:
            raise HTTPException(status_code=403, detail={"code": "MAKER_CHECKER",
                                                         "detail": "another reviewer must decide your proposal"})
        _require_independent(conn, c, case)
        resulting = None
        if body.decision == "APPROVE":
            if not _is_open(case):
                raise HTTPException(status_code=409, detail={"code": "CASE_CLOSED",
                                    "detail": "this valuation is no longer waiting for review"})
            resulting = _issue(conn, case, p)
        conn.execute(text("""
            INSERT INTO valuation.review_decision (proposal_id, proposed_by_account, decision, reason, decided_by_account,
                resulting_evaluation_id)
            VALUES (:p, :maker, :d, :r, :a, :res)
        """), {"p": proposal_id, "maker": p.proposed_by_account, "d": body.decision, "r": body.reason, "a": c.account.id,
               "res": resulting})
        if resulting is not None:          # a RETURN goes back to reviewers; the customer hears only the result
            outcome = "DECLINED" if p.kind == "DECLINE" else "ISSUED"
            notify(conn, case.requested_by_account, "VALUATION_REVIEWED", outcome, case.id, "EVALUATION", resulting)
        c.audit(conn, "VALUATION_REVIEW_DECIDED", "review_proposal", proposal_id,
                after={"decision": body.decision, "resulting_evaluation_id": str(resulting) if resulting else None},
                reason=body.reason)
    return review_case(p.evaluation_id, c, conn)            # an approval names its resulting evaluation


def _issue(conn: Connection, case, p) -> uuid.UUID:
    """The approved proposal becomes a new, immutable evaluation that supersedes the review case."""
    calculated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    record = {"no": _new_evaluation_no(conn), "a": case.asset_id, "p": case.requesting_party_id,
              "acct": case.requested_by_account, "sup": case.id, "snap": json.dumps(case.snapshot, sort_keys=True),
              "sd": case.snapshot_digest, "ds": case.market_dataset_id, "mv": engine.MODEL_VERSION,
              "rs": crit.CRITERIA_RULESET_VERSION, "mrs": case.market_ruleset_version, "cur": case.currency,
              "area": case.eligible_area_sqm, "prop": p.id, "at": calculated_at}
    if p.kind == "DECLINE":
        record.update(outcome="DECLINED", reason=p.decline_reason, crit=json.dumps(case.criteria, sort_keys=True),
                      lim=["PROFESSIONAL_REVIEW_NOT_CERTIFICATION"], ref=None, adj=None, conf=None,
                      land_baseline=None, adjusted_land_value=None, building_value=None, indicative_value=None,
                      range_low_value=None, range_high_value=None, input_digest=None, result_digest=None)
    else:
        selections, adjustments, factor, main, low, high = _figures(case, p, calculated_at)
        limitations = {"PROFESSIONAL_REVIEW_NOT_CERTIFICATION", "REVIEWER_PRICE", "NO_SITE_INSPECTION",
                       "PROPOSED_METHOD_PARAMETERS"}
        limitations.add("BUILDING_VALUE_BY_REVIEWER" if p.building_value > 0 else "LAND_ONLY")
        if not crit.MIN_COMBINED_FACTOR <= factor <= crit.MAX_COMBINED_FACTOR:
            limitations.add("GUARD_BAND_OVERRIDDEN")
        record.update(outcome="ISSUED", reason=None, crit=json.dumps(selections, sort_keys=True), lim=sorted(limitations),
                      ref=p.reference_unit_price, conf=p.confidence,
                      adj=json.dumps([{"criterion_code": x.criterion_code, "criterion_version": x.criterion_version,
                                       "rate": str(x.rate)} for x in adjustments]),
                      land_baseline=main.land_baseline, adjusted_land_value=main.adjusted_land_value,
                      building_value=p.building_value, indicative_value=main.indicative_asset_value,
                      range_low_value=low.indicative_asset_value, range_high_value=high.indicative_asset_value,
                      input_digest=main.input_digest, result_digest=main.result_digest)
    try:
        with transaction(conn):
            return conn.execute(text("""
                INSERT INTO valuation.evaluation (evaluation_no, asset_id, requesting_party_id, requested_by_account,
                    evaluation_type, outcome, review_reason, supersedes_id, snapshot, snapshot_digest, criteria, limitations,
                    market_dataset_id, model_version, ruleset_version, market_ruleset_version, currency, eligible_area_sqm,
                    reference_unit_price, adjustments, land_baseline, adjusted_land_value, building_value, indicative_value,
                    range_low_value, range_high_value, confidence, input_digest, result_digest, calculated_at,
                    review_proposal_id)
                VALUES (:no, :a, :p, :acct, 'PROFESSIONAL_REVIEW', :outcome, :reason, :sup, CAST(:snap AS jsonb), :sd,
                    CAST(:crit AS jsonb), :lim, :ds, :mv, :rs, :mrs, :cur, :area, :ref, CAST(:adj AS jsonb), :land_baseline,
                    :adjusted_land_value, :building_value, :indicative_value, :range_low_value, :range_high_value, :conf,
                    :input_digest, :result_digest, :at, :prop)
                RETURNING id
            """), record).scalar_one()
    except IntegrityError:
        raise HTTPException(status_code=409, detail={"code": "VALUATION_SUPERSEDED",
                                                     "detail": "this valuation was just superseded; reload"})
