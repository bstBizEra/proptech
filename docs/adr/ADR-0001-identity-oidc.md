# ADR-0001 — Identity: provider-neutral OIDC; Keycloak as reference IdP

**Status:** ACCEPTED for build (BALLOT-0009, R2). The **production IdP selection is
RESERVED to the operator** as a system-of-record decision (TF-001 §18 "Change identity
authority → executive architecture approval"); recommendation below.
**Date:** 2026-10-28 · **WP:** WP-0012 · **Closes:** condition C-2 (identity leg; the
schema-naming leg closed in Round 7) · **Supersedes:** TF-001 §2/§9 "bOPEN SSO/OIDC" as a
*fixed* choice (bOPEN remains a valid issuer: nothing below is Keycloak-specific).

## Context

TF-001 froze "bOPEN SSO/OIDC; no PropTech-local password authority". Mandate §16
forbids importing bOPEN semantics, so C-2 reopened the choice. The PRD needs
registration, contact verification, account states and lockout (FR-REG-01..04).
TF-001 §17 still prohibits a PropTech-local identity authority, and that stays binding.

## Decision

1. **PropTech is a relying party and resource server only.** It never stores passwords
   and never issues credentials.
2. **API (FastAPI):** validates OAuth 2.0 bearer **access tokens** (JWT) against the
   configured issuer's JWKS. Rules:
   - The issuer must match exactly, and the audience `proptech-api` is required.
   - Only RS256/ES256/PS256 are accepted (no `none`, no HMAC, no algorithm confusion).
   - `exp`/`nbf`/`iat` are checked with 30 s of leeway, and `sub` is required.
   - ID and refresh tokens are rejected as bearer tokens.

   Missing configuration fails closed (503); bad tokens return 401 with
   `WWW-Authenticate: Bearer error="invalid_token"`.
3. **Local identity projection:** `identity_projection.account` keeps only
   `(issuer, subject)`, status, preferred language and timestamps. Profile data belongs
   to the profile domain (FR-PRO) under its own consent (Invariant 10). Status follows
   the token's verified-contact claims: `PENDING_VERIFICATION` → `ACTIVE` (FR-REG-02).
   Every transition writes to the **append-only `audit.audit_event`** (FR-AUD-01;
   UPDATE/DELETE are blocked by a trigger).
4. **Web (Next.js):** **Backend-for-Frontend.** The confidential client runs the
   Authorization Code + **PKCE (S256)** flow with `state` and `nonce` through
   `openid-client`. Tokens stay on the server: the browser holds only an **encrypted,
   httpOnly, SameSite=Lax** session cookie (JWE, A256GCM). API calls go through a BFF
   proxy that attaches the bearer and refreshes it on expiry. State-changing calls
   require a same-origin `Origin` header. `returnTo` accepts same-origin paths only, so
   there is no open redirect. Logout is RP-initiated (`id_token_hint`).
5. **Mobile (Expo):** **public client**, Authorization Code + **PKCE (S256)** in the
   system browser (`expo-auth-session` / `expo-web-browser`). There are no embedded
   WebViews and no client secret. The refresh token lives in Keychain/Keystore
   (`expo-secure-store`) and the access token in memory only. Redirect:
   `proptech://auth/callback`.
6. **Roles:** a flat `roles` claim (`customer` by default, `valuation_officer`,
   `platform_admin`). Authorization stays server-side and resource-based (TF-001 §9).
   Roles are coarse gates only.
7. **Reference IdP:** **Keycloak 26.8.1** (Apache-2.0, digest-pinned) runs in dev, CI
   and the pilot from `infrastructure/keycloak/`. Brute-force lockout is set to
   **5 failures / 15 min** (FR-REG-04). The password policy requires at least 10
   characters, not equal to the username or email. Access tokens last 5 minutes, with
   refresh-token rotation.

## Alternatives

| Option | Verdict |
| --- | --- |
| **Keycloak (self-hosted)** | **Recommended for production.** Open source, standards-complete, runs in-country (data residency), supports custom themes (Lao UI) and SMS OTP via SPI. Cost: operating it (HA + PostgreSQL) |
| bOPEN SSO/OIDC | Works unchanged if the operator selects it (set issuer/audience/client ids). Not assumed (Mandate §16) |
| Managed IdP (Auth0, Cognito, Entra ID…) | Least operations. Weaker on Lao localization, adds an offshore personal-data processor (Law No. 25/NA review) and per-MAU cost |
| PropTech-local passwords | **Rejected.** Prohibited by TF-001 §17; becomes a credential honeypot |
| SPA tokens in browser storage | **Rejected.** XSS exposure. BFF keeps tokens server-side |

## Consequences / open items

- **Operator decision (R3/system-of-record):** confirm Keycloak or name another production IdP. This blocks *production activation* only.
- **NFR-I18-01:** Keycloak has no Lao message bundle. **Resolved for sign-in by WP-0032:** the `proptech` login theme (`infrastructure/keycloak/themes/proptech`) extends `keycloak.v2`, declares `lo`, translates the sign-in journeys (other keys fall back to English) and vendors Noto Sans Lao; the realm defaults to Lao. Native-speaker review of the wording is open (TCP-C3).
- **FR-REG-02 contact verification:** email verification needs SMTP, and SMS OTP for Lao numbers needs EF-08 (provider + credentials). Until then the projection stays `PENDING_VERIFICATION` for unverified users. Asset creation will require `ACTIVE`.
- **FR-REG-01 consent:** the terms/privacy acceptance record belongs with the profile slice (VS-3). This ADR does not claim it.
- The web session cookie holds the tokens (encrypted). If cookie size becomes a problem, move to a Redis-backed session id (Redis is in the frozen stack).

## Amendment 1 — PropTech is the record for staff roles (2026-10-29, WP-0031)

**Decision (operator choice, 2026-10-29):** `valuation_officer` is no longer read from the identity provider. It counts only while an ACTIVE grant exists in `identity_projection.staff_role_grant` (migration 0013). Point 6 above still holds for `customer` and `platform_admin`.

| Rule | Enforced by |
| --- | --- |
| A grant is proposed by one platform admin and approved or rejected by a different one | API (`MAKER_CHECKER`) and a DB CHECK |
| Nobody proposes or approves a role for themselves | API (`SELF_GRANT`, `MAKER_CHECKER`) and DB CHECKs |
| Every grant starts as a proposal; only PROPOSED → ACTIVE/REJECTED and ACTIVE → REVOKED are possible; nothing is deleted | DB trigger |
| Any platform admin can revoke at once (removing access never waits for a second person) | API |
| The IdP claim for `valuation_officer` is ignored, so no grant bypasses the audited flow | `identity/staff.py` (`effective_principal`) |
| Only `valuation_officer` is grantable in PropTech; `platform_admin` stays IdP-only, so administrators never create administrators | DB CHECK on `role`; API schema |

**Why:** every valuation officer must be traceable to two named administrators and a reason, inside the audited system. An IdP claim can be added outside it.

**Rejected alternatives:**
- **IdP + PropTech union:** two places could grant the role, and the audit trail would only be complete for one of them.
- **PropTech calling the Keycloak Admin API:** this needs a new high-privilege service credential.

**Consequences:**
- Production go-live needs two named platform admins to grant the first valuation officers.
- Dev and CI grant `valuer.test` / `analyst.test` through the real API in the Playwright global setup (`admin.test` proposes, `admin2.test` approves).
- The realm's `valuation_officer` role is kept, but it is documented as not used for authorization.
