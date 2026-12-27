"""User Profile request/response models."""

from __future__ import annotations

import re
import uuid
from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from proptech_api.shared_kernel.schemas import Address as Address
from proptech_api.shared_kernel.schemas import AddressIn as AddressIn
from proptech_api.shared_kernel.schemas import Strict as Strict
from proptech_api.shared_kernel.schemas import VerificationLevel as VerificationLevel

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

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        # WP-0143: only what the person sends is checked; Person (read back) inherits this,
        # and a number stored before the rule must still load.
        if v is None or cls is not PersonIn:
            return v
        v = v.strip()
        digits = sum(ch.isdigit() for ch in v)
        if not v:
            return None
        if not re.fullmatch(r"\+?[0-9 ()-]+", v) or not 6 <= digits <= 15:
            raise ValueError("phone must be 6 to 15 digits, with optional +, spaces, dashes or brackets")
        return v


class Person(PersonIn):
    model_config = ConfigDict(extra="ignore")
    party_id: uuid.UUID
    verification_level: VerificationLevel
