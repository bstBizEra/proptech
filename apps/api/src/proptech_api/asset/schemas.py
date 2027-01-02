"""Asset and land-title capture models (FR-AST, FR-TTL; deed Sections 01–08 per DB design §32)."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from proptech_api.shared_kernel.schemas import AddressIn, Strict

AssetRole = Literal["OWNER", "CO_OWNER", "SPOUSE", "AUTHORIZED_REPRESENTATIVE", "BENEFICIAL_OWNER", "BORROWER",
                    "VALUATION_REQUESTER", "PROPERTY_MANAGER"]
AssetType = Literal["LAND", "LAND_AND_BUILDING", "CONDO"]
RightType = Literal["SOLE", "JOINT", "CO_OWNERSHIP", "HOUSEHOLD", "COMPANY", "STATE", "COLLECTIVE", "CUSTOMARY",
                    "LEASEHOLD", "OTHER"]
AcquisitionMethod = Literal["PURCHASE", "INHERITANCE", "GIFT", "STATE_ALLOCATION", "LAND_CONVERSION", "EXCHANGE",
                            "COURT_DECISION", "MARRIAGE_PROPERTY", "CUSTOMARY_RECOGNITION", "OTHER"]
Domain = Literal["TITLE_IDENTITY", "LOCATION", "ISSUE_AUTHORITY", "TITLEHOLDER", "SPOUSE_CO_OWNERS", "RIGHTS",
                 "PARCEL_REGISTRY", "SURVEY", "CERTIFICATION"]
DOMAINS: tuple[str, ...] = Domain.__args__  # type: ignore[attr-defined]
OWNERSHIP_ROLES = {"OWNER", "CO_OWNER", "BENEFICIAL_OWNER"}

Text = Field(default=None, max_length=300)
Short = Field(default=None, max_length=64)


class TitleholderIn(Strict):
    """A person or organization named on the deed, exactly as printed (INV-LTD-08)."""
    name_lo: str = Field(min_length=1, max_length=300)
    name_en: str | None = Text
    share_pct: Decimal | None = Field(default=None, gt=0, le=100, decimal_places=4)  # None = not stated (INV-LTD-10)
    is_registrant: bool = False  # this named person/organization is the one registering the asset


class OtherPartyIn(TitleholderIn):
    role: Literal["CO_OWNER", "SPOUSE"]

    @model_validator(mode="after")
    def _spouse_has_no_share(self) -> "OtherPartyIn":
        if self.role == "SPOUSE" and self.share_pct is not None:
            raise ValueError("a spouse named on a deed has no ownership share (INV-LTD-05)")
        return self


class TitleIn(Strict):
    ltd_number: str = Field(min_length=15, max_length=25)
    # Section 01 — location & administrative (province/district/village come from the asset location)
    barcode: str | None = Field(default=None, max_length=200)
    cadastral_ref: str | None = Short
    # Section 02 — issue & authority (printed names are kept as printed)
    issue_number: str | None = Short
    issue_revision: int | None = Field(default=None, ge=0, le=999)
    issue_date: date | None = None
    issue_place_lo: str | None = Text
    authority_name_lo: str | None = Text
    department_name_lo: str | None = Text
    office_name_lo: str | None = Text
    # Section 03 — primary titleholder; Section 04 — spouse / co-owners
    titleholder: TitleholderIn
    others: list[OtherPartyIn] = Field(default_factory=list, max_length=10)
    # Section 05 — acquisition & rights
    right_type: RightType
    acquisition_method: AcquisitionMethod | None = None
    acquired_on: date | None = None
    term_end: date | None = None
    # Section 06 — parcel registry
    registration_book_no: str | None = Short
    sheet_no: str | None = Short
    land_map_no: str | None = Short
    plot_no: str | None = Short
    land_type_printed_lo: str | None = Text
    deed_area_sqm: Decimal = Field(gt=0, le=Decimal("100000000"), decimal_places=4)
    # Section 07 — survey map & boundaries
    survey_area_sqm: Decimal | None = Field(default=None, gt=0, le=Decimal("100000000"), decimal_places=4)
    map_scale_denominator: int | None = Field(default=None, gt=0, le=1_000_000)
    boundary_description_lo: str | None = Field(default=None, max_length=1000)
    # Section 08 — certification
    certification_date: date | None = None
    certifying_officer_name_lo: str | None = Text

    @field_validator("issue_date", "certification_date", "acquired_on")
    @classmethod
    def _not_future(cls, v: date | None) -> date | None:
        if v is not None and v > date.today():
            raise ValueError("a deed date cannot be in the future")
        return v

    @model_validator(mode="after")
    def _deed_rules(self) -> "TitleIn":
        shares = [p.share_pct for p in [self.titleholder, *self.others] if p.share_pct is not None]
        if sum(shares, Decimal(0)) > 100:
            raise ValueError("ownership shares on a deed cannot total more than 100% (INV-LTD-10)")
        if self.right_type == "LEASEHOLD" and self.term_end is None:
            raise ValueError("a leasehold right needs its term end date")
        if sum(1 for p in [self.titleholder, *self.others] if p.is_registrant) > 1:
            raise ValueError("only one named party can be the registrant")
        return self


SourceUrl = Field(default=None, max_length=500, pattern=r"^https?://\S+$")  # e.g. the Facebook / TikTok post
SourceNote = Field(default=None, max_length=1000)                          # group name, date seen, contact said…
AskingPrice = Field(default=None, gt=0, le=Decimal("1000000000000"), decimal_places=2)  # the post's total asking price (WP-0149)
Currency = Literal["LAK", "USD", "THB"]


class AssetIn(Strict):
    holder_party_id: uuid.UUID          # me, or a company I represent with a VERIFIED mandate
    my_role: AssetRole
    asset_type: AssetType
    nickname: str | None = Field(default=None, max_length=120)
    location: AddressIn
    title: TitleIn | None = None        # None = manual onboarding; the deed can be added later
    source_url: str | None = SourceUrl
    source_note: str | None = SourceNote
    asking_price: Decimal | None = AskingPrice
    asking_currency: Currency | None = None   # None: LAK on a new asset, unchanged on an edit


class AssetUpdate(Strict):
    """Edit what describes the asset. The deed has its own endpoint; location changes go through review."""
    asset_type: AssetType
    nickname: str | None = Field(default=None, max_length=120)
    source_url: str | None = SourceUrl
    source_note: str | None = SourceNote
    asking_price: Decimal | None = AskingPrice
    asking_currency: Currency | None = None   # None: LAK on a new asset, unchanged on an edit


RoadAccess = Literal["PAVED_MAIN_ROAD", "PAVED_SECONDARY", "UNPAVED", "FOOTPATH_ONLY", "NO_LEGAL_ACCESS"]
LandUse = Literal["RESIDENTIAL", "COMMERCIAL", "MIXED_USE", "AGRICULTURAL", "INDUSTRIAL", "VACANT"]
YesNo = Literal["YES", "NO"]
SITE_FACTS = ("frontage_m", "depth_m", "road_access", "road_width_m", "utility_electricity", "utility_water",
              "utility_drainage", "utility_internet", "land_use", "corner_plot", "land_level", "flood_exposure", "plot_shape")


class SiteFacts(Strict):
    """WP-0062: the owner's record of the plot. Every field may be null, and null means unknown (never 0 or NO)."""
    frontage_m: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    depth_m: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    road_access: RoadAccess | None = None
    road_width_m: Decimal | None = Field(default=None, gt=0, max_digits=6, decimal_places=2)
    utility_electricity: YesNo | None = None
    utility_water: YesNo | None = None
    utility_drainage: YesNo | None = None
    utility_internet: YesNo | None = None
    land_use: LandUse | None = None
    # WP-0154: the other valuation answers, with the valuation's own levels.
    corner_plot: YesNo | None = None
    land_level: Literal["ABOVE_ROAD", "LEVEL_WITH_ROAD", "BELOW_ROAD_UP_TO_1M", "BELOW_ROAD_OVER_1M"] | None = None
    flood_exposure: Literal["NONE_KNOWN", "OCCASIONAL", "FREQUENT"] | None = None
    plot_shape: Literal["REGULAR", "IRREGULAR"] | None = None


