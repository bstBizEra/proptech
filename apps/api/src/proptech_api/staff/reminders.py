"""Tell people before a valuation officer grant expires (WP-0106).

Run daily by the worker (staff.expiry_reminders). For each ACTIVE grant expiring within REMIND_DAYS, the officer
gets STAFF_ROLE_EXPIRING / EXPIRING and every other active platform administrator gets STAFF_ROLE_EXPIRING /
RENEWAL_DUE (only an administrator can propose the role again). notification_once keeps it to one message per
person and grant, so running again changes nothing.
"""

from __future__ import annotations

from sqlalchemy import Connection, text

from proptech_api.notifications.outbox import notify

REMIND_DAYS = 30


def remind_expiring(conn: Connection, days: int = REMIND_DAYS) -> dict[str, int]:
    """Write the reminders in the caller's transaction; returns how many grants were due."""
    grants = conn.execute(text("""
        SELECT id, account_id FROM identity_projection.staff_role_grant
        WHERE status = 'ACTIVE' AND expires_at > now() AND expires_at <= now() + make_interval(days => :d)
        ORDER BY expires_at"""), {"d": days}).all()
    admins = conn.execute(text("""SELECT id FROM identity_projection.account
                                  WHERE platform_admin AND status = 'ACTIVE'""")).scalars().all()
    for grant in grants:
        notify(conn, grant.account_id, "STAFF_ROLE_EXPIRING", "EXPIRING", grant.id)
        for admin in admins:
            if admin != grant.account_id:
                notify(conn, admin, "STAFF_ROLE_EXPIRING", "RENEWAL_DUE", grant.id)
    return {"due": len(grants)}
