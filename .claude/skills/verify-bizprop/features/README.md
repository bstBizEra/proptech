# BizProp+ web verification map

This folder is the maintained source for verifying what a BizProp+ web user can do. Read the index, then use the feature file as the recipe. Every recipe drives an existing spec in `apps/web/e2e/` through `verify.ps1 drive`.

## Baseline preconditions

- `verify.ps1 doctor` says `verdict : READY`, and you know whose instance it is (see SKILL.md, Isolation).
- `infrastructure\compose\.env` exists in this checkout or the main checkout (`local-windows.ps1 setup` ran once).
- Reference data is loaded: doctor's `reference provinces` is above 0. The valuation spec uses Attapeu / Sanamxay, and the asset spec uses Champasak / Khong.
- Dev users from `infrastructure/keycloak/dev/proptech-users-0.json` share one password, `PROPTECH_DEV_USER_PASSWORD`:
  - customers: `noy.test` (verified), `somchai.test` (verified), `unverified.test` (email not verified)
  - platform admins: `admin.test`, `admin2.test`
  - valuation officers: `valuer.test`, `analyst.test` (made officers by the E2E global setup)

## Driving conventions

- Run each spec from its first test. Specs are serial and pass state (the asset id, the zone, the first valuation) from one test to the next.
- The UI is in Lao by default. Specs find fields by their Lao labels and by `data-testid`. Keep those strings exactly as written.
- Deed numbers and record names are unique per run, from the clock, so a run never collides with an earlier one. Leave the created rows in place.
- Drive desktop only. The mobile-web project skips these specs on purpose (they share IdP and database state).

## Proof and skip reporting

- Report the action and the resulting state: the screenshot of the result page, plus the matching row in `db-rows.txt`.
- Name the feature ID, the spec, the `-Grep` used and the instance driven (from `doctor.txt`) with every result.
- A test Playwright skipped (for example "PROPTECH_DEV_USER_PASSWORD not set") is not verified. Report it as skipped, with the reason.
- If a precondition is missing (no reference data, no valuer role), report the failure and the reason. Never edit a spec to make it pass.

## Feature entry contract

Each feature file has an H1 title and one paragraph on the user-visible behavior, then exactly four H2 sections in order: `Sub-features`, `How to get to it (user POV)`, `Driving it with verify.ps1`, `Gotchas`.

## Features

- [Sign in](./sign-in.md) covers Keycloak sign-in with PKCE, account status, language, sign-out, the open-redirect guard and lockout.
- [Register an asset](./register-asset.md) covers registering land with a Lao title deed through the form, uploading the deed image, editing and archiving.
- [Indicative valuation](./indicative-valuation.md) covers the owner's request, the result page (value, range, confidence, disclaimer), supersession and access.
- [Professional review](./professional-review.md) covers a valuation that needs a professional: proposal, maker-checker approval, and decline.
- [Company documents](./company-documents.md) covers company and role evidence uploads, malware scanning and the admin's decision.
