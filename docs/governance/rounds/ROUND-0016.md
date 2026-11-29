# Round 16 — Claim-an-Existing-Asset Path (2026-10-28)

**Verdict: ADVANCED** · WP-0019 · S-E4-02 complete (all three FR-AST-02 paths)

## Delivered

| Part | What |
| --- | --- |
| Schema (migration 0008) | New relationship status `REQUESTED` and `origin` (`REGISTRATION` / `CLAIM_EXISTING`). The DB refuses REQUESTED on a registration row. The one-live-relationship index now covers REQUESTED. `ASSET_RELATIONSHIP` is a document subject. Downgrade tested |
| API | `POST /api/v1/asset-claims` (deed number + holder + role), `GET` my requests, `POST …/withdraw`. Admin REQUESTED → VERIFIED / REJECTED through the existing evidence-linked decision |
| Web | The "already registered" refusal now offers **Request to be linked**. `/assets/requests` has a new-request form, status, withdraw, evidence upload while pending, and "open asset" once linked. `/admin` has a second queue, **Requests to be linked**, with a badge for requests on existing assets |

## Privacy and control design

| Control | Rule | Proof |
| --- | --- | --- |
| Knowing a number reveals nothing | The answer carries only number, role and status; no asset code, ID or owner name until VERIFIED | DB test checks the response for asset code, ID, title ID and owner name; E2E checks the page |
| No access while pending | REQUESTED is not a live access grant for assets or documents | API 404 on the asset; E2E `asset-not-found` |
| Pending request is the requester's personal data | The owner does not see REQUESTED rows | DB + E2E |
| Probing is bounded | **Every** attempt, hit or miss, is audited (`ASSET_LINK_REQUESTED`) and counts toward 5/hour | Two misses exhaust a limit of 2 → the real request gets 429 |
| Requester evidence stays private | Visible to the requester and reviewers only; reviewers see the owner's deed alongside | DB test |
| Separation of duties | An admin cannot decide a request for themselves or for a company they represent | DB test 403. **Defect found and fixed this round**: before the `_admin_parties` check, an admin could verify their own request |
| Ownership needs a document | VERIFY of OWNER / CO_OWNER / BENEFICIAL_OWNER needs a cited stored document (WP-0017 rule, now on requests) | DB 422 on reference only; E2E Verify disabled until cited |

## Verification evidence

| Check | Result |
| --- | --- |
| API (real PostGIS + S3 + ClamAV) | **284 passed**, 12 new in `test_asset_requests_db.py` |
| Mutation testing | **9/9 killed**: response leak, owner visibility, REQUESTED access, counting misses, live-once, company mandate, evidence subject, admin SoD, DB constraint |
| Playwright | **42/42**, 5 new: the owner registers a deed naming a co-owner → the co-owner is refused, requests, uploads an ID, and has no access → the owner doesn't see it → the reviewer verifies citing the ID and the owner's deed → the co-owner is linked and sees both relationships |
| Typecheck; unit tests | Pass; api-client 48 (+2 error mappings), i18n 3, web 14, mobile 21 |
| Contract | OpenAPI and typed client regenerated; drift gate passes |

## Open items

- The owner is not yet notified of a verified link; this waits on notifications.
- Mobile request screens are planned.
- No new external items. C-7, C-8, C-9, EF-13–16 and TCP-C3 remain open.

## Next action

1. **Mobile asset screens**: portfolio, detail and requests.
2. **VS-2 valuation** on verified assets.
3. **Notifications** for decided requests and claims.
