# Round 26 — Profile Onboarding Race Fix (2026-10-29)

**Verdict: ADVANCED** · WP-0029 · defect found in round 25, fixed and pinned

Operator request: "start the profile onboarding race fix".

## Constraint

| Item | Finding |
| --- | --- |
| Symptom | `PUT /api/v1/profile` returned **500** when two first-time saves for the same account arrived together. It was seen when parallel E2E specs onboarded the same dev user on a fresh database (round 25) |
| Who it hits | A customer onboarding on a phone and a laptop at once, or tapping **Save** twice on a slow connection. Common on mobile networks in Laos |
| Root cause | Check-then-insert. Both requests saw "no person yet"; both inserted a party and a person; the second hit `person_account_id_key` (unhandled `UniqueViolation`). The loser rolled back, so **no orphan or duplicate was committed**. The customer saw an error instead of a saved profile |
| Rest of the onboarding path | Account sync (`ON CONFLICT` + re-read) and consent acceptance (`ON CONFLICT DO NOTHING`) were already race-safe. Only the profile save needed fixing |

## Fix

`put_profile` now locks the caller's account row (`SELECT … FOR UPDATE`) before it checks for an existing person.
- Saves for one account run one at a time; the second waits, then **updates** what the first created.
- Lock order is always account first, then party and person. The account row is otherwise written only by account sync in its own short transaction.
- Contention is per account only.

No schema, contract or data change.

## Verification evidence

| Check | Result |
| --- | --- |
| Reproduction (before the fix) | New two-session test on committed data: the phone holds an uncommitted first save while the laptop saves in a thread. Before the fix the laptop got `UniqueViolation … person_account_id_key`, the same error as the E2E 500 |
| After the fix | Both saves succeed. **One** person (the later save's name stored), **one** party, audit `PERSON_PROFILE_CREATED` then `PERSON_PROFILE_UPDATED` |
| Mutants | **3/3 killed:** lock removed (the reproduction), `FOR SHARE` instead of `FOR UPDATE`, lock taken after the existence check |
| Profile suite | 25 pass (`test_profiles_db.py`, already in CI db-tests) |
| API suite | **394** pass (392 + the race test + the WP-0029 governance-contract case) |

## Reusable learning

- **Check-then-insert needs a lock or a conflict clause.** The two neighbouring first-time writes already had one; the profile save was the outlier. Reviewing siblings is part of fixing one.
- **A concurrency test must hold a real uncommitted transaction.** Two sessions on committed data, with a lock timeout, reproduce what the shared-connection test client never can.

## Next action

1. **WP-0027 Android emulator leg:** iteration 3 (disk fit) is in CI.
2. Then WP-0028 and WP-0029 move to DONE when CI is green on the head.
3. Unchanged open items: valuer licensing, push activation, FR-NTF-01 PRD amendment, EF-11, C-6 to C-9, TCP-C1, TCP-C3.
