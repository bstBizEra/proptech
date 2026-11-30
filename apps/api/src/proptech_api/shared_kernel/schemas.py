"""Request/response models. Requests forbid unknown fields, so verification levels or
mandate status can never be smuggled into an edit (FR-PRO-03: no self-escalation)."""

from __future__ import annotations

import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

VerificationLevel = Literal["BASIC", "IDENTITY_VERIFIED", "OWNERSHIP_VERIFIED", "ENHANCED_DUE_DILIGENCE"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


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
