"""Google Maps link → coordinates (WP-0051): full links read offline, short links followed safely."""

from __future__ import annotations

import io
import urllib.error
from email.message import Message

import pytest

from proptech_api.reference import maps_link as ml


@pytest.mark.parametrize("url, lat, lon", [
    ("https://www.google.com/maps/place/That+Luang/@17.9763,102.6335,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d17.9762874!4d102.6343107",
     17.976287, 102.634311),                                   # the dropped pin wins over the map centre
    ("https://www.google.com/maps/@17.9666,102.6000,15z", 17.9666, 102.6),
    ("https://maps.google.com/?q=17.975706,102.633103", 17.975706, 102.633103),
    ("https://www.google.com/maps/search/?api=1&query=17.97,102.63", 17.97, 102.63),
    ("https://www.google.com/maps/search/17.975706,+102.633103?entry=tts", 17.975706, 102.633103),
    ("https://www.google.la/maps/@19.885,102.135,14z", 19.885, 102.135),
    ("https://www.google.com/maps/dir/?api=1&destination=15.12,105.80", 15.12, 105.8),
])
def test_full_links_are_read_without_a_request(url: str, lat: float, lon: float) -> None:
    c = ml.resolve(url, opener=_Exploding())
    assert (c.lat, c.lon) == (lat, lon)


@pytest.mark.parametrize("url", [
    "https://example.com/maps/@17.97,102.63,15z",            # not Google
    "https://www.google.com/search?q=17.97,102.63",          # Google, but not Maps
    "ftp://maps.google.com/?q=17.97,102.63",
    "https://www.google.com/maps/place/That+Luang",           # a named place, no coordinates
    "https://www.google.com/maps/@0,0,3z",
    "17.97, 102.63",
])
def test_links_without_readable_coordinates_are_refused(url: str) -> None:
    with pytest.raises(ml.MapsLinkError):
        ml.resolve(url, opener=_Exploding())


def test_a_short_link_is_followed_to_its_coordinates() -> None:
    opener = _Redirects({
        "https://maps.app.goo.gl/AbC123": "https://www.google.com/maps/place/x/@17.1,102.1,15z/data=!3d17.9757!4d102.6331",
    })
    c = ml.resolve("https://maps.app.goo.gl/AbC123", opener=opener)
    assert (c.lat, c.lon) == (17.9757, 102.6331)
    assert opener.methods == ["HEAD"]                          # headers only, no page body


def test_the_consent_page_is_skipped_through_its_continue_target() -> None:
    target = "https://www.google.com/maps/@17.5,102.5,15z"
    opener = _Redirects({"https://maps.app.goo.gl/C": "https://consent.google.com/m?continue=" + target.replace(":", "%3A")})
    assert ml.resolve("https://maps.app.goo.gl/C", opener=opener).lat == 17.5


@pytest.mark.parametrize("location", [
    "https://evil.example/maps/@17.9,102.6,15z",               # leaves Google
    "http://www.google.com/maps/@17.9,102.6,15z",              # drops to plain http
    "https://169.254.169.254/latest/meta-data",                # internal address
])
def test_a_short_link_may_not_lead_anywhere_else(location: str) -> None:
    with pytest.raises(ml.MapsLinkError):
        ml.resolve("https://maps.app.goo.gl/X", opener=_Redirects({"https://maps.app.goo.gl/X": location}))


def test_redirect_loops_stop_after_the_hop_limit() -> None:
    loop = {"https://maps.app.goo.gl/A": "https://maps.app.goo.gl/B", "https://maps.app.goo.gl/B": "https://maps.app.goo.gl/A"}
    with pytest.raises(ml.MapsLinkError):
        ml.resolve("https://maps.app.goo.gl/A", opener=_Redirects(loop))


def test_an_unreachable_short_link_is_reported_as_unavailable() -> None:
    with pytest.raises(ml.MapsLinkUnavailable):
        ml.resolve("https://maps.app.goo.gl/Down", opener=_Unreachable())


# --- fakes -------------------------------------------------------------------------------------

class _Exploding:
    def open(self, *_a, **_k):  # a full link must never cause a request
        raise AssertionError("no network call expected")


class _Redirects:
    def __init__(self, hops: dict[str, str]) -> None:
        self.hops = hops
        self.methods: list[str] = []

    def open(self, request, timeout):  # noqa: ANN001, ARG002
        self.methods.append(request.get_method())
        url = request.full_url
        if url not in self.hops:
            return io.BytesIO(b"")
        headers = Message()
        headers["Location"] = self.hops[url]
        raise urllib.error.HTTPError(url, 302, "Found", headers, None)


class _Unreachable:
    def open(self, *_a, **_k):
        raise urllib.error.URLError("no route")
