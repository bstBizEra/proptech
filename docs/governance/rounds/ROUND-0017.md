# Round 17 — Mobile Asset Screens (2026-10-28)

**Verdict: ADVANCED** · WP-0020 · S-E4-05 complete (mobile parity for assets, deeds and link requests; documents view-only)

## Delivered

| Screen | What the customer can do on Android / iOS |
| --- | --- |
| **My assets** (`/assets`) | See each asset with: deed number, area, district and province, and own role and status. Open an asset, register a new one, or go to link requests |
| **Asset detail** (`/assets/[id]`) | See the parties, the deed as captured with consistency warnings, and the **nine review states**. Correct the deed while no section is verified; once any section is VERIFIED it is locked. Open deed images and site photos through 60 s signed URLs; files rejected by the scan cannot be opened |
| **Register** (`/assets/new`) | Three steps: **who and what** (holder: myself, plus companies with a VERIFIED mandate only; role; type; name). Then **where**: the existing map picker, embedded, with GPS, suggest → confirm, and villages. Then **deed**: Sections 01–08, optional sections folded to keep the phone form short. A deed already on PropTech is explained in Lao and turns into **Request to be linked** |
| **Link requests** (`/assets/requests`) | Send a request (deed number, holder, role), see only your own request and its status, withdraw it, and open the asset once linked |

**Shared:** the deed draft → API payload rules now live in `@proptech/api-client/deed`, used by both web and mobile. The rules: blanks become null, never zero; a spouse has no share; a lease needs an end date; the deed number must be 15 digits. Web and phone cannot drift apart.

## Verification evidence

| Check | Result |
| --- | --- |
| Mobile screen tests | **32/32**, 11 new: portfolio, detail, correction payload, lock, documents, not-mine = 404, the three steps, VERIFIED-only company, no profile, duplicate → request, requests send / withdraw / open / unknown number |
| Mutation testing | **8/8 killed**: locked-deed edit, opening an infected file, submit without a valid deed, CLAIMED company offered, malformed number sent, spouse share field, spouse share in the payload, lease without an end date |
| Shared client | api-client **61** (+13: deed rules, asset, request and document paths) |
| **Live smoke** (shared client → real API, real Keycloak tokens) | **10/10**: register → portfolio → nine states → documents → correct → duplicate = errTitleTaken → second user requests (no asset ID, 404 on the asset, hidden from the owner) → withdraw |
| Web regression (deed form moved to the shared package) | Playwright **42/42**; typecheck clean; web 14, i18n 3 |
| Native bundles | Android and iOS Hermes bundles build and contain the new screens |

**Limitation:** the screens have not been run on a physical or emulated device in this environment (TCP-C1 device leg, open since Round 8).

## Open items

- **Document upload on mobile** (deed photos by camera, files): needs new native modules and a capture-privacy design (EXIF location, on-device copies). This is the next mobile WP.
- Dates are typed as YYYY-MM-DD; the API validates them. A native date picker is to follow.
- Unchanged: C-7, C-8, C-9, EF-13–16, TCP-C1, TCP-C3.

## Next action

1. **VS-2 valuation** on verified assets: the indicative range with confidence and limitations (FR-VAL).
2. **Mobile deed capture**: camera and file upload into the existing evidence pipeline.
3. **Notifications** for decided claims and requests.
