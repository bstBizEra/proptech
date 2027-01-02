"""Property posts (WP-0159): land, houses and projects for sale, for rent or seeking investment.

Anyone reads published posts without signing in. A signed-in person writes, edits and deletes their own. Every
version waits for an administrator, who approves exactly the version they read (`version` in the decision); an edit
takes the post offline until it is approved again. A post is public for 90 days and only while its author's
account is active. The contact name and phone are what the author chose to publish: the page offers the profile's in
the form, and only what the author sends with their consent is used. The audit trail and notifications carry neither
them nor the text. bProp does not check the property itself, and the pages say so. One TikTok or Facebook link may go with a post (see `video.py`).
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import Connection, text

from proptech_api.identity.access import Caller, _require_admin, _require_consents, caller, transaction
from proptech_api.notifications.outbox import notify
from proptech_api.posts import video
from proptech_api.reference.db import get_connection
from proptech_api.reference.maps_link import MapsLinkUnavailable
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.subscriptions.access import NEEDED, require_service

router = APIRouter(prefix="/api/v1", tags=["posts"])

Purpose = Literal["SALE", "RENT", "INVEST"]
PropertyType = Literal["LAND", "LAND_AND_BUILDING", "CONDO", "OTHER"]
Status = Literal["PENDING", "PUBLISHED", "REJECTED"]
SUBMITS_PER_DAY = 10        # new posts and edits of one account; deleting a post does not give one back


def check_phone(v: str) -> str:
    if not re.fullmatch(r"\+?[0-9 ()-]+", v) or not 6 <= sum(ch.isdigit() for ch in v) <= 15:
        raise ValueError("phone must be 6 to 15 digits, with optional +, spaces, dashes or brackets")
    return v


class PostIn(Strict):
    purpose: Purpose
    property_type: PropertyType
    title: str = Field(min_length=5, max_length=120)
    body: str = Field(min_length=20, max_length=4000)
    province_id: uuid.UUID
    district_id: uuid.UUID
    place: str | None = Field(default=None, max_length=200, description="Village, road or landmark, in the author's words")
    area_sqm: Decimal | None = Field(default=None, gt=0, max_digits=14, decimal_places=2)
    price: Decimal | None = Field(default=None, gt=0, max_digits=18, decimal_places=2)
    currency: Literal["LAK", "USD", "THB"] | None = None
    price_per: Literal["TOTAL", "SQM", "MONTH", "YEAR"] | None = None
    contact_name: str = Field(min_length=1, max_length=120, description="Shown publicly")
    contact_phone: str = Field(max_length=32, description="Shown publicly")
    contact_public: Literal[True] = Field(description="The author agrees that the contact details are public")
    video_link: str | None = Field(default=None, max_length=video.MAX_URL_LEN,
                                   description="One public TikTok or Facebook video, reel or post")

    _phone = field_validator("contact_phone")(check_phone)

    @model_validator(mode="after")
    def _price(self) -> PostIn:
        given = [x is not None for x in (self.price, self.currency, self.price_per)]
        if any(given) and not all(given):
            raise ValueError("a price needs its currency and what it is for")
        if self.price_per and (self.purpose == "RENT") != (self.price_per in ("MONTH", "YEAR")):
            raise ValueError("rent is per month or year; a sale or investment is in total or per square metre")
        return self


class PostPlace(BaseModel):
    id: uuid.UUID
    name_lo: str | None
    name_en: str | None


class PostCard(BaseModel):
    """What the public list shows: no contact details."""
    id: uuid.UUID
    purpose: Purpose
    property_type: PropertyType
    title: str
    province: PostPlace
    district: PostPlace
    place: str | None
    area_sqm: Decimal | None
    price: Decimal | None
    currency: str | None
    price_per: str | None
    has_video: bool
    plots: int = Field(description="Plots of a land project (WP-0161); 0 for any other post")
    plots_available: int
    published_at: datetime | None


class PostDetail(PostCard):
    body: str
    contact_name: str
    contact_phone: str
    video_url: str | None
    video_embed_url: str | None


class MyPost(PostDetail):
    status: Status
    review_note: str | None
    expires_at: datetime | None
    expired: bool
    version: int
    updated_at: datetime


class PostDecision(Strict):
    version: int = Field(description="The version the administrator read")
    decision: Literal["APPROVE", "REJECT"] = Field(description="REJECT also takes a published post offline")
    note: str | None = Field(default=None, min_length=5, max_length=500, description="Shown to the author; required to reject")

    @model_validator(mode="after")
    def _needs_note(self) -> PostDecision:
        if self.decision == "REJECT" and not self.note:
            raise ValueError("a rejection needs a note for the author")
        return self


POST_SELECT = """
    SELECT o.*, now() >= o.expires_at AS expired, p.name_lo AS p_lo, p.name_en AS p_en, d.name_lo AS d_lo, d.name_en AS d_en,
           (SELECT count(*) FROM posts.plot l WHERE l.post_id = o.id) AS plots,
           (SELECT count(*) FROM posts.plot l WHERE l.post_id = o.id AND l.state = 'AVAILABLE') AS plots_available
    FROM posts.post o
    JOIN reference.admin_province p ON p.id = o.province_id
    JOIN reference.admin_district d ON d.id = o.district_id
