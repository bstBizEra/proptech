---
name: verify-claim-archive
description: Model-check that nobody joins an archived asset when link requests, reviewer decisions and archive/restore run at the same time (TLA+ model of request_link, withdraw_request, decide_claim, require_active and _set_status). Use when a change touches those functions, the asset_relationship_live_once index, the transaction helper or the database isolation level, or when someone asks whether the claim/archive flow is race-free.
---

# Verify the claim/archive race

The API promises (WP-0062) that **nobody joins an archived asset**. A test sends one request at a time, so it never sees two transactions interleave. This check explores every interleaving of a small model of the code at PostgreSQL READ COMMITTED, the isolation level the API runs at because it sets none.

Files: `apps/api/formal/claim_archive/` has `ClaimArchive.tla` (the model), `check.sh` (runs it) and `expected.txt` (the outcome each run must have).

## Properties

| Property | Plain sentence | Harm if broken |
|---|---|---|
| `NoJoinWhileArchived` (P1) | A reviewer's VERIFIED decision never commits while the asset is ARCHIVED. | A person is linked to an asset its owner took out of use, against WP-0062; existing owners get an "ASSET_PARTY_ADDED" notice for a record they archived. |
| `NoRequestOnArchived` (P2) | `request_link` never leaves a REQUESTED row on an archived asset; it answers 409 TITLE_ARCHIVED. | A request no reviewer can approve sits in the queue, and the requester is told it was filed. |
| `OneLiveLinkPerParty` (P3) | A party has at most one live (REQUESTED, CLAIMED, VERIFIED) relationship with an asset, whatever the role. | Duplicate requests from one person for one deed; reviewers decide the same person twice. |

## Coverage record

The model describes these, as of **sync commit `2924c5e`** (the WP-0074 fix):

| Code | Model action |
|---|---|
| `apps/api/src/proptech_api/asset/requests.py` `request_link`, transaction 1 (match SELECT, TITLE_ARCHIVED) | `ReqMatch` |
| `request_link`, transaction 2 (SELECT status ... FOR SHARE -> TITLE_ARCHIVED, ALREADY_LINKED SELECT, INSERT, commit) | `ReqBegin`, `ReqLive`, `ReqInsert` |
| `requests.py` `withdraw_request` (UPDATE ... WHERE status = 'REQUESTED') | `Withdraw` |
| `apps/api/src/proptech_api/asset/admin.py` `decide_claim` (SELECT ... FOR UPDATE, `TRANSITIONS`, `require_active`, UPDATE, commit) | `RevLock`, `RevCheckActive`, `RevCommit` |
| `apps/api/src/proptech_api/asset/router.py` `require_active` (SELECT status ... FOR SHARE) | inside `RevCheckActive` |
| `router.py` `_set_status` for `archive_asset` / `restore_asset` (SELECT ... FOR UPDATE, `status == to` 409, UPDATE, commit) | `OwnerLock`, `OwnerCommit` |
| `apps/api/src/proptech_api/identity/access.py` `transaction` (no isolation level: READ COMMITTED) | the modelling rules at the top of the .tla |
| `database/migrations/versions/0022_one_live_link_per_party.py` index `asset_relationship_live_once` (asset, party) for live rows; `request_link` maps its violation to 409 ALREADY_LINKED | the unique check in `ReqInsert` |

To see whether a change touches covered code:

```bash
git diff --stat 2924c5e -- apps/api/src/proptech_api/asset/requests.py apps/api/src/proptech_api/asset/admin.py apps/api/src/proptech_api/asset/router.py apps/api/src/proptech_api/identity/access.py database/migrations/versions
```

Then open the diff of each listed function above. A change to other functions in these files does not need the model.

## Run it

Needs a JDK 11+ (`java` on PATH, `JAVA_HOME`, or `JAVA=...`) and the pinned `tla2tools.jar` (release v1.7.4, TLC 2.19; `check.sh` checks its sha256). Get the jar once:

```bash
mkdir -p ~/.tlaplus && gh release download v1.7.4 --repo tlaplus/tlaplus -p tla2tools.jar -D ~/.tlaplus
```

Run from the repo root (Git Bash on Windows works):

```bash
apps/api/formal/claim_archive/check.sh            # all six runs, about 15 s
apps/api/formal/claim_archive/check.sh main NoJoinWhileArchived   # one run
OUT=/tmp/ca apps/api/formal/claim_archive/check.sh # keep traces in /tmp/ca
```

Each line is `ok` or `MISMATCH`, then the variant, property, outcome, expected outcome, state count and trace file. Exit 0 means every outcome matches `expected.txt`.

- `main` = the code: `LockAssetOnJoin = TRUE` (since WP-0073, `require_active` and `request_link`'s second transaction read `asset.status` with `FOR SHARE`, so they wait for an owner's uncommitted archive) and `UniqueLivePerParty = TRUE` (since WP-0074, the live index key is (asset, party), so a second live row for a party fails and `request_link` answers 409 ALREADY_LINKED).
- `old` = both `FALSE`, the code before WP-0073 and WP-0074. It must keep failing P1, P2 and P3: that shows the check still catches each race.

