"""Video links in property posts (WP-0159): only one TikTok or Facebook video, reel or post; short links followed safely."""

import pytest

from proptech_api.posts import video
from proptech_api.reference.maps_link import MapsLinkUnavailable
from tests.test_maps_link import _Exploding, _Redirects, _Unreachable


@pytest.mark.parametrize("url, kept, player", [
    ("https://www.tiktok.com/@land.la/video/7301234567890123456?is_from_webapp=1&sender_device=pc",
     "https://www.tiktok.com/@land.la/video/7301234567890123456", "https://www.tiktok.com/player/v1/7301234567890123456?rel=0"),
    ("https://m.facebook.com/reel/1234567890123?mibextid=abc", "https://www.facebook.com/reel/1234567890123",
     "https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Freel%2F1234567890123&show_text=false"),
    ("https://www.facebook.com/watch/?v=1234567890&ref=sharing", "https://www.facebook.com/watch/?v=1234567890", None),
    ("https://www.facebook.com/land.la/videos/big-plot/1234567890/", "https://www.facebook.com/land.la/videos/1234567890", None),
    ("https://www.facebook.com/land.la/posts/pfbid02abcDEF123456789?__cft__=x", "https://www.facebook.com/land.la/posts/pfbid02abcDEF123456789",
     "https://www.facebook.com/plugins/post.php?href=https%3A%2F%2Fwww.facebook.com%2Fland.la%2Fposts%2Fpfbid02abcDEF123456789&show_text=true"),
    ("https://www.facebook.com/groups/12345/posts/67890123/", "https://www.facebook.com/groups/12345/posts/67890123", None),
    ("https://www.facebook.com/permalink.php?story_fbid=1234567&id=89012345&x=1",
     "https://www.facebook.com/permalink.php?story_fbid=1234567&id=89012345", None),
])
def test_a_full_link_is_rebuilt_without_a_request(url, kept, player) -> None:
    assert video.resolve(url, opener=_Exploding()) == kept
    assert player is None or video.embed_url(kept) == player


@pytest.mark.parametrize("url", [
    "http://www.tiktok.com/@a/video/7301234567890123456",
    "https://www.tiktok.com/@a",
    "https://www.tiktok.com.evil.example/@a/video/7301234567890123456",
    "https://evil.example/?u=https://www.tiktok.com/@a/video/7301234567890123456",
    "https://user@www.tiktok.com/@a/video/7301234567890123456",
    "https://www.tiktok.com:8443/@a/video/7301234567890123456",
    "https://www.facebook.com/land.la",
    "https://www.facebook.com/login/?next=x",
    "https://l.facebook.com/l.php?u=https://evil.example",
    "https://youtu.be/abc", "https://[bad", "javascript:alert(1)", "not a link", "",
])
def test_anything_else_is_refused_without_a_request(url) -> None:
    with pytest.raises(video.VideoLinkError):
        video.resolve(url, opener=_Exploding())


def test_short_links_follow_location_headers_only() -> None:
    net = _Redirects({"https://vt.tiktok.com/ZS8abc/": "https://www.tiktok.com/@a/video/7301234567890123456?_t=1",
                      "https://fb.watch/abc/": "https://www.facebook.com/watch/?v=1234567890",
                      "https://www.facebook.com/share/r/1AbC/": "/reel/1234567890123/?rdid=x"})
    assert video.resolve("https://vt.tiktok.com/ZS8abc/", net) == "https://www.tiktok.com/@a/video/7301234567890123456"
    assert video.resolve("https://fb.watch/abc/", net) == "https://www.facebook.com/watch/?v=1234567890"
    assert video.resolve("https://www.facebook.com/share/r/1AbC/", net) == "https://www.facebook.com/reel/1234567890123"
    assert set(net.methods) == {"HEAD"}


@pytest.mark.parametrize("target", ["https://evil.example/", "http://www.tiktok.com/@a/video/7301234567890123456",
                                    "https://169.254.169.254/latest", "https://www.tiktok.com/login", "https://vt.tiktok.com/loop/"])
def test_a_short_link_never_leads_elsewhere(target) -> None:
    with pytest.raises(video.VideoLinkError):
        video.resolve("https://vt.tiktok.com/loop/", _Redirects({"https://vt.tiktok.com/loop/": target}))


def test_a_short_link_that_cannot_be_opened_says_so() -> None:
    with pytest.raises(MapsLinkUnavailable):
        video.resolve("https://vt.tiktok.com/ZS8abc/", _Unreachable())
