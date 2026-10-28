# Round 9 — Sign-in with OIDC on Web and Mobile; C-2 Closed (2026-10-28)

**Verdict: ADVANCED** · WP-0012 · ADR-0001 · BALLOT-0009 · Condition **C-2 CLOSED** (identity leg; naming leg closed Round 7)

## Decision (ADR-0001)

- PropTech is an OIDC **relying party and resource server only**: no passwords, no local identity authority (TF-001 §17 holds).
- The code is **provider-neutral**: issuer, audience and client ids are configuration.
- **Keycloak 26.8.1** is the reference IdP for dev, CI and the pilot.
- **Production IdP selection is reserved to the operator**: TF-001 classifies it as a system-of-record change. This blocks production activation only.

## Delivered

| Layer | What |
| --- | --- |
| IdP | `infrastructure/keycloak`: realm with `proptech-web` (confidential BFF, PKCE S256) and `proptech-mobile` (public, PKCE S256); `proptech-api` audience; flat `roles` claim (`customer` default); **lockout 5 failures / 15 min**; password policy; 5-min access tokens; refresh rotation. Secrets come from `${ENV}` placeholders. Dev users live in a separate dev-only file. Compose service added |
| API | JWT validation (exact `iss`, `aud`, asymmetric algorithms only, time claims, `sub`, not ID/refresh tokens; 401 / 503 fail-closed). `GET/PATCH /api/v1/me`. **Migration 0003**: `identity_projection.account` (issuer + subject + status + language only) and **append-only `audit.audit_event`** (trigger blocks UPDATE, DELETE and TRUNCATE) |
| Web | Next.js **BFF**: `/auth/login` (PKCE + state + nonce), `/auth/callback`, `/auth/logout` (POST, revoke + RP logout), `/bff/*` proxy (bearer attached server-side, auto-refresh, Origin check on writes). Sealed httpOnly cookies, split in two to stay under the 4 KB limit. Header sign-in state; `/account` page |
| Mobile | `AuthProvider`: system-browser PKCE, refresh token in Keychain/Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), access token in memory only, rotation, shared refresh, revocation and end-session on sign-out. Account screen; header entry |
| Shared | `createAccountApi` (bearer middleware; no token means no request). `UNAUTHORIZED`/`FORBIDDEN` failures. Lao/English identity strings |

## Verification evidence

| Check | Result |
| --- | --- |
| API pytest without DB / with PostgreSQL | **83 + 2 skipped / 114 passed** (+20 token, +13 identity-DB) |
| Adversarial tokens | Rejected: wrong issuer (incl. prefix trick), wrong audience, expired, nbf, missing sub/exp, `typ` ID/Refresh, string `roles`, `alg=none`, HS256 with public material, unknown key. Key rotation accepted. A **JWKS fetch storm** from 20 unknown kids causes ≤ 2 fetches |
| Real Keycloak → API | Scripted PKCE login: verified user `ACTIVE` with `customer`; unverified user `PENDING_VERIFICATION`. Token sizes: access 1.5 KB / refresh 0.8 KB / ID 1.1 KB |
| Web vitest | **14**: sealed-cookie tamper/expiry/wrong key/opacity, 9 open-redirect vectors, config fail-closed |
| Playwright (real API + PostGIS + **Keycloak**) | **15/15**: 8 location + 7 identity. Identity journeys: sign-in/out, ACTIVE/PENDING, httpOnly opaque cookies, cross-origin PATCH 403, tampered cookie 401, external `returnTo` neutralised, forged callback refused, **lockout** |
| Lockout at the IdP (admin API) | `numFailures: 5`, `numTemporaryLockouts: 1`, `disabled: true`, lock window **900 s** → FR-REG-04 met |
| Mobile jest | **12** (8 new): PKCE exchange with verifier, keychain storage, relaunch restore + rotation, revoked token → clean sign-out, revoke + end-session URL, pending guidance, IdP error surfaced, **single-use code** |
| Typecheck (4 workspaces), web build, Android/iOS bundles | PASS |
| Secret scan (dev secrets vs repository) | 4/4 clean |
| Migration 0003 | Upgrade, downgrade to 0002 and re-upgrade on PostgreSQL 17 |

### Defects found and fixed in-round

1. **Keycloak ignored the default-role composite at import**, so `customer` was missing from tokens. Fixed by declaring the composite and the built-in roles explicitly. Found with the real-token check.
2. **Keycloak 26's user profile requires first and last name**: a user without them is stopped at "update profile" and gets no code. Dev users fixed. The registration form fields are follow-up S-E1-06.
3. **Auth-code double exchange on mobile.** An effect re-run could exchange a single-use code again; the second exchange fails and would sign the user out. A guard now handles each response once. The regression test fails without the guard (3 exchanges) and passes with it (1).
4. **The lockout test was satisfied by Keycloak's quick-login check** (3 rapid failures), not the 5-failure rule. Attempts are now paced, and the IdP readout confirms 5.
5. **The token cookie would exceed 4 KB once sealed.** Measured early and designed out (two cookies; logout by `client_id`).

## BALLOT-0009 (R2 — ADR-0001 identity mechanism)

Bound artifact: ADR-0001 plus WP-0012 code at this commit. Independent legs: CI and a real-IdP E2E.
Disposition: **APPROVED_WITH_CONDITIONS**. **C-2 closed.** New conditions:
- **C-7:** the operator selects the production IdP before Stage 12.
- **C-8:** Lao login theme and FR-REG-01 registration fields (mobile number) before the Stage 9 acceptance of E1.

## Measurement

| Metric | Before | After |
| --- | --- | --- |
| Open architecture conditions blocking user-bound slices | C-2 | none (C-7 gates production activation only) |
| Authenticated surface | none | web + mobile + API |
| Tests | 109 | 114 API + 47 client unit/component + 15 E2E = **176** |
| Audit spine (S-E8-01) | absent | live for account events; to be wired into every later mutation |

## Limitations

- The mobile sign-in has not run on a device (no emulator or macOS here).
- Keycloak login pages are English only.
- Email/SMS verification needs SMTP / EF-08. Until then a self-registered user stays `PENDING_VERIFICATION`.
- Consent recording belongs to VS-3.

## Next action

1. **VS-3 Profiles** on top of the account projection: individual and organization profiles with representative mandates (FR-PRO-01..03), consent record (FR-REG-01), the asset-creation gate on `ACTIVE`, and saving the confirmed location as the profile address.
2. **S-E1-05/06**: Lao Keycloak theme and registration fields (mobile number).
3. **Stage 4 closure (WP-0006)**: ADR-0001 exists, and the OpenAPI-drift and migration round-trip fitness functions run in CI. Remaining: ADRs for the stack, modular monolith and valuation determinism, then the gate ballot.