Read every trace with the pstack `/statechart` skill. It tells a violation as its shortest path in plain words, and draws the state chart when a run passes.

## Findings

Do not weaken a property or the model to make a run pass.

1. **P1, a person could join an archived asset. Fixed in WP-0073.** Before the fix: owner starts `archive_asset` (row locked, not yet committed) -> a request is filed -> reviewer opens it in `decide_claim` and `require_active` reads ACTIVE (a plain SELECT does not wait for the owner's lock) -> owner commits ARCHIVED -> reviewer commits VERIFIED. 10 steps (`old`). `apps/api/tests/test_claim_archive_race_db.py` runs the same race on real PostgreSQL in the CI database job: it pauses the real `archive_asset` after its UPDATE, sends the real VERIFY, and requires that the request does not end VERIFIED on the archived asset. It failed before the fix and passes after.
2. **P2, a request could land on an archived asset. Fixed in WP-0073.** Before the fix: `request_link` transaction 1 sees ACTIVE -> owner commits ARCHIVED -> transaction 2 inserts REQUESTED without looking at the status again. 7 steps (`old`). `test_a_request_does_not_land_on_an_asset_archived_while_it_was_made` in the same test file runs this race on real PostgreSQL (WP-0076): it pauses `request_link` after transaction 1 read ACTIVE, archives the asset, and requires 409 TITLE_ARCHIVED with no request left. With the WP-0073 re-check removed it fails (REQUESTED on the archived asset, answer 201).
3. **P3, two live requests from one party. Fixed in WP-0074.** Before the fix: two `request_link` calls for one party with different roles both pass the ALREADY_LINKED SELECT before either inserts; the unique index was per role, so both inserts succeeded. 9 steps (`old`). In the code this needs two accounts acting for one party (two representatives of a company): one account's requests cannot overlap, because the paused request's foreign keys hold a key-share lock on the account row that the next request's `sync_account` reads `FOR UPDATE`. That serialization is a side effect, so the model does not rely on it. `test_a_company_cannot_keep_two_live_requests_for_one_asset` in the same test file runs the company race on real PostgreSQL. It failed before the fix (both roles live, second answer 201) and passes after (409 ALREADY_LINKED).

## Real bug or modelling error?

When a run gives an outcome that differs from `expected.txt`:

1. Read the trace with `/statechart`. Map every step to the code through the coverage table.
2. For each step, ask: does the code do this as one statement or commit, and could another transaction see the effect earlier? Under READ COMMITTED a plain SELECT sees only committed rows; `FOR UPDATE`, `FOR SHARE` and UPDATE take row locks and wait; `FOR UPDATE` waits for `FOR SHARE` holders.
3. If a step does something the code cannot (a read that the code makes under a lock, a write visible before commit), the model is wrong: fix the action and say so in the change.
4. If every step matches the code, it is a real bug. Report it with the steps in the code's words. Do not change product code unless asked.
5. `ERROR` means TLC did not finish (parse error, Java missing, exception). Read the `.out` file.

## When the covered code changes on purpose

1. Update the matching actions so each one still mirrors one statement or commit. Keep names from the code.
2. If the change adds a way to write `party_relationship.status` or `asset.status`, add an action for it.
3. Run `check.sh`. Update `expected.txt` only for outcomes the change is meant to change, and say why in the commit.
4. Prove the property can still fail: break the guard in a scratch copy (for example `IF asset = "ARCHIVED"` -> `IF FALSE` in `RevCheckActive` with `LockAssetOnJoin = TRUE`) and confirm the run reports VIOLATED. Drop the scratch copy.
5. Move the sync commit above forward only after you have confirmed that the model describes the code at the new commit.

## Scope

Verified: every interleaving of one asset, one party with two link requests (CO_OWNER, BORROWER), one reviewer decision (VERIFY or REJECT) per request, any number of withdrawals, and up to two archive/restore calls by the owner (`MaxToggles = 2`). On `main` that is 1,192 distinct states.

Left out: more assets, parties, reviewers or toggles; the CLAIMED path from `create_asset`; END decisions; the owners-only, open-valuation and If-Match checks in `_set_status`; the admin conflict checks, evidence and notifications in `decide_claim`; the hourly rate limit; Postgres deadlock detection and connection failures. A pass covers this model under these bounds, not the whole API.

## Evidence that each property can fail

Run at the sync commit on scratch copies of `ClaimArchive.tla`:

| Variant | Result |
|---|---|
| `old` (the code before WP-0073 and WP-0074), every run of `check.sh` | P1, P2 and P3 VIOLATED |
| `main`, `RevCheckActive` without the archived check (`require_active` removed) | P1 VIOLATED |
| `main`, `ReqMatch` and `ReqBegin` without the archived checks | P2 VIOLATED |
| `main`, only `ReqMatch` without TITLE_ARCHIVED | P2 PASS (the FOR SHARE re-check covers it) |
| `LockAssetOnJoin = TRUE`, `UniqueLivePerParty = FALSE` (the lock alone) | P3 VIOLATED, 316 distinct states |
| `old`, ALREADY_LINKED check and insert serialized | P3 PASS, 2,084 distinct states |
