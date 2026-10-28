"""Request/response models. Requests forbid unknown fields, so verification levels or
mandate status can never be smuggled into an edit (FR-PRO-03: no self-escalation)."""

from __future__ import annotations

import re
import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

EnterpriseForm = Literal[
    "INDIVIDUAL_ENTERPRISE", "ORDINARY_PARTNERSHIP", "LIMITED_PARTNERSHIP", "LIMITED_COMPANY",
    "SOLE_LIMITED_COMPANY", "PUBLIC_COMPANY", "STATE_ENTERPRISE", "MIXED_ENTERPRISE", "COOPERATIVE",
    "OTHER_REGISTERED_ORGANIZATION",
]
VerificationLevel = Literal["BASIC", "IDENTITY_VERIFIED", "OWNERSHIP_VERIFIED", "ENHANCED_DUE_DILIGENCE"]
MandateRole = Literal["OWNER", "DIRECTOR", "AUTHORIZED_SIGNATORY", "DELEGATE"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


def _tin(value: str | None) -> str | None:
    """TIN: 12 digits (decree structure, RN-0003); separators accepted on input, stored bare."""
    if value is None or value == "":
        return None
    digits = re.sub(r"[\s\-.]", "", value)
    if not re.fullmatch(r"[0-9]{12}", digits):
        raise ValueError("tax_id must be 12 digits")
    return digits


class ConsentIn(Strict):
    document: Literal["TERMS", "PRIVACY"]
    version: str = Field(min_length=1, max_length=64)


class ConsentStatus(BaseModel):
    document: str
    version: str
    accepted: bool


class PersonIn(Strict):
    name_lo: str = Field(min_length=1, max_length=200)
    name_en: str | None = Field(default=None, max_length=200)
    date_of_birth: date | None = None
    nationality: str | None = Field(default=None, pattern=r"^[A-Z]{2}$")
    id_document_type: Literal["LAO_ID_CARD", "FAMILY_BOOK", "PASSPORT", "OTHER"] | None = None
    id_document_ref: str | None = Field(default=None, max_length=64)
    occupation: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=32)
    email: str | None = Field(default=None, max_length=254)

    @field_validator("date_of_birth")
    @classmethod
    def _not_future(cls, v: date | None) -> date | None:
        if v is not None and v > date.today():
            raise ValueError("date_of_birth cannot be in the future")
        return v


class Person(PersonIn):
    model_config = ConfigDict(extra="ignore")
    party_id: uuid.UUID
    verification_level: VerificationLevel


class PointIn(Strict):
    lat: float = Field(ge=13.8, le=22.6)
    lon: float = Field(ge=100.0, le=107.8)


class AddressIn(Strict):
    """Matches the location picker's ConfirmedLocation, plus a free-text line."""
    province_id: uuid.UUID
    district_id: uuid.UUID
    village_id: uuid.UUID | None = None
    village_missing_reason: Literal["NO_VILLAGE_DATA"] | None = None
    address_line: str | None = Field(default=None, max_length=300)
    point: PointIn | None = None
    point_source: Literal["MAP", "GPS"] | None = None


class Address(BaseModel):
    purpose: str
    province: dict
    district: dict
    village: dict | None
    village_missing_reason: str | None
    address_line: str | None
    point: dict | None
    location_source: str


class OrganizationIn(Strict):
    legal_name_lo: str = Field(min_length=1, max_length=300)
    legal_name_en: str | None = Field(default=None, max_length=300)
    enterprise_form: EnterpriseForm
    registration_number: str = Field(min_length=1, max_length=64)
    registration_date: date | None = None
    tax_id: str | None = None
    my_role: MandateRole = "OWNER"

    @field_validator("tax_id")
    @classmethod
    def _check_tin(cls, v: str | None) -> str | None:
        return _tin(v)


class OrganizationPatch(Strict):
    legal_name_lo: str | None = Field(default=None, min_length=1, max_length=300)
    legal_name_en: str | None = Field(default=None, max_length=300)
    enterprise_form: EnterpriseForm | None = None
    registration_number: str | None = Field(default=None, min_length=1, max_length=64)
    registration_date: date | None = None
    tax_id: str | None = None

    @field_validator("tax_id")
    @classmethod
    def _check_tin(cls, v: str | None) -> str | None:
        return _tin(v)


class Mandate(BaseModel):
    id: uuid.UUID
    role: str
    status: str


class OrganizationSummary(BaseModel):
    id: uuid.UUID
    legal_name_lo: str
    legal_name_en: str | None
    enterprise_form: str
    verification_level: str
    my_mandate: Mandate


class Organization(OrganizationSummary):
    registration_number: str
    registration_date: date | None
    tax_id: str | None
    status: str
    registered_address: Address | None


class Representative(BaseModel):
    mandate_id: uuid.UUID
    name_lo: str
    name_en: str | None
    role: str
    status: str
    is_me: bool


class Evidenced(Strict):
    """A decision rests on stored documents, an out-of-band reference, or both — never on nothing."""
    evidence_ref: str | None = Field(default=None, min_length=3, max_length=300)
    evidence_document_ids: list[uuid.UUID] = Field(default_factory=list, max_length=10)
    reason: str = Field(min_length=3, max_length=1000)

    @model_validator(mode="after")
    def _needs_evidence(self) -> "Evidenced":
        if not self.evidence_ref and not self.evidence_document_ids:
            raise ValueError("cite at least one stored document or give an evidence reference")
        if len(set(self.evidence_document_ids)) != len(self.evidence_document_ids):
            raise ValueError("a document is cited twice")
        return self


class MandateDecisionIn(Evidenced):
    decision: Literal["VERIFY", "REJECT", "REVOKE"]


class PendingMandate(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    organization_name_lo: str
    registration_number: str
    organization_verification_level: str
    person_name_lo: str
    role: str
    status: str
    granted_at: datetime
    invited_by_name_lo: str | None


class OrganizationReviewItem(BaseModel):
    id: uuid.UUID
    legal_name_lo: str
    legal_name_en: str | None
    enterprise_form: str
    registration_number: str
    tax_id: str | None
    verification_level: str
    created_at: datetime
    live_mandates: int
    verified_mandates: int


class Decision(BaseModel):
    id: uuid.UUID
    subject_type: str
    subject_id: uuid.UUID
    from_value: str
    to_value: str
    evidence_ref: str
    reason: str
    decided_at: datetime
    document_ids: list[uuid.UUID] = []


class VerificationLevelIn(Evidenced):
    level: VerificationLevel
