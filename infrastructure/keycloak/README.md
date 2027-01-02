# Identity provider (Keycloak) — reference OIDC IdP for development and test

Governed by [ADR-0001](../../docs/adr/ADR-0001-identity-oidc.md). PropTech is a
**standards-based OIDC relying party / resource server**; Keycloak is the reference
IdP used in development, CI and the pilot unless the operator selects another
production IdP (the code is provider-neutral: issuer, audience and client ids are config).

| Path | Loaded where | Contents |
| --- | --- | --- |
| `realm/proptech-realm.json` | every environment | realm `proptech`: clients `proptech-web` (confidential BFF, PKCE S256) and `proptech-mobile` (public, PKCE S256), audience `proptech-api`, flat `roles` claim, brute-force lockout 5 failures / 15 min (FR-REG-04), password policy, 5-min access tokens, refresh-token rotation |
| `dev/proptech-users-0.json` | **dev and CI only — never production** | test users: `noy.test` and `somchai.test` (verified customers), `unverified.test` (unverified), `lockout.test` (brute-force test), `admin.test` and `admin2.test` (`platform_admin`; two, so staff-role grants can be proposed by one and approved by the other), `valuer.test` and `analyst.test` (plain accounts: they become valuation officers through a grant in PropTech, which the web E2E global setup makes — the identity provider's `valuation_officer` claim is ignored since WP-0031), `candidate.test` (plain account the staff-roles E2E proposes, approves and revokes) |

Secrets are **never** in these files: Keycloak substitutes `${ENV}` placeholders at
import time. Required variables: `PROPTECH_WEB_CLIENT_SECRET`, `PROPTECH_WEB_ORIGIN`
(e.g. `http://localhost:3000`), and for dev users `PROPTECH_DEV_USER_PASSWORD`.

Mail server: `PROPTECH_SMTP_HOST`, `_PORT`, `_FROM`, `_STARTTLS`, and for a server that needs a login (WP-0157)
`PROPTECH_SMTP_AUTH=true`, `PROPTECH_SMTP_USER`, `PROPTECH_SMTP_PASSWORD`; `PROPTECH_SMTP_SSL=true` for port 465.

Second sign-in step (WP-0157): anyone with an authenticator app is asked for its code after the password, and the
access token then carries `amr: ["otp"]`. With `STAFF_SECOND_STEP=1` the API holds `platform_admin` and
`valuation_officer` back until it does; production sets it, development and CI leave it off. Resetting a forgotten
password by mail neither removes the authenticator nor signs the person in. For a lost phone, a realm administrator
checks who is asking, then removes the credential (the person sets up a new one on their next visit to a staff desk):
`kcadm.sh get users/<user id>/credentials -r proptech`, then
`kcadm.sh delete users/<user id>/credentials/<credential id> -r proptech`, then
`kcadm.sh create users/<user id>/logout -r proptech`.

The realm file is read only when the realm is first created. An existing realm needs the same changes by hand, or a
fresh import.

Login theme: `themes/proptech` (WP-0032) gives the sign-in pages in Lao (default) and English. Mount it at
`/opt/keycloak/themes/proptech` (compose and CI do). Messages are in `themes/proptech/login/messages/`;
`themes/reference/` holds the English originals the tests compare against — regenerate it when upgrading Keycloak.

Production gaps tracked in ADR-0001: SMS OTP for Lao
mobile numbers (EF-08), SMTP for email verification, Keycloak on PostgreSQL with HA.
