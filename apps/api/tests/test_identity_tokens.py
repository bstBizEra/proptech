"""Access-token validation (ADR-0001 §2): every rejection path fails closed."""

import base64
import json
import time

import jwt
import pytest

from proptech_api.identity.tokens import IdentityNotConfigured, InvalidToken, OidcSettings
from tests.identity_support import AUDIENCE, ISSUER, LocalIssuer


@pytest.fixture
def idp() -> LocalIssuer:
    return LocalIssuer()


def test_valid_access_token(idp) -> None:
    p = idp.verifier().verify(idp.token(roles=["customer", "valuation_officer"], locale="en"))
    assert (p.issuer, p.subject) == (ISSUER, "user-123")
    assert p.roles == {"customer", "valuation_officer"}
    assert p.contact_verified is True and p.preferred_language == "en"


@pytest.mark.parametrize("overrides", [
    {"iss": "https://evil.test/realms/proptech"},
    {"aud": "some-other-api"},
    {"exp": int(time.time()) - 120},
    {"nbf": int(time.time()) + 600},
    {"sub": None},
    {"exp": None},
    {"typ": "ID"},
    {"typ": "Refresh"},
    {"roles": "platform_admin"},
])
def test_rejections(idp, overrides) -> None:
    with pytest.raises(InvalidToken):
        idp.verifier().verify(idp.token(**overrides))


def test_issuer_must_match_exactly_not_by_prefix(idp) -> None:
    with pytest.raises(InvalidToken):
        idp.verifier().verify(idp.token(iss=ISSUER + "-evil"))


def test_alg_none_rejected(idp) -> None:
    header = base64.urlsafe_b64encode(json.dumps({"alg": "none", "kid": "k1"}).encode()).rstrip(b"=")
    body = base64.urlsafe_b64encode(json.dumps({"iss": ISSUER, "aud": AUDIENCE, "sub": "x",
                                                 "iat": int(time.time()), "exp": int(time.time()) + 60}).encode()).rstrip(b"=")
    with pytest.raises(InvalidToken):
        idp.verifier().verify(f"{header.decode()}.{body.decode()}.")


def test_hmac_with_public_key_confusion_rejected(idp) -> None:
    public_pem = idp.jwks()["keys"][0]["n"].encode()  # attacker-known material
    forged = jwt.encode({"iss": ISSUER, "aud": AUDIENCE, "sub": "x", "iat": int(time.time()),
                         "exp": int(time.time()) + 60}, public_pem, algorithm="HS256", headers={"kid": "k1"})
    with pytest.raises(InvalidToken):
        idp.verifier().verify(forged)


def test_token_signed_by_unknown_key_rejected(idp) -> None:
    other = LocalIssuer()
    with pytest.raises(InvalidToken):
        idp.verifier().verify(other.token())  # same kid "k1", different key → bad signature


def test_unknown_kid_rejected(idp) -> None:
    rogue = LocalIssuer(); rogue.add_key("k9")
    with pytest.raises(InvalidToken):
        idp.verifier().verify(rogue.token(kid="k9"))


def test_key_rotation_accepted(idp) -> None:
    verifier = idp.verifier()
    assert verifier.verify(idp.token()).subject == "user-123"   # JWKS fetched with k1
    idp.add_key("k2")                                          # issuer publishes a new key
    assert verifier.verify(idp.token(kid="k2")).subject == "user-123"  # one refetch picks it up


def test_unknown_kids_cannot_force_jwks_fetch_storm(idp) -> None:
    verifier = idp.verifier()
    verifier.verify(idp.token())
    rogue = LocalIssuer()
    for i in range(20):
        rogue.add_key(f"x{i}")
        with pytest.raises(InvalidToken):
            verifier.verify(rogue.token(kid=f"x{i}"))
    assert idp.jwks_fetches <= 2  # initial fetch + at most one cooldown-limited refresh


def test_garbage_token_rejected(idp) -> None:
    with pytest.raises(InvalidToken):
        idp.verifier().verify("not-a-jwt")


def test_unverified_contact_and_unknown_locale(idp) -> None:
    p = idp.verifier().verify(idp.token(email_verified=False, locale="fr"))
    assert p.contact_verified is False and p.preferred_language is None


def test_missing_configuration_fails_closed(monkeypatch) -> None:
    monkeypatch.delenv("OIDC_ISSUER", raising=False)
    monkeypatch.delenv("OIDC_AUDIENCE", raising=False)
    with pytest.raises(IdentityNotConfigured):
        OidcSettings.from_env()
