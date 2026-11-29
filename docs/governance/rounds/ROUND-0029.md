# Round 29 — Lao Sign-in Pages (2026-10-31)

**Verdict: ADVANCED** · WP-0032 · S-E1-05 complete · NFR-I18-01 → PARTIAL (sign-in done) · CI verification **BLOCKED_BY_DEPENDENCY** (GitHub Actions has not started any workflow since 29 Oct 16:28)

Operator directive: "continue build this WebApp & Mobile App".

## Constraint selection

| Candidate (open backlog) | Serves | Blocked by | Chosen |
| --- | --- | --- | --- |
| **S-E1-05 Lao login theme** | Every web and mobile user, at every sign-in | Nothing | **Yes**. The apps default to Lao, but the sign-in pages were English only (open item in ADR-0001) |
| S-E1-06 registration fields + SMS OTP | Registration | EF-08 (SMS provider, external) | No |
| S-E1-03 contact verification | Registration | EF-08 / SMTP (external) | No |
| S-E3-03 reference-data admin endpoints | Staff | — | Later: lower user value |

## Delivered

| Piece | What it does |
| --- | --- |
| **Theme** `infrastructure/keycloak/themes/proptech` | <ul><li>Extends Keycloak's `keycloak.v2` login pages and keeps their styles.</li><li>Declares `lo` (not a built-in Keycloak locale) before `en`.</li><li>92 Lao messages for every sign-in journey: sign in, forgotten password, password update and policy errors, email verification, expired page, errors, sign out. Untranslated keys fall back to English.</li></ul> |
| **Lao font** | Noto Sans Lao 400/700 WOFF2, vendored from `@fontsource/noto-sans-lao` 5.3.0 (OFL-1.1, released 2026-07-19), limited by `unicode-range` to Lao; a taller line height for stacked vowels and tone marks |
| **Realm** | `supportedLocales: lo, en`, `defaultLocale: lo`, `loginTheme: proptech`. The page's language switcher shows ລາວ / English |
| **Wiring** | Compose and CI mount the theme read-only. The web BFF already sends `ui_locales` from the person's choice; the mobile app sends `lo en`, and the switcher covers English |

## Verification evidence

| Check | Result |
| --- | --- |
| Static theme checks | **96** in `test_login_theme.py`, run by CI api-tests: theme and realm wiring; every key is a real Keycloak 26.8.1 key; each message is Lao text with the same placeholders as the English original; no lone apostrophes; the fonts are WOFF2 with their licence |
| Mutants | **8/8** killed: dropped placeholder, lone apostrophe, English value left in, misspelt key, Lao removed from the locales, parent styles dropped, realm theme reverted, default locale reverted |
| Live Keycloak | <ul><li>`ui_locales=lo` renders `lang="lo"`, a Lao title and a Lao button; `en` renders English.</li><li>CSS 200, font 200 (8.7 kB).</li><li>Wrong credentials show "ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ." with no English.</li></ul> |
| Web E2E (real Keycloak, BFF, API, PostGIS, S3, ClamAV) | **66/66**. The new `login-language.spec.ts` runs on desktop and mobile-web viewports: Lao by default with the font loaded, Lao error, English on request, the switcher, and a round trip back into PropTech. Every other spec now signs in through the Lao pages |
| API suite | **502** pass (404 + 96 theme checks + governance cases) |
| CI | Not run: Actions has not started any workflow since 29 Oct 16:28 (account-level block suspected; PR comment 6492985204) |

## Risks and open items

| Class | Item | Release condition |
| --- | --- | --- |
| Language / legal | Lao wording on sign-in pages is unreviewed | Native-speaker review (TCP-C3) |
| External | Registration and verification pages in Lao | With S-E1-06 when EF-08 (SMS) / SMTP exist |
| Platform | CI cannot run | Account owner clears the Actions block and re-runs |

## Reusable learning

- **Treat the identity provider's pages as product surface.** Every app screen can be in Lao while the very first page a person meets is English.
- **Check translations against the source, not by eye.** A per-key comparison with the upstream English catches dropped placeholders and MessageFormat apostrophes that would break a security page.

## Next action

1. When Actions runs again: verify and close WP-0027 to WP-0032.
2. Next build candidates, no external dependency:
   - S-E3-03 reference-data admin endpoints (audited);
   - notifying people when a staff role is granted or removed.
