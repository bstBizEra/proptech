"""Company Profile request/response models. Requests forbid unknown fields, so verification levels or
mandate status can never be smuggled into an edit (FR-PRO-03: no self-escalation)."""

from __future__ import annotations

import re
import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from proptech_api.shared_kernel.schemas import Address as Address
from proptech_api.shared_kernel.schemas import AddressIn as AddressIn
from proptech_api.shared_kernel.schemas import Evidenced as Evidenced
from proptech_api.shared_kernel.schemas import Strict as Strict
from proptech_api.shared_kernel.schemas import VerificationLevel as VerificationLevel

EnterpriseForm = Literal[
    "INDIVIDUAL_ENTERPRISE", "ORDINARY_PARTNERSHIP", "LIMITED_PARTNERSHIP", "LIMITED_COMPANY",
    "SOLE_LIMITED_COMPANY", "PUBLIC_COMPANY", "STATE_ENTERPRISE", "MIXED_ENTERPRISE", "COOPERATIVE",
    "OTHER_REGISTERED_ORGANIZATION",
]

MandateRole = Literal["OWNER", "DIRECTOR", "AUTHORIZED_SIGNATORY", "DELEGATE"]


def _tin(value: str | None) -> str | None:
    """TIN: 12 digits (decree structure, RN-0003); separators accepted on input, stored bare."""
    if value is None or value == "":
        return None
    digits = re.sub(r"[\s\-.]", "", value)
    if not re.fullmatch(r"[0-9]{12}", digits):
        raise ValueError("tax_id must be 12 digits")
    return digits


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
    expected_level: VerificationLevel   # the level the reviewer saw (WP-0121, API audit BA-04)
