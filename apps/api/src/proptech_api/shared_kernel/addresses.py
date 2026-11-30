"""Party addresses, shared by the personal profile (RESIDENTIAL) and the company profile (REGISTERED)."""

from __future__ import annotations

import json
import uuid
from typing import TYPE_CHECKING

from fastapi import HTTPException
from sqlalchemy import Connection, text
from sqlalchemy.exc import IntegrityError

from proptech_api.shared_kernel import schemas as s

if TYPE_CHECKING:
    from proptech_api.identity.access import Caller


def _set_address(conn: Connection, c: Caller, party_id: uuid.UUID, purpose: str, body: s.AddressIn) -> None:
    if (body.village_id is None) != (body.village_missing_reason is not None):
        raise HTTPException(status_code=422, detail="give a village, or village_missing_reason when none exists")
    if (body.point is None) != (body.point_source is None):
        raise HTTPException(status_code=422, detail="point and point_source go together")
    if body.village_missing_reason and conn.execute(text("""
            SELECT 1 FROM reference.admin_village WHERE district_id = :d AND valid_to IS NULL LIMIT 1
        """), {"d": body.district_id}).first():
        raise HTTPException(status_code=422, detail="this district has village data: choose a village")
    previous = conn.execute(text("""
        UPDATE customer.address SET valid_to = now()
        WHERE party_id = :p AND purpose = :purpose AND valid_to IS NULL RETURNING id
    """), {"p": party_id, "purpose": purpose}).scalar()
    try:
        with conn.begin_nested():
            new_id = conn.execute(text("""
                INSERT INTO customer.address (party_id, purpose, province_id, district_id, village_id,
                    village_missing_reason, address_line, location, location_source)
                VALUES (:p, :purpose, :prov, :dist, :vil, :vmr, :line,
                        CASE WHEN CAST(:lon AS float8) IS NULL THEN NULL
                             ELSE ST_SetSRID(ST_MakePoint(:lon, :lat), 4326) END, :src)
                RETURNING id
            """), {"p": party_id, "purpose": purpose, "prov": body.province_id, "dist": body.district_id,
                   "vil": body.village_id, "vmr": body.village_missing_reason, "line": body.address_line,
                   "lon": body.point.lon if body.point else None, "lat": body.point.lat if body.point else None,
                   "src": body.point_source or "DROPDOWN"}).scalar()
    except IntegrityError as exc:
        # Composite FKs reject a district outside its province or a village outside its district.
        raise HTTPException(status_code=422, detail="province, district and village do not match") from exc
    c.audit(conn, "ADDRESS_SET", "party", party_id, before={"address_id": str(previous)} if previous else None,
            after={"address_id": str(new_id), "purpose": purpose, **json.loads(body.model_dump_json())})


def _load_address(conn: Connection, party_id: uuid.UUID, purpose: str) -> s.Address | None:
    row = conn.execute(text("""
        SELECT a.purpose, a.address_line, a.village_missing_reason, a.location_source,
               ST_Y(a.location) AS lat, ST_X(a.location) AS lon,
               p.id AS p_id, p.name_lo AS p_lo, p.name_en AS p_en,
               d.id AS d_id, d.name_lo AS d_lo, d.name_en AS d_en,
               v.id AS v_id, v.name_lo AS v_lo, v.name_en AS v_en
        FROM customer.address a
        JOIN reference.admin_province p ON p.id = a.province_id
        JOIN reference.admin_district d ON d.id = a.district_id
        LEFT JOIN reference.admin_village v ON v.id = a.village_id
        WHERE a.party_id = :p AND a.purpose = :purpose AND a.valid_to IS NULL
    """), {"p": party_id, "purpose": purpose}).first()
    if row is None:
        return None
    unit = lambda i, lo, en: {"id": str(i), "name_lo": lo, "name_en": en}  # noqa: E731
    return s.Address(
        purpose=row.purpose, address_line=row.address_line, village_missing_reason=row.village_missing_reason,
        location_source=row.location_source, province=unit(row.p_id, row.p_lo, row.p_en),
        district=unit(row.d_id, row.d_lo, row.d_en),
        village=unit(row.v_id, row.v_lo, row.v_en) if row.v_id else None,
        point={"lat": row.lat, "lon": row.lon} if row.lat is not None else None,
    )
