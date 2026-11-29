"""Account projection upkeep and audit writes (ADR-0001 §3, FR-REG-02/03, FR-AUD-01)."""

from __future__ import annotations

import json
import uuid
from dataclasses import dataclass

from sqlalchemy import Connection, text

from proptech_api.identity.tokens import Principal


@dataclass(frozen=True)
class Account:
    id: uuid.UUID
    status: str
    preferred_language: str


def write_audit(
    conn: Connection,
    *,
    principal: Principal | None,
    account_id: uuid.UUID | None,
    action: str,
    resource_type: str,
    resource_id: str | None,
    before: dict | None = None,
    after: dict | None = None,
    reason: str | None = None,
    correlation_id: str | None = None,
) -> None:
    conn.execute(text("""
        INSERT INTO audit.audit_event
            (actor_account_id, actor_issuer, actor_subject, actor_roles, action,
             resource_type, resource_id, before, after, reason, correlation_id)
        VALUES (:aid, :iss, :sub, :roles, :action, :rtype, :rid,
                CAST(:before AS jsonb), CAST(:after AS jsonb), :reason, :cid)
    """), {
        "aid": account_id,
        "iss": principal.issuer if principal else None,
        "sub": principal.subject if principal else None,
        "roles": sorted(principal.roles) if principal else [],
        "action": action, "rtype": resource_type, "rid": resource_id,
        "before": json.dumps(before) if before is not None else None,
        "after": json.dumps(after) if after is not None else None,
        "reason": reason, "cid": correlation_id,
    })


def sync_account(conn: Connection, principal: Principal, correlation_id: str | None = None) -> Account:
    """Create or refresh the projection for a validated principal; audit every state change.

    PENDING_VERIFICATION → ACTIVE happens only when the IdP asserts a verified contact
    (FR-REG-02). SUSPENDED/LOCKED/CLOSED are never lifted by a login.
    """
    row = conn.execute(text("""
        SELECT id, status, preferred_language FROM identity_projection.account
        WHERE issuer = :iss AND subject = :sub FOR UPDATE
    """), {"iss": principal.issuer, "sub": principal.subject}).first()

    target_status = "ACTIVE" if principal.contact_verified else "PENDING_VERIFICATION"
    if row is None:
        created = conn.execute(text("""
            INSERT INTO identity_projection.account (issuer, subject, status, preferred_language, platform_admin)
            VALUES (:iss, :sub, :status, :lang, :admin)
            ON CONFLICT (issuer, subject) DO NOTHING
            RETURNING id, status, preferred_language
        """), {"iss": principal.issuer, "sub": principal.subject, "status": target_status,
               "lang": principal.preferred_language or "lo",
               "admin": "platform_admin" in principal.roles}).first()
        if created is None:  # a concurrent first login won the insert; re-read it
            return sync_account(conn, principal, correlation_id)
        write_audit(conn, principal=principal, account_id=created.id, action="ACCOUNT_PROVISIONED",
                    resource_type="account", resource_id=str(created.id),
                    after={"status": created.status, "preferred_language": created.preferred_language},
                    correlation_id=correlation_id)
        return Account(created.id, created.status, created.preferred_language)

    status = row.status
    if row.status == "PENDING_VERIFICATION" and target_status == "ACTIVE":
        status = "ACTIVE"
        write_audit(conn, principal=principal, account_id=row.id, action="ACCOUNT_STATUS_CHANGED",
                    resource_type="account", resource_id=str(row.id),
                    before={"status": row.status}, after={"status": status},
                    reason="identity provider asserted a verified contact", correlation_id=correlation_id)
    conn.execute(text("""
        UPDATE identity_projection.account
        SET status = :status, last_seen_at = now(),
            platform_admin = :admin,   -- the IdP's role as last seen, so platform events can reach admins (WP-0057)
            record_version = record_version + CASE WHEN status <> :status THEN 1 ELSE 0 END
        WHERE id = :id
    """), {"status": status, "id": row.id, "admin": "platform_admin" in principal.roles})
    return Account(row.id, status, row.preferred_language)


def set_preferred_language(conn: Connection, principal: Principal, account: Account, lang: str,
                           correlation_id: str | None = None) -> Account:
    if lang == account.preferred_language:
        return account
    conn.execute(text("""
        UPDATE identity_projection.account
        SET preferred_language = :lang, record_version = record_version + 1 WHERE id = :id
    """), {"lang": lang, "id": account.id})
    write_audit(conn, principal=principal, account_id=account.id, action="ACCOUNT_PREFERENCE_CHANGED",
                resource_type="account", resource_id=str(account.id),
                before={"preferred_language": account.preferred_language},
                after={"preferred_language": lang}, correlation_id=correlation_id)
    return Account(account.id, account.status, lang)
