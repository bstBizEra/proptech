"""Test-only OIDC issuer: RSA keys + a JWKS client that serves them from memory."""

from __future__ import annotations

import json
import time
from typing import Any

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from jwt.algorithms import RSAAlgorithm

from proptech_api.identity.tokens import OidcSettings, TokenVerifier

ISSUER = "https://idp.test/realms/proptech"
AUDIENCE = "proptech-api"


class LocalIssuer:
    def __init__(self) -> None:
        self.keys: dict[str, rsa.RSAPrivateKey] = {}
        self.jwks_fetches = 0
        self.add_key("k1")

    def add_key(self, kid: str) -> None:
        self.keys[kid] = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    def jwks(self) -> dict[str, Any]:
        out = []
        for kid, key in self.keys.items():
            jwk = json.loads(RSAAlgorithm.to_jwk(key.public_key()))
            out.append({**jwk, "kid": kid, "alg": "RS256", "use": "sig"})
        return {"keys": out}

    def token(self, *, kid: str = "k1", alg: str = "RS256", headers: dict | None = None, **overrides: Any) -> str:
        now = int(time.time())
        claims = {"iss": ISSUER, "aud": AUDIENCE, "sub": "user-123", "iat": now, "exp": now + 300,
                  "typ": "Bearer", "roles": ["customer"], "email_verified": True}
        claims.update(overrides)
        claims = {k: v for k, v in claims.items() if v is not None}
        return jwt.encode(claims, self.keys[kid], algorithm=alg, headers={"kid": kid, **(headers or {})})

    def verifier(self) -> TokenVerifier:
        issuer = self

        class Client(jwt.PyJWKClient):
            def fetch_data(self) -> Any:  # noqa: D401 — serve the in-memory key set
                issuer.jwks_fetches += 1
                return issuer.jwks()

        return TokenVerifier(OidcSettings(ISSUER, AUDIENCE, "https://idp.test/jwks"), Client("https://idp.test/jwks"))
