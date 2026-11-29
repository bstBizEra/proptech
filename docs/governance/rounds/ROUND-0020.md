# Round 20 — Mobile Valuation Screens (2026-10-28)

**Verdict: ADVANCED** · WP-0023 · S-E7-09 complete (mobile parity for indicative valuation and reviewed results)

## Delivered

| Screen | What the customer can do on Android / iOS |
| --- | --- |
| **Valuation panel** (on `/assets/[id]`, once a deed exists) | **Not eligible yet:** see exactly what is missing, each condition listed once, for example "relationship not verified" or "deed location not verified". No request button is offered. **Eligible:** answer the six site questions as chips. If more than one party may request, choose which one. **Request** stays disabled until all six are answered. Success opens the result; a refusal shows its reason. **History:** every earlier result, newest first. Figure and confidence show only when ISSUED, otherwise the outcome. Reviewed results are labelled and superseded results are marked |
| **Result** (`/valuations/[id]`) | The **indicative-only notice in Lao and English** on every result. When ISSUED: figure, range and confidence. Otherwise: the outcome and its reason (needs review, or declined by a reviewer with the reason code), and no amount. Also shown: inputs, zone and evidence count, the adjustment applied to each criterion, limitations, reproducibility flag and every version or digest. Someone else's result is a plain 404 |

**Shared:** the native client gains `valuationEligibility`, `valuations`, `requestValuation` (currency defaults to LAK) and `valuation`. `money()` (whole kip, cents for other currencies) moves from the web into `@proptech/api-client`, so web and phone format amounts identically. No API, schema or i18n change was needed: every label already existed.

## Verification evidence

| Check | Result |
| --- | --- |
| Mobile screen tests | **42/42**, 10 new: blocked list (de-duplicated, no request), six answers gate the request, party choice, refusal reason, history (type, outcome, superseded, no figure on review), issued result, review result, reviewer decline, irreproducible flag, 404 |
| Mutation testing | **14/14 killed**: Lao notice dropped, English notice dropped, request with unanswered questions, missing list not de-duplicated, figure shown in history for a review case, figure shown on a review result, irreproducible hidden, no party choice, currency not defaulted, 404 spins forever, review type unlabelled, error swallowed, superseded unmarked, adjustment rate hidden |
| Shared client | api-client **71** (+2: valuation paths and LAK default; `money()` formatting) |
| **Live smoke** (shared client → real API, real Keycloak tokens) | **13/13**: six questions with POI derived; bilingual notice; request → EV-TE6309J0 ISSUED 1,143,450,000 LAK, reproducible; history +1, newest first, previous result superseded and kept; re-read identical; reviewed figure 440,000,000 LAK (PROFESSIONAL_REVIEW, reproducible, not-a-certification); declined result has no figure (SITE_INSPECTION_NEEDED); other person's result, eligibility and request → 404; unknown criterion level → 422 |
| Web regression (`money()` moved to the shared package) | Typecheck clean; web 14, i18n 3. Playwright **49/52** locally. The 3 not passing are one test and its 2 dependents in `valuation.spec`: the **AB-03 daily cap** (10 valuations per account per 24 h; the dev DB held 16 for noy.test after the live smoke) refused the request with 429. The control behaved as designed. `valuation-review.spec`, which renders amounts through the shared `money()`, passed. A clean-database run is in CI on the pushed revision |
| Native bundles | Android and iOS Hermes bundles build and contain the new screens |

**Limitation:** the screens have not been run on a physical or emulated device in this environment (TCP-C1 device leg, open since Round 8).

## Reusable learning

- **Live smokes consume bounded quotas.** Smoke runs on the shared dev database count against per-account limits such as AB-03, so a later E2E run can be refused. Candidate guard: give each smoke its own dedicated account, or reset the dev DB before an E2E run. Not promoted; it needs a second occurrence.

## Open items

- Mobile document upload (camera and files) is still open from Round 17.
- C-6 (valuation methodology acceptance) still gates Stage 9 acceptance of any figure.
- Unchanged: C-7, C-8, C-9, EF-11, EF-13–16, TCP-C1, TCP-C3.

## Next action

1. **Mobile deed capture**: camera and file upload into the existing evidence pipeline (EXIF/location stripping, on-device copies).
2. **Notifications**: decided claims, requests and reviewed valuations.
3. **Device leg (TCP-C1)**: run the Expo build on an emulator in CI.
