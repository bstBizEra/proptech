# Round 11 — Admin Review Console and Representative Invitations (2026-10-28)

**Verdict: ADVANCED** · WP-0014 · VS-3 continued · S-E2-04 and S-E2-05 DONE

## Delivered

| Layer | What |
| --- | --- |
| DB (migration 0005) | `customer.representative_invitation`: role, **SHA-256 of the code** (unique), 4-character hint, status `PENDING / ACCEPTED / REVOKED`, expiry, accepted mandate. Checks: expiry after creation, and ACCEPTED ⇔ accepted mandate. `representative_mandate.invited_by_mandate_id` records provenance |
| API | `POST/GET /organizations/{id}/invitations`, `POST …/invitations/{inv}/revoke`, `POST /invitations/accept`. Admin: `GET /admin/mandates?status=`, now with organization level and inviter; new `GET /admin/organizations?level=` queue with verified/live representative counts; new `GET /admin/decisions?subject_id=` history |
| Web | `/admin` console (role-gated; header link only for `platform_admin`) with two queues. Each item has decision history, mandatory evidence reference and reason, and Verify/Reject or Set level. The company page gets an **Invitations** panel: create (role + validity), the code is shown once with a copy button, list, cancel. `/invitations/accept` page; a "Have an invitation code?" link on the companies page. All strings Lao-first |
| IdP (dev/CI only) | `somchai.test` (second verified customer), `admin.test` (`platform_admin`) |

## Invitation design: privacy-safe, no person search

A VERIFIED representative creates a code and hands it over **out of band** (in person or by phone). PropTech sends nothing and offers no directory of people. The person who redeems the code gets only a **CLAIMED** mandate; an admin still verifies it, and the admin queue shows who invited them.

| Control | Proof |
| --- | --- |
| Only a VERIFIED representative can invite or cancel; a claimant cannot populate an organization; non-members get 404 | DB + E2E |
| 12-character Crockford base32 code (60 bits). Input is forgiving: case, separators, and O→0 / I,L→1 | Unit + E2E |
| Code shown once. Only its hash and a 4-character hint are stored, and it **never appears in the audit log** | DB test (searches the audit table for the code) |
| Single use, under a row lock; expiry 1 h – 14 d; cancellable | DB + E2E |
| The code dies when the inviter loses VERIFIED status | DB test |
| Wrong, used, cancelled and expired codes get a **byte-identical 404** (no oracle). Failures are audited and committed even though the answer is an error | DB test |
| Throttle: 5 failed redemptions per 15 minutes per account; then even a valid code returns 429 | DB test |
| At most 10 open invitations per organization | DB test |
| Accepting needs current consents, a verified contact and a personal profile; already-a-representative gets 409 and the code is not consumed | DB test |

**Mutation testing.** Each control was removed in turn and the suite re-run. **8/8 mutants killed**:

| # | Control removed | Killed by |
| --- | --- | --- |
| 1 | Only VERIFIED can invite | `test_only_verified_representatives_can_invite` |
| 2 | Inviter must still be VERIFIED | `test_code_dies_when_the_inviter_loses_verification` |
| 3 | Failed-attempt throttle | `test_failed_attempts_are_throttled` |
| 4 | Single use (status PENDING) | `test_expired_revoked_and_wrong_codes_get_the_same_answer` |
| 5 | Expiry | `test_expired_revoked_and_wrong_codes_get_the_same_answer` |
| 6 | Already-a-member check | `test_accept_preconditions` |
| 7 | Open-invitation cap | `test_open_invitations_are_capped` |
| 8 | Failure audit before 404 | `test_failed_attempts_are_throttled` |

## Verification evidence

| Check | Result |
| --- | --- |
| API pytest on dedicated PostgreSQL + PostGIS | **156 passed** (+16 invitations; the 24 profile tests moved onto shared fixtures in `tests/profiles_support.py`) |
| Migration 0005 | Upgrade, downgrade to 0004, re-upgrade |
| Playwright (real API + PostGIS + Keycloak 26.8.1) | **24/24**: 8 location, 7 identity, 3 company, **6 admin + invitation journey** |
| Typecheck (4 workspaces), unit tests (api-client 19, i18n 2, web 14, mobile 12), web build | PASS |
| OpenAPI contract regenerated; TS types regenerated | Drift gate passes |

The E2E journey: claimant registers a company and cannot invite yet; a non-admin is refused the console (UI and BFF 403); an admin verifies with evidence; the representative creates a code, which is gone after reload; the invitee fails with a wrong code, then joins with a lower-case, space-separated code and lands on the company as CLAIMED; reusing the code fails; the admin sees "invited by", verifies, and raises the company to IDENTITY_VERIFIED; the owner sees the new level and both representatives.

### Defects found and fixed in-round

1. **Shared test fixtures missing an import.** The fixture module extracted from the profiles tests lacked `TestClient`, so every profile test errored at setup. Fixed before any functional change was evaluated.
2. **The "verify your contact" message was specific to company registration.** It is now generic, because the same rule also guards accepting invitations.

## Decisions

- **Codes are handed over out of band.** Sending by SMS or email would need a delivery provider (not selected) and would put a bearer secret into third-party logs. Revisit with C-7/C-8.
- **Admins see TIN and registration number** in the queue. These are needed to check the registry; contact and ID data stay out of the queue.

## Next action

1. **Mobile** profile, company and invitation screens on the same API (S-E2-06).
2. **Evidence upload (VS-4)**, so decisions reference stored documents instead of free-text references.
3. **E4 assets**, gated on an ACTIVE account and, for company-owned assets, a VERIFIED mandate.
