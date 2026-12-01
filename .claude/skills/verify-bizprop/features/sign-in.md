# Sign in

A user signs in on the Keycloak page and returns to BizProp+ with a sealed session cookie (no token in the browser). The account page shows their status, the language choice is saved, and sign-out ends the session.

## Sub-features

- `auth-signed-out`: signed out, the header offers sign-in (`ເຂົ້າສູ່ລະບົບ`), `/account` shows `signed-out`, and `/bff/me` answers 401.
- `auth-sign-in`: a verified user signs in through Keycloak (PKCE) and lands on the requested page with status `ACTIVE`.
- `auth-language`: the `English` button is saved and survives a reload.
- `auth-sign-out`: `ອອກຈາກລະບົບ` ends the session.
- `auth-pending`: an unverified user gets status `PENDING_VERIFICATION` with guidance.
- `auth-open-redirect`: an external `returnTo` lands on the home page.
- `auth-csrf`: cross-origin writes and tampered sessions are refused.
- `auth-lockout`: five wrong passwords lock the account.

## How to get to it (user POV)

- The header link `ເຂົ້າສູ່ລະບົບ` on any page.
- Opening a signed-in page such as `/account`, which offers sign-in.
- `/auth/login?returnTo=<path>` (the specs use this to land on a given page).

## Driving it with verify.ps1

Preconditions:

- Doctor is READY, and `web /auth/login redirect` is 307.
- `noy.test` and `unverified.test` are not locked. The lockout test locks a throwaway user, not these.

- **Signed-out header and BFF.** Run `verify.ps1 drive -Spec auth -Grep "signed out"`. Pass: the screenshot shows the sign-in link.
- **Sign in, language, sign out.** Run `verify.ps1 drive -Spec auth -Grep "verified user signs in"`. Pass: `account-status` has `data-status="ACTIVE"`, the `pt_` cookies are httpOnly and not JWTs, `English` stays pressed after a reload, and `/bff/me` answers 401 after sign-out.
- **Whole feature.** Run `verify.ps1 drive -Spec auth`. All 7 tests pass.

## Gotchas

- Lockout is real Keycloak brute-force protection. Run the lockout test only as part of the whole spec. A user it locks stays locked for Keycloak's wait time.
- The open-redirect test has failed intermittently since WP-0063 (the sign-in background slows the Keycloak page). WP-0104 tracks it, so re-run it once before you report it as a regression.
- `PROPTECH_DEV_USER_PASSWORD` comes from the `.env` file through `local-windows.ps1 env`. When it is missing, every test is skipped, not failed.