"""
PUBLIC_POSTS = """o.status = 'PUBLISHED' AND o.expires_at > now()
    AND EXISTS (SELECT 1 FROM identity_projection.account a WHERE a.id = o.author_account AND a.status = 'ACTIVE')"""
_NOT_FOUND = {"code": "POST_NOT_FOUND", "detail": "post not found"}


def post_fields(r) -> dict:
    m = dict(r._mapping)
    return {**m, "province": PostPlace(id=r.province_id, name_lo=r.p_lo, name_en=r.p_en),
            "district": PostPlace(id=r.district_id, name_lo=r.d_lo, name_en=r.d_en),
            "has_video": r.video_url is not None, "version": r.record_version, "expired": bool(r.expired),
            "video_embed_url": video.embed_url(r.video_url) if r.video_url else None}


def _one(conn: Connection, post_id: uuid.UUID) -> MyPost:
    return MyPost(**post_fields(conn.execute(text(f"{POST_SELECT} WHERE o.id = :i"), {"i": post_id}).one()))


NOT_FOUND = {404: {"description": "Post not found, or not visible to the caller (same answer)"}}


@router.get("/posts", response_model=list[PostCard])
def list_posts(purpose: Purpose | None = None, property_type: PropertyType | None = None,
               province_id: uuid.UUID | None = None, with_plots: bool = False,
               conn: Connection = Depends(get_connection)) -> list[PostCard]:
    """Published posts, newest first; `with_plots` keeps only land projects."""
    rows = conn.execute(text(f"""{POST_SELECT} WHERE {PUBLIC_POSTS}
        AND (CAST(:purpose AS text) IS NULL OR o.purpose = :purpose)
        AND (CAST(:type AS text) IS NULL OR o.property_type = :type)
        AND (CAST(:province AS uuid) IS NULL OR o.province_id = :province)
        AND (NOT :plots OR EXISTS (SELECT 1 FROM posts.plot l WHERE l.post_id = o.id))
        ORDER BY o.published_at DESC, o.id LIMIT 200"""),
        {"purpose": purpose, "type": property_type, "province": province_id, "plots": with_plots})
    return [PostCard(**post_fields(r)) for r in rows]


@router.get("/posts/{post_id}", response_model=PostDetail, responses=NOT_FOUND)
def read_post(post_id: uuid.UUID, conn: Connection = Depends(get_connection)) -> PostDetail:
    row = conn.execute(text(f"{POST_SELECT} WHERE o.id = :i AND {PUBLIC_POSTS}"), {"i": post_id}).first()
    if row is None:
        raise HTTPException(status_code=404, detail=_NOT_FOUND)
    return PostDetail(**post_fields(row))


def _values(body: PostIn) -> dict:
    """Column values; the video link is opened here, before the transaction that writes."""
    url = None
    if body.video_link:
        try:
            url = video.resolve(body.video_link)
        except video.VideoLinkError:
            raise HTTPException(status_code=422, detail={
                "code": "VIDEO_LINK_UNREADABLE",
                "detail": "This is not the link of one TikTok or Facebook video, reel or post."}) from None
        except MapsLinkUnavailable:
            raise HTTPException(status_code=503, detail={
                "code": "VIDEO_LINK_UNAVAILABLE",
                "detail": "The short link could not be opened right now. Try again, or paste the full address."}) from None
    return {**body.model_dump(exclude={"video_link", "contact_public"}), "place": body.place or None, "video_url": url}


def _submit(conn: Connection, c: Caller, v: dict) -> None:
    """The checks every submitted version passes, inside its transaction."""
    if c.account.status != "ACTIVE":
        raise HTTPException(status_code=403, detail={"code": "ACCOUNT_NOT_ACTIVE", "detail": "verify your contact details first"})
    _require_consents(conn, c)
    require_service(conn, c.account.id, "POSTS")
    if not conn.execute(text("""SELECT 1 FROM reference.admin_district
                                WHERE id = :d AND province_id = :p AND valid_to IS NULL"""),
                        {"d": v["district_id"], "p": v["province_id"]}).first():
        raise HTTPException(status_code=422, detail="province and district do not match")
    conn.execute(text("SELECT pg_advisory_xact_lock(hashtext('posts.post'), hashtext(:a))"), {"a": str(c.account.id)})
    sent = conn.execute(text("""SELECT count(*) FROM audit.audit_event
                                WHERE actor_account_id = :a AND occurred_at > now() - INTERVAL '1 day' AND action = 'POST_SUBMITTED'"""),
                        {"a": c.account.id}).scalar()
    if sent >= SUBMITS_PER_DAY:
        raise HTTPException(status_code=429, detail={"code": "TOO_MANY", "detail": "too many posts today; try again tomorrow"})


def _announce(conn: Connection, c: Caller, post_id: uuid.UUID, version: int) -> None:
    c.audit(conn, "POST_SUBMITTED", "post", post_id, after={"version": version})
    admins = conn.execute(text("""SELECT id FROM identity_projection.account
                                  WHERE platform_admin AND status = 'ACTIVE' AND id <> :me"""), {"me": c.account.id}).scalars().all()
    for admin_id in admins:
        notify(conn, admin_id, "POST_RECEIVED", "RECEIVED", _version_id(post_id, version))


def _version_id(post_id: uuid.UUID, version: int) -> uuid.UUID:
    """One notification per submitted version: the same subject would be announced only once."""
    return uuid.uuid5(post_id, str(version))


@router.get("/my/posts", response_model=list[MyPost])
def my_posts(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> list[MyPost]:
    rows = conn.execute(text(f"{POST_SELECT} WHERE o.author_account = :me ORDER BY o.updated_at DESC LIMIT 200"), {"me": c.account.id})
    return [MyPost(**post_fields(r)) for r in rows]


@router.post("/my/posts", response_model=MyPost, status_code=201,
             responses={**NEEDED, 429: {"description": "TOO_MANY: too many posts in one day"}})
def create_post(body: PostIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> MyPost:
    v = _values(body)
    with transaction(conn):
        _submit(conn, c, v)
        cols = ", ".join(v)
        post_id = conn.execute(text(f"""INSERT INTO posts.post (author_account, {cols})
                                        VALUES (:me, {', '.join(f':{k}' for k in v)}) RETURNING id"""),
                               {**v, "me": c.account.id}).scalar()
        _announce(conn, c, post_id, 1)
        return _one(conn, post_id)


@router.put("/my/posts/{post_id}", response_model=MyPost,
            responses={**NOT_FOUND, **NEEDED, 429: {"description": "TOO_MANY: too many posts in one day"}})
def edit_post(post_id: uuid.UUID, body: PostIn, c: Caller = Depends(caller),
              conn: Connection = Depends(get_connection)) -> MyPost:
    """Replace the post. It goes offline and waits for approval again; this also renews an expired post."""
    v = _values(body)
    with transaction(conn):
        _submit(conn, c, v)
        version = conn.execute(text(f"""
            UPDATE posts.post SET {', '.join(f'{k} = :{k}' for k in v)}, status = 'PENDING', review_note = NULL, reviewed_by = NULL,
                   published_at = NULL, expires_at = NULL, updated_at = now(), record_version = record_version + 1
            WHERE id = :i AND author_account = :me RETURNING record_version"""), {**v, "i": post_id, "me": c.account.id}).scalar()
        if version is None:
            raise HTTPException(status_code=404, detail=_NOT_FOUND)
        _announce(conn, c, post_id, version)
        return _one(conn, post_id)


@router.delete("/my/posts/{post_id}", status_code=204, responses=NOT_FOUND)
def delete_post(post_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> None:
    with transaction(conn):
        if conn.execute(text("""SELECT 1 FROM posts.post o JOIN posts.plot l ON l.post_id = o.id JOIN posts.plot_request r ON r.plot_id = l.id
                                WHERE o.id = :i AND o.author_account = :me
                                  AND (r.status = 'SENT' OR (r.status = 'ACCEPTED' AND l.state <> 'SOLD'))"""),
                        {"i": post_id, "me": c.account.id}).first():
            raise HTTPException(status_code=409, detail={"code": "PLOT_REQUESTS_OPEN", "detail": "answer the requests for its plots first"})
        if conn.execute(text("DELETE FROM posts.post WHERE id = :i AND author_account = :me"),
                        {"i": post_id, "me": c.account.id}).rowcount == 0:
            raise HTTPException(status_code=404, detail=_NOT_FOUND)
        c.audit(conn, "POST_DELETED", "post", post_id)


@router.get("/admin/posts", response_model=list[MyPost], tags=["admin-posts"])
def admin_list_posts(status: Status = Query(default="PENDING"), c: Caller = Depends(caller),
                     conn: Connection = Depends(get_connection)) -> list[MyPost]:
    """Waiting posts oldest first; decided ones newest first."""
    _require_admin(c)
    order = "o.updated_at" if status == "PENDING" else "o.updated_at DESC"
    return [MyPost(**post_fields(r)) for r in conn.execute(text(f"{POST_SELECT} WHERE o.status = :s ORDER BY {order} LIMIT 200"), {"s": status})]


@router.post("/admin/posts/{post_id}/decision", response_model=MyPost, tags=["admin-posts"], responses=NOT_FOUND)
def decide_post(post_id: uuid.UUID, body: PostDecision, c: Caller = Depends(caller),
                conn: Connection = Depends(get_connection)) -> MyPost:
    """Approve a waiting post for 90 days, or reject a waiting or published one."""
    _require_admin(c)
    approve = body.decision == "APPROVE"
    with transaction(conn):
        row = conn.execute(text("SELECT author_account, status, record_version FROM posts.post WHERE id = :i FOR UPDATE"),
                           {"i": post_id}).first()
        if row is None:
            raise HTTPException(status_code=404, detail=_NOT_FOUND)
        if row.author_account == c.account.id:
            raise HTTPException(status_code=403, detail={"code": "MAKER_CHECKER", "detail": "another administrator decides your own post"})
        if row.record_version != body.version or row.status not in (("PENDING",) if approve else ("PENDING", "PUBLISHED")):
            raise HTTPException(status_code=409, detail={"code": "DECISION_STALE", "detail": "the post changed; read it again"})
        conn.execute(text("""
            UPDATE posts.post SET status = :s, review_note = :n, reviewed_by = :me, updated_at = now(),
                   published_at = CASE WHEN :ok THEN now() END, expires_at = CASE WHEN :ok THEN now() + INTERVAL '90 days' END
            WHERE id = :i"""), {"s": "PUBLISHED" if approve else "REJECTED", "n": body.note, "me": c.account.id, "ok": approve, "i": post_id})
        c.audit(conn, "POST_DECIDED", "post", post_id, before={"status": row.status, "version": row.record_version},
                after={"status": "PUBLISHED" if approve else "REJECTED"})
        notify(conn, row.author_account, "POST_DECIDED", "VERIFIED" if approve else "REJECTED", _version_id(post_id, body.version))
        return _one(conn, post_id)
