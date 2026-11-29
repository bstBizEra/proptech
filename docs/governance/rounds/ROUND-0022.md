# Round 22 — In-App Notifications (2026-10-29)

**Verdict: ADVANCED** · WP-0025 · S-E8-02 complete · new requirement FR-NTF-01 PROPOSED (PRD amendment pending)

## Delivered

| Who is told | When | Opens |
| --- | --- | --- |
| The person who registered an asset | Their claim is verified, rejected or ended | The asset (only if verified) |
| The person who sent a link request | It is accepted or refused | The asset if accepted; **the request list if refused** (never the asset) |
| **Everyone already linked to the asset** | Someone new is verified on it through a link request | The asset, so a wrongful link is seen at once (AB-01; deferred in WP-0019) |
| The company representative | Their mandate is verified, rejected or revoked | The company (only if verified) |
| The person who requested a valuation | A reviewer issues or declines it | The result. A **returned** proposal stays internal; nothing is sent |

- **Web:** the header shows **Notifications** with an unread count. `/notifications` lists them newest first. Opening one marks it read and goes to the details. There is also **Mark all as read**.
- **Mobile:** the same, from the account screen (with the count) and an inbox screen.

**Privacy by construction:**
- A row holds codes only: kind, outcome and at most one link. Every word comes from the Lao/English catalog, never from a reviewer's notes.
- A link is attached only on an openable outcome. This is enforced twice: in code, and by a database CHECK.
- Only the recipient can list or mark a notification; someone else's is a 404.
- Rows are append-only. The only permitted change is setting `read_at`, once (enforced by a trigger).
- Each notification is written in the same transaction as its decision. If writing it fails, the decision is rolled back.

**Not built (external dependencies):**
- **Push notifications:** needs the Expo/EAS project credentials and device-token storage.
- **SMS and email:** wait on C-8 / EF-08 (provider, sender ID, consent wording).
- The table is shaped so a future dispatcher can deliver from it unchanged.

## Requirement status (not invented)

The PRD has no notification requirement; the technology freeze plans a `notification` module (in-app, email, SMS).

This round adds **FR-NTF-01** to the RTM as **PROPOSED**. The authority is the operator directive of 2026-10-29. The PRD text amendment needs the product ballot, just as PRD v1.1 did.

## Verification evidence

| Check | Result |
| --- | --- |
| API notification tests | **13** in `test_notifications_db.py` (added to CI db-tests):<ul><li>a refused request names no asset (neither id nor code appears in the response);</li><li>an accepted request links to the asset;</li><li>the owner is told when someone is linked;</li><li>the requester is never told twice, even through their own company;</li><li>a party whose link ended is not told;</li><li>a decision rolls back if its notification fails;</li><li>mandate and review notices, and none on RETURN;</li><li>only the recipient can read or mark;</li><li>DB CHECKs and trigger refuse links on refusals, edits, deletes, truncation and a second read;</li><li>`notify` is idempotent.</li></ul> |
| Mutation testing | **20/20 killed** (15 server, 5 client and mobile). The first run of the owner-notice mutants had two survivors ("requester told twice", "ended parties told"); the two tests above were added to kill them |
| API suite | **348** pass on the final code (+15 since Round 21: 13 notification tests and 2 more). Migration 0011 round-trips |
| Shared client | api-client **75** (+2: routing and catalog keys) |
| Mobile screen tests | **62/62** (9 new: catalog messages, unread marking, open → read → details, refusal → request list, no extra read call, failed read keeps the person on the screen, mark all, empty inbox, unread count on the account link) |
| Web E2E | Locally **47/54**. The two new inbox journeys pass:<ul><li>the co-owner's inbox shows the accepted request, which opens the asset and is then read; mark all read clears the count;</li><li>the owner's inbox shows "someone new was verified", and never the request.</li></ul>The 2 failures and their 5 dependents are the **AB-03 daily cap** on the long-lived dev DB: noy.test and somchai.test had 20 and 10 valuations in the last 24 h, and a 429 is confirmed in both page snapshots. CI runs on a clean DB |
| Live smoke (native client → real API) | **4/4**: the E2E decision is in the inbox; shared href and key resolve; another person marking it → 404; read all → 0 unread |
| Native bundles | Android and iOS build |

## CI on `de6f9ff` (Web E2E red) and follow-up

CI E2E on `de6f9ff` failed two admin-queue assertions:
- `admin-assets`: noy's claim missing from the queue;
- `valuation`: the review case missing from `queue-valuations`.

Both queue requests answered 200.

**Locally:**
- A clean CI-like database with 2 workers passed **54/54**.
- Under 4 workers I reproduced a **real race in this round's own test**: the inbox test took the *newest* notification, but parallel specs decide for the same accounts. It is fixed:
  - each notice carries `data-href`;
  - the test selects the one leading to this run's asset;
  - the global "mark all read → no count" assertion was dropped (covered by the API and screen tests).
- Re-runs at 4 workers then passed the inbox tests. The only failures left were accumulated rate limits on a reused database: AB-03 and the invitation-accept throttle.

**Not reproduced:** the two admin-queue misses. The same `admin-assets` miss happened on `23432cc`, before notifications existed. The CI failure step now prints 600 lines of the API log, so a recurrence shows what each queue request returned.

## Reusable learning

- **Enforce a privacy rule in two layers, and give each layer a mutant.** Here the link-on-refusal rule lives in both `notify()` and a DB CHECK. Each mutant killed shows its own layer is live, but because the layers overlap a killed mutant does not prove the other layer is needed. Candidate pattern for later outbox producers.
- **A guard that the API's own rules make unreachable still needs a reachable test.** "One live link per party and asset" hid the requester-exclusion guard. Only the company-holder path reaches it.

## Open items

- FR-NTF-01 PRD amendment (product ballot).
- Push delivery: Expo/EAS credentials.
- SMS: C-8 / EF-08.
- Retention for read notifications.
- Unchanged: C-6, C-7, C-9, EF-11, EF-13–16, TCP-C1, TCP-C3; valuer licensing.
- **Dev environment:** reset the long-lived dev DB, or give live smokes their own accounts, so local E2E isn't blocked by AB-03 (learning from Round 20, second occurrence).

## Next action

1. **Separate smoke accounts** in the dev realm. A small, eligible fix for the recurring AB-03 collision.
2. **Android emulator leg in CI (TCP-C1)**: sign-in, map picker, camera capture and inbox.
3. **Valuer role** separate from platform admin, pending the licensing fact.
