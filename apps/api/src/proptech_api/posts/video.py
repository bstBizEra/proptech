"""One public TikTok or Facebook video, reel or post shown inside a property post (WP-0159).

The author pastes the link. Only the address is kept, rebuilt from its checked parts, so no tracking value and no
other site can be stored. The page itself is never read (FR-MKT-02: no scraping): the visitor's browser opens the
platform's own player, and only after the visitor presses play. The Share buttons give short links that only
redirect to the full address; those are followed like Google Maps short links (WP-0051): https only, these hosts
only, one hop at a time, no page body.
"""

from __future__ import annotations

import re
import urllib.parse
import urllib.request

from proptech_api.reference.maps_link import MAX_HOPS, NoRedirect, next_hop

MAX_URL_LEN = 2048
TIKTOK_HOSTS = {"tiktok.com", "www.tiktok.com", "m.tiktok.com"}
TIKTOK_SHORT = {"vt.tiktok.com", "vm.tiktok.com"}
FACEBOOK_HOSTS = {"facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com"}
FACEBOOK_SHORT = {"fb.watch"}

_TIKTOK = re.compile(r"^/(@[\w.-]{1,64})/(video|photo)/(\d{8,24})/?$", re.ASCII)
_FB_REEL = re.compile(r"^/reels?/(\d{5,24})/?$", re.ASCII)
_FB_VIDEO = re.compile(r"^/([\w.-]{1,100})/videos/(?:[^/]{1,200}/)?(\d{5,24})/?$", re.ASCII)
_FB_POST = re.compile(r"^/((?:groups/)?[\w.-]{1,100})/(?:posts|permalink)/(?:[^/]{1,200}/)?(pfbid\w{10,120}|\d{5,24})/?$", re.ASCII)
_ID = re.compile(r"^(?:pfbid\w{10,120}|\d{5,24})$", re.ASCII)


class VideoLinkError(Exception):
    """Not the address of one TikTok or Facebook video, reel or post."""


def _parts(url: str) -> tuple[str, str, dict[str, str]]:
    try:
        p = urllib.parse.urlsplit(url)
        if p.scheme != "https" or p.port not in (None, 443) or p.username is not None:
            raise VideoLinkError("not an https link")
    except ValueError as e:
        raise VideoLinkError("not a link") from e
    return (p.hostname or "").lower(), p.path, {k: v[0] for k, v in urllib.parse.parse_qs(p.query).items()}


def _is_short(host: str, path: str) -> bool:
    return (host in TIKTOK_SHORT or host in FACEBOOK_SHORT or (host in TIKTOK_HOSTS and path.startswith("/t/"))
            or (host in FACEBOOK_HOSTS and path.startswith("/share/")))


def canonical(url: str) -> str | None:
    """The address to keep, rebuilt from its checked parts; None when it does not name one video or post."""
    host, path, q = _parts(url)
    if host in TIKTOK_HOSTS and (m := _TIKTOK.match(path)):
        return f"https://www.tiktok.com/{m[1]}/{m[2]}/{m[3]}"
    if host not in FACEBOOK_HOSTS:
        return None
    if m := _FB_REEL.match(path):
        return f"https://www.facebook.com/reel/{m[1]}"
    if m := _FB_VIDEO.match(path):
        return f"https://www.facebook.com/{m[1]}/videos/{m[2]}"
    if path.rstrip("/") in ("/watch", "/video.php") and _ID.match(q.get("v", "")):
        return f"https://www.facebook.com/watch/?v={q['v']}"
    if m := _FB_POST.match(path):
        return f"https://www.facebook.com/{m[1]}/posts/{m[2]}"
    if path in ("/permalink.php", "/story.php") and _ID.match(q.get("story_fbid", "")) and _ID.match(q.get("id", "")):
        return f"https://www.facebook.com/permalink.php?story_fbid={q['story_fbid']}&id={q['id']}"
    return None


def resolve(url: str, opener: urllib.request.OpenerDirector | None = None) -> str:
    """The address to keep for a pasted link. Raises VideoLinkError, or MapsLinkUnavailable when a short link fails."""
    current = url.strip()
    opener = opener or urllib.request.build_opener(NoRedirect)
    for _ in range(MAX_HOPS + 1):
        if len(current) > MAX_URL_LEN:
            break
        if found := canonical(current):
            return found
        host, path, _q = _parts(current)
        if not _is_short(host, path):
            break
        following = next_hop(current, opener)
        if following is None:
            break
        current = following
    raise VideoLinkError("not one TikTok or Facebook video, reel or post")


def embed_url(url: str) -> str:
    """The platform's own player for a kept address."""
    host, path, _ = _parts(url)
    if host == "www.tiktok.com":
        return f"https://www.tiktok.com/player/v1/{path.rsplit('/', 1)[1]}?rel=0"
    video = path.startswith(("/reel/", "/watch")) or "/videos/" in path
    return f"https://www.facebook.com/plugins/{'video' if video else 'post'}.php?" + urllib.parse.urlencode(
        {"href": url, "show_text": "false" if video else "true"})
