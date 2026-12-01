"""The Lao login theme (WP-0032): static checks, no identity provider needed.

Keycloak renders the sign-in pages every web and mobile user sees. Lao is not a built-in Keycloak locale,
so the PropTech theme declares it and supplies the messages. These checks keep that theme loadable and
honest: every Lao message is real Lao text, keeps exactly the placeholders of the English original, and
the realm actually uses the theme with Lao as the default language.
"""

import json
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
THEME = ROOT / "infrastructure" / "keycloak" / "themes" / "proptech" / "login"
REFERENCE = ROOT / "infrastructure" / "keycloak" / "themes" / "reference" / "keycloak-26.8.1-login-messages_en.properties"
REALM = ROOT / "infrastructure" / "keycloak" / "realm" / "proptech-realm.json"
LAO = re.compile(r"[຀-໿]")
PLACEHOLDER = re.compile(r"\{\d+\}")


def properties(path: Path) -> dict[str, str]:
    """Keycloak reads theme messages as UTF-8 Java properties; reject duplicate keys (the last one would win)."""
    out: dict[str, str] = {}
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        key, sep, value = line.partition("=")
        assert sep, f"{path.name}:{n} is not key=value"
        key = key.strip()
        assert key not in out, f"{path.name}:{n} duplicate key {key}"
        out[key] = value.strip()
    return out


LO = properties(THEME / "messages" / "messages_lo.properties")
EN = properties(REFERENCE)
TRANSLATED = sorted(k for k in LO if not k.startswith("locale_"))


def test_the_theme_extends_keycloak_v2_and_declares_lao_first() -> None:
    props = properties(THEME / "theme.properties")
    assert props["parent"] == "keycloak.v2"
    assert props["locales"].split(",")[0] == "lo" and "en" in props["locales"].split(",")
    assert props["styles"].split() == ["css/styles.css", "css/proptech.css"]      # keeps the parent's styles


def test_the_realm_uses_the_theme_with_lao_by_default() -> None:
    realm = json.loads(REALM.read_text(encoding="utf-8"))
    assert realm["loginTheme"] == "proptech"
    assert realm["internationalizationEnabled"] is True
    assert realm["defaultLocale"] == "lo" and set(realm["supportedLocales"]) == {"lo", "en"}


def test_a_signed_out_access_cookie_stops_working_within_a_minute() -> None:
    # WP-0113 PT-02 option (b): logout revokes the refresh token, but a copied access cookie
    # works until the access token expires, so that lifespan is the replay window.
    realm = json.loads(REALM.read_text(encoding="utf-8"))
    assert realm["accessTokenLifespan"] <= 60
    overrides = [c["clientId"] for c in realm.get("clients", []) if "access.token.lifespan" in c.get("attributes", {})]
    assert not overrides, f"clients override the realm access-token lifespan: {overrides}"


def test_every_translated_key_is_a_real_keycloak_key() -> None:
    unknown = [k for k in TRANSLATED if k not in EN]
    assert not unknown, f"not in the Keycloak 26.8.1 English reference (typo or removed key): {unknown}"
    assert len(TRANSLATED) == len(EN), "reference and translation cover different key sets"


@pytest.mark.parametrize("key", TRANSLATED)
def test_each_message_is_lao_and_keeps_its_placeholders(key: str) -> None:
    lao, english = LO[key], EN[key]
    if PLACEHOLDER.fullmatch(english):                                            # e.g. loginTitleHtml={0}
        assert lao == english
    else:
        assert LAO.search(lao), f"{key} has no Lao text: {lao!r}"
    assert sorted(PLACEHOLDER.findall(lao)) == sorted(PLACEHOLDER.findall(english)), f"{key} placeholders differ"
    # MessageFormat: a lone apostrophe starts a quoted section and swallows the placeholders after it.
    assert not re.search(r"(?<!')'(?!')", lao), f"{key} has a lone apostrophe; write ''"


def test_the_lao_font_is_vendored_with_its_licence() -> None:
    css = (THEME / "resources" / "css" / "proptech.css").read_text(encoding="utf-8")
    fonts = re.findall(r'url\("\.\./fonts/([^"]+)"\)', css)
    assert fonts, "the stylesheet loads no font"
    for name in fonts:
        data = (THEME / "resources" / "fonts" / name).read_bytes()
        assert data[:4] == b"wOF2", f"{name} is not a WOFF2 file"
    assert "SIL Open Font License" in (THEME / "resources" / "fonts" / "OFL-NotoSansLao.txt").read_text(encoding="utf-8")
