# Round 23 — Push Delivery Foundation (2026-10-29)

**Verdict: ADVANCED** · WP-0026 · S-E8-03 complete · activation **BLOCKED_BY_EXTERNAL_AUTHORITY** (EAS project id + Expo access token)

The request "start the notifications" was repeated after WP-0025 had already delivered in-app notifications. The operator chose **push delivery foundation**.

## Delivered

| Piece | What it does |
| --- | --- |
| **Phones** (`outbox.push_device`, `POST /push-devices`, `/push-devices/unregister`) | <ul><li>A phone registers its Expo token. The format is checked by the API and the DB.</li><li>A token has **one live owner**: a phone that changes hands stops receiving for the old account.</li><li>At most **5** live phones per account.</li><li>Sign-out unregisters only my phone; someone else's token is ignored silently.</li><li>The token is **never written to the audit trail**.</li></ul> |
| **Dispatcher** (`python -m proptech_api.notifications.dispatch`) | <ul><li>Each notice is delivered **at most once** (SKIP LOCKED per notice; terminal states final in the DB) to the recipient's live phones **registered before the notice**, so turning push on never replays the backlog.</li><li>Text is **one generic line** in the account language, "ທ່ານມີການແຈ້ງເຕືອນໃໝ່" / "You have an update". The only data is the notification id, so no content appears on a shared lock screen.</li><li>Skips:<ul><li>**READ** (opened in the app already);</li><li>**STALE** (older than 24 h);</li><li>**NO_DEVICE**.</li></ul></li><li>A phone the provider no longer knows is revoked.</li><li>Network or rate-limit failures back off at 2, 4, 8 and 16 min, then **FAILED** after 5 attempts. Permanent refusals fail at once.</li><li>A refused credential **halts the run** and keeps everything PENDING.</li></ul> |
| **Switched off** | Without `PUSH_PROVIDER=expo` **and** `EXPO_ACCESS_TOKEN`, the worker exits and touches nothing. Nothing is marked sent, nothing is dropped. |
| **Expo adapter** | Bearer-authenticated JSON over stdlib `urllib`, so no new Python dependency. It maps tickets, 401/403, 5xx, network errors and ticket-count mismatches. |
| **Mobile** | <ul><li>**Notify me on this phone** on the account screen.</li><li>Permission is asked **only when the person turns it on**.</li><li>The token is kept in the Keychain/Keystore.</li><li>Turning it off must reach the server, or it stays on.</li><li>**Sign-out forgets the phone** (new `AuthProvider` before-sign-out hook, run while the session is still valid).</li><li>Tapping a push opens the inbox.</li><li>A build without `EXPO_PUBLIC_EAS_PROJECT_ID` requests nothing and says push isn't available yet.</li></ul> |

Dependency: `expo-notifications` **57.0.23**, the SDK 57 recommended version, released 2026-10-14 (15 days ago), pinned exactly.

## Verification evidence

| Check | Result |
| --- | --- |
| API push tests | **29** in `test_push_db.py` (added to CI db-tests). Covers registration rules, delivery, skips, revocation, backoff to FAILED, permanent refusal, the credential halt, terminal states, the backlog rule and the Expo adapter (HTTP faked). Includes a **two-session lock test** on committed data with `lock_timeout`, so a worker that waits instead of skipping fails fast |
| Server mutants | **21/22 killed.**<ul><li>First-run survivors were "stale while retrying", "revoked phone pushed" and "no row lock". Tests were added, and the no-lock mutant first **hung**, which led to the `lock_timeout`.</li><li>The remaining survivor, "halt commits instead of rolling back", is **equivalent**: nothing is written before the send.</li></ul> |
| Mobile | **8/8 mutants killed.** The "sign-out keeps the phone" survivor led to a new AuthProvider test, which proves the hook runs with a valid token before revocation. Mobile screen tests: push 6 new, auth 9 |
| API suite | **376** pass. Migration 0012 round-trips. The WP-0025 TRUNCATE test now uses CASCADE so its trigger is still exercised behind the new foreign key |
| Live checks (real API + DB, recording fake provider) | <ul><li>The worker without a credential exits 0 with 0 dispatch rows.</li><li>Registration works; a malformed token gets 422; another user's unregister is ignored.</li><li>A dispatch pass sent only the generic Lao line, only to the registered phone, and a second pass sent nothing.</li><li>**It also found the backlog burst**: 18 old notices were pushed at once when the phone was registered. This was fixed (only phones registered before a notice receive it) and pinned by a test and a mutant.</li></ul> |
| Web E2E | **54/54** on a freshly rebuilt CI-like DB, 2 workers. `reset_e2e_db.sh` is now a scratch tool for repeatable local runs |
| Clients | api-client 76, i18n 3, web 14; typecheck clean; Android and iOS bundles build with `expo-notifications` |

## Reusable learning

- **Live checks find what unit tests encode wrong.** The backlog burst was correct by the spec I wrote and wrong for a person turning push on.
- **Lock tests need a lock timeout.** Without one, the mutant that removes the lock hangs instead of failing.

## Open items

- **Activate push:**
  - the operator provides the EAS project id, which goes into the mobile build;
  - the operator provides an Expo access token, which goes to the worker's secret store;
  - the worker is deployed as a service (Stage 11).
- **Expo push receipts:** second-stage delivery confirmation.
- Unchanged: FR-NTF-01 PRD amendment, C-6, C-7, C-8 / EF-08 (SMS), C-9, EF-11, EF-13–16, TCP-C1, TCP-C3; valuer licensing.

## Next action

1. **Android emulator leg in CI (TCP-C1).** It would also exercise the push permission flow.
2. **Separate dev smoke accounts.** Partly addressed: `reset_e2e_db.sh` gives local E2E a clean database.
3. **Valuer role**, pending the licensing fact.
