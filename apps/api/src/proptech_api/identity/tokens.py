"""Bearer access-token validation against the configured OIDC issuer (ADR-0001 §2).

Fail-closed rules: exact issuer, required audience, asymmetric algorithms only,
`exp`/`nbf`/`iat` with bounded leeway, `sub` required, and ID/refresh tokens are
never accepted as bearer tokens. The verifier is provider-neutral: Keycloak,
bOPEN or any OIDC issuer works by configuration.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache

import jwt

ALLOWED_ALGORITHMS = ["RS256", "ES256", "PS256"]
LEEWAY_SECONDS = 30
# Keycloak marks token kinds in `typ`; RFC 9068 access tokens use header typ "at+jwt".
REJECTED_TOKEN_TYPES = {"ID", "Refresh", "Logout", "Offline"}


class IdentityNotConfigured(RuntimeError):
    """OIDC settings are missing: protected endpoints must fail closed (503)."""


class InvalidToken(ValueError):
    """Token failed validation (401). The message is safe to log, never to echo secrets."""


@dataclass(frozen=True)
class Principal:
    issuer: str
    subject: str
    roles: frozenset[str]
    contact_verified: bool
    preferred_language: str | None
    second_step: bool = False             # this sign-in included an authenticator code (WP-0157)
    second_step_needed: bool = False      # staff roles were held back because it did not (identity/staff.py)


@dataclass(frozen=True)
class OidcSettings:
    issuer: str
    audience: str
    jwks_url: str

    @staticmethod
    def from_env() -> OidcSettings:
        issuer = os.environ.get("OIDC_ISSUER", "").rstrip("/")
        audience = os.environ.get("OIDC_AUDIENCE", "")
        if not issuer or not audience:
            raise IdentityNotConfigured("OIDC_ISSUER and OIDC_AUDIENCE must be set")
        # Default is Keycloak's path; any issuer can override with its discovery jwks_uri.
        jwks_url = os.environ.get("OIDC_JWKS_URL") or f"{issuer}/protocol/openid-connect/certs"
        return OidcSettings(issuer=issuer, audience=audience, jwks_url=jwks_url)


class TokenVerifier:
    def __init__(self, settings: OidcSettings, jwk_client: jwt.PyJWKClient | None = None) -> None:
        self.settings = settings
        # Keys are cached; an unknown `kid` triggers one refetch (key rotation).
        self.jwk_client = jwk_client or jwt.PyJWKClient(
            settings.jwks_url, cache_keys=True, lifespan=300, timeout=5
        )

    def verify(self, token: str) -> Principal:
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError as exc:
            raise InvalidToken("malformed token") from exc
        if header.get("alg") not in ALLOWED_ALGORITHMS:
            raise InvalidToken("algorithm not allowed")
        try:
            signing_key = self.jwk_client.get_signing_key_from_jwt(token)
        except jwt.PyJWKClientError as exc:
            raise InvalidToken("signing key not found") from exc
        try:
            claims = jwt.decode(
                token,
                key=signing_key.key,
                algorithms=ALLOWED_ALGORITHMS,
                audience=self.settings.audience,
                issuer=self.settings.issuer,
                leeway=LEEWAY_SECONDS,
                options={"require": ["exp", "iat", "iss", "sub", "aud"]},
            )
        except jwt.PyJWTError as exc:
            raise InvalidToken(type(exc).__name__) from exc
        if claims.get("typ") in REJECTED_TOKEN_TYPES:
            raise InvalidToken("not an access token")
        roles = claims.get("roles") or []
        if not isinstance(roles, list) or not all(isinstance(r, str) for r in roles):
            raise InvalidToken("malformed roles claim")
        amr = claims.get("amr")
        return Principal(
            issuer=claims["iss"],
            subject=claims["sub"],
            roles=frozenset(roles),
            contact_verified=bool(claims.get("email_verified") or claims.get("phone_number_verified")),
            preferred_language=claims.get("locale") if claims.get("locale") in ("lo", "en") else None,
            second_step=isinstance(amr, list) and "otp" in amr,
        )


@lru_cache(maxsize=1)
def default_verifier() -> TokenVerifier:
    return TokenVerifier(OidcSettings.from_env())