class AssetLifecycleIn(Strict):
    """WP-0062: why the asset is archived or restored; kept in the audit record."""
    reason: str = Field(min_length=1, max_length=500)


class Relationship(BaseModel):
    id: uuid.UUID
    party_id: uuid.UUID
    party_name_lo: str
    role: str
    status: str


class AssetSummary(BaseModel):
    id: uuid.UUID
    asset_code: str
    asset_type: str
    nickname: str | None
    onboarding_source: str
    ltd_display: str | None
    deed_area_sqm: Decimal | None
    province: dict
    district: dict
    village: dict | None
    my_relationships: list[Relationship]
    created_at: datetime
    source_url: str | None = None
    source_note: str | None = None
    asking_price: Decimal | None = None
    asking_currency: str = "LAK"
    status: str = "ACTIVE"
    pledged: bool = Field(default=False, description="Its owner recorded a loan this property secures")
    # WP-0167: what the record's checklist reads, so a list can say each property's next step without more requests.
    point: dict | None
    site_facts: SiteFacts
    deed_files: int = Field(description="Files attached to its current deed")
    latest_valuation: str | None = Field(description="Outcome of the newest valuation my parties asked for")


class TitleParty(BaseModel):
    role: str
    name_lo: str
    name_en: str | None
    share_pct: Decimal | None
    is_registrant: bool


