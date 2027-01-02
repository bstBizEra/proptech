"""Effective staff roles (WP-0031, ADR-0001 amendment 1).

PropTech is the record for `valuation_officer`: the role counts only while an ACTIVE grant exists in
`identity_projection.staff_role_grant`, and the identity provider's claim for it is ignored, so every
valuation officer was proposed by one platform admin and approved by another. WP-0102: a grant whose expiry has
passed gives nothing, even before it is marked EXPIRED. `platform_admin` and
`customer` still come from the identity provider.

WP-0157: with STAFF_SECOND_STEP=1 (production), both staff roles are held back until the sign-in included an
authenticator code (`amr` holds "otp"). The person keeps their ordinary access and /me says what is missing.
"""

from __future__ import annotations

import dataclasses
import os
import uuid

from sqlalchemy import Connection, text

from proptech_api.identity.tokens import Principal

GRANTED_HERE = frozenset({"valuation_officer"})
STAFF = frozenset({"platform_admin", "valuation_officer"})


def effective_principal(conn: Connection, principal: Principal, account_id: uuid.UUID) -> Principal:
    granted = set(conn.execute(text("""SELECT role FROM identity_projection.staff_role_grant
                                       WHERE account_id = :a AND status = 'ACTIVE'
                                         AND (expires_at IS NULL OR expires_at > now())"""), {"a": account_id}).scalars())
    roles = (principal.roles - GRANTED_HERE) | (granted & GRANTED_HERE)
    held = roles & STAFF if os.environ.get("STAFF_SECOND_STEP") == "1" and not principal.second_step else frozenset()
    return dataclasses.replace(principal, roles=frozenset(roles - held), second_step_needed=bool(held))
