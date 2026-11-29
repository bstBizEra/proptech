"""Coordinates from a Google Maps link (WP-0051).

People capture a property's position by sharing it from Google Maps. Full links carry the
coordinates (`!3d<lat>!4d<lon>`, `@<lat>,<lon>,<zoom>z`, `?q=<lat>,<lon>`) and are read without any
network call. The Share button gives short links (maps.app.goo.gl/…, goo.gl/maps/…) that only
redirect to a full link; those are followed here, never in the browser (TF-001 §8: the browser only
talks to this origin):

- only https, only Google Maps hosts on every hop (no open proxy, no SSRF to internal hosts);
- redirects are read from the Location header one hop at a time, at most MAX_HOPS; no page body
  is read or returned;
- a short timeout, and the caller must be signed in (the endpoint depends on a principal).

The link itself is not stored or logged.
"""

from __future__ import annotations

import re
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass

MAX_HOPS = 4
TIMEOUT_S = 5.0
MAX_URL_LEN = 4096

# Hosts whose links are read for coordinates; short-link hosts are followed.
SHORT_HOSTS = {"maps.app.goo.gl", "goo.gl"}
_GOOGLE_HOST = re.compile(r"^(?:www\.|maps\.)?google\.(?:com|[a-z]{2,3}|com?\.[a-z]{2})$")
CONSENT_HOST = "consent.google.com"

_NUM = r"(-?\d{1,3}(?:\.\d+)?)"
_PIN = re.compile(r"!3d" + _NUM + r"!4d" + _NUM)                # the dropped pin: most precise
_AT = re.compile(r"/@" + _NUM + r"," + _NUM + r"(?:,|$)")       # map centre in the path
_PAIR = re.compile(r"^\s*" + _NUM + r"\s*,\s*\+?\s*" + _NUM + r"\s*$")
_PATH_PAIR = re.compile(r"/(?:search|place|dir)/(?:[^/]*/)?" + _NUM + r",\s*\+?" + _NUM + r"(?:[/?#]|$)")
_QUERY_KEYS = ("q", "query", "ll", "center", "destination", "daddr", "sll")


class MapsLinkError(Exception):
    """The link is not a Google Maps link, or it carries no coordinates."""


class MapsLinkUnavailable(Exception):
    """A short link could not be followed (network, timeout, unexpected answer)."""


@dataclass(frozen=True)
class Coordinates:
    lat: float
    lon: float


def _valid(lat: float, lon: float) -> Coordinates | None:
    if abs(lat) <= 90 and abs(lon) <= 180 and not (lat == 0 and lon == 0):
        return Coordinates(round(lat, 6), round(lon, 6))
    return None


def _host(url: str) -> str:
    return (urllib.parse.urlsplit(url).hostname or "").lower()


def is_short_link(url: str) -> bool:
    parts = urllib.parse.urlsplit(url)
    host = (parts.hostname or "").lower()
    return host == "maps.app.goo.gl" or (host == "goo.gl" and parts.path.startswith("/maps"))


def is_maps_link(url: str) -> bool:
    parts = urllib.parse.urlsplit(url)
    host = (parts.hostname or "").lower()
    if parts.scheme not in ("http", "https"):
        return False
    if is_short_link(url):
        return True
    if host.startswith("maps.") and _GOOGLE_HOST.match(host):
        return True
    return bool(_GOOGLE_HOST.match(host)) and parts.path.startswith("/maps")


def parse_coordinates(url: str) -> Coordinates:
    """Coordinates from a full Google Maps link; raises MapsLinkError when there are none."""
    if len(url) > MAX_URL_LEN or not is_maps_link(url) or is_short_link(url):
        raise MapsLinkError("not a full Google Maps link")
    decoded = urllib.parse.unquote(url)
    for pattern in (_PIN, _AT, _PATH_PAIR):
        m = pattern.search(decoded)
        if m and (c := _valid(float(m.group(1)), float(m.group(2)))):
            return c
    query = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
    for key in _QUERY_KEYS:
        for value in query.get(key, []):
            m = _PAIR.match(value)
            if m and (c := _valid(float(m.group(1)), float(m.group(2)))):
                return c
    raise MapsLinkError("the link has no coordinates")


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: ANN001, ARG002
        return None  # read Location ourselves, one hop at a time


def _next_hop(url: str, opener: urllib.request.OpenerDirector) -> str | None:
    request = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "BizProp+ maps-link reader"})
    try:
        with opener.open(request, timeout=TIMEOUT_S) as response:
            response.read(0)
            return None  # 2xx: this is the final page
    except urllib.error.HTTPError as e:
        if e.code in (301, 302, 303, 307, 308) and e.headers.get("Location"):
            return urllib.parse.urljoin(url, e.headers["Location"])
        raise MapsLinkUnavailable(f"short link answered {e.code}") from None
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise MapsLinkUnavailable("short link could not be reached") from e


def resolve(url: str, opener: urllib.request.OpenerDirector | None = None) -> Coordinates:
    """Coordinates from any Google Maps link, following short links within the rules above."""
    url = url.strip()
    if len(url) > MAX_URL_LEN or not is_maps_link(url):
        raise MapsLinkError("not a Google Maps link")
    if not is_short_link(url):
        return parse_coordinates(url)
    opener = opener or urllib.request.build_opener(_NoRedirect)
    current = url
    for _ in range(MAX_HOPS):
        nxt = _next_hop(current, opener)
        if nxt is None:
            break
        parts = urllib.parse.urlsplit(nxt)
        host = (parts.hostname or "").lower()
        if parts.scheme != "https":
            raise MapsLinkError("short link left https")
        if host == CONSENT_HOST:  # cookie-consent interstitial: the real link is in `continue`
            target = urllib.parse.parse_qs(parts.query).get("continue", [""])[0]
            if not target:
                raise MapsLinkError("consent page without a target")
            nxt = target
            host = _host(nxt)
        if host not in SHORT_HOSTS and not _GOOGLE_HOST.match(host):
            raise MapsLinkError("short link left Google Maps")
        current = nxt
        if not is_short_link(current):
            return parse_coordinates(current)
    raise MapsLinkError("short link did not lead to coordinates")