class Title(BaseModel):
    id: uuid.UUID
    ltd_number: str
    ltd_display: str
    record_status: str
    barcode: str | None
    cadastral_ref: str | None
    issue_number: str | None
    issue_revision: int | None
    issue_date: date | None
    issue_place_lo: str | None
    authority_name_lo: str | None
    department_name_lo: str | None
    office_name_lo: str | None
    parties: list[TitleParty]
    right_type: str
    acquisition_method: str | None
    acquired_on: date | None
    term_end: date | None
    registration_book_no: str | None
    sheet_no: str | None
    land_map_no: str | None
    plot_no: str | None
    land_type_printed_lo: str | None
    deed_area_sqm: Decimal | None
    survey_area_sqm: Decimal | None
    map_scale_denominator: int | None
    boundary_description_lo: str | None
    certification_date: date | None
    certifying_officer_name_lo: str | None
    verification: dict[str, str]
    consistency_warnings: list[str]


class AssetDetail(AssetSummary):
    location_source: str
    village_missing_reason: str | None
    record_version: int
    relationships: list[Relationship]
    title: Title | None


class DuplicateFlag(BaseModel):
    matched_title_id: uuid.UUID
    matched_ltd_display: str
    matched_asset_codes: list[str]
    match_class: str
    matched_on: list[str]


class AdminTitle(Title):
    duplicates: list[DuplicateFlag]
    asset_codes: list[str]


class AssetClaim(BaseModel):
    id: uuid.UUID
    asset_id: uuid.UUID
    asset_code: str
    asset_type: str
    origin: str
    party_id: uuid.UUID
    party_name_lo: str
    role: str
    status: str
    created_at: datetime
    title_id: uuid.UUID | None
    ltd_display: str | None
    titleholder_name_lo: str | None
    worst_duplicate: str | None
    consistency_warnings: list[str]


class FieldVerificationIn(Strict):
    domain: Domain
    status: Literal["VERIFIED", "REJECTED", "REVIEW_REQUIRED"]
    # The status the reviewer saw (WP-0121, API audit BA-04): a decision on a screen another reviewer has since
    # changed is refused instead of silently overwriting theirs.
    expected_status: Literal["UNVERIFIED", "EXTRACTED", "REVIEW_REQUIRED", "VERIFIED", "REJECTED", "SUPERSEDED"]
    evidence_ref: str | None = Field(default=None, min_length=3, max_length=300)
    evidence_document_ids: list[uuid.UUID] = Field(default_factory=list, max_length=10)
    reason: str = Field(min_length=3, max_length=1000)

    @model_validator(mode="after")
    def _needs_evidence(self) -> "FieldVerificationIn":
        if not self.evidence_ref and not self.evidence_document_ids:
            raise ValueError("cite at least one stored document or give an evidence reference")
        return self
