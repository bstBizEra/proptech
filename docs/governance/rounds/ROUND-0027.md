# Round 27 — Separate Valuer Console (2026-10-29)

**Verdict: ADVANCED** · WP-0030 · CI verification **BLOCKED_BY_DEPENDENCY** (GitHub Actions runners unavailable since 09:26)

The operator repeated "start the valuer role separate from platform admin". The permission split was already delivered in round 25 (WP-0028), so I asked which follow-up was meant. The operator chose **a separate valuer console**.

## Delivered

| Before (WP-0028) | Now |
| --- | --- |
| Both staff roles used `/admin`, which showed different sections per role | `/admin` is **platform administration only**: companies, mandates, claims, deeds. A valuation officer who opens it is sent to `/valuer` |
| Market prices at `/admin/market`, cases at `/admin/valuations/[id]` | **`/valuer`** is the review queue with a link to **`/valuer/market`**; cases open at **`/valuer/cases/[id]`**. The pages moved; their logic did not change |
| One "Admin" header link for both roles | "Admin" for `platform_admin`, **"Valuation desk" / "ໂຕະປະເມີນມູນຄ່າ"** for `valuation_officer`; both links show for someone holding both roles |
| — | Old URLs redirect (307), so bookmarks and earlier links still land |

No API, schema or permission change: the API was already role-gated by WP-0028.

## Verification evidence

| Check | Result |
| --- | --- |
| Web | Typecheck clean; 14 unit tests pass; i18n tests pass; production build lists `/admin`, `/valuer`, `/valuer/market`, `/valuer/cases/[id]` |
| Redirect | `GET /admin/market` → 307 → `/valuer/market` |
| E2E (real Keycloak, BFF, API, PostGIS, S3, ClamAV) | **54/54**, full suite. New assertions: <ul><li>the header shows the right link per role;</li><li>a valuer is sent from `/admin` to `/valuer`;</li><li>old URLs redirect;</li><li>an admin gets the officer-only notice on `/valuer` and `/valuer/market`, and not-found on a case.</li></ul> |
| CI | Not run: GitHub assigns no runners to this repository since 09:26 (all jobs end in 3 s with 0 billable minutes; PR comment 6492985204) |

## Reusable learning

- **Split permissions first, then navigation.** With the API gates already in place (WP-0028), moving the pages needed no permission change at all, so the risk was confined to links. Redirects and E2E covered that.
- **A repeated request may mean "the next step".** Asking which follow-up was meant avoided redoing finished work.

## Next action

1. **CI:** when runners return, verify WP-0027 (Android iteration 5), WP-0028, WP-0029 and WP-0030, and close them.
2. Other valuer follow-ups, if wanted:
   - staff role management (audited grant/revoke);
   - licence fields (the licensing criteria are an external fact).
3. Unchanged open items: valuer licensing, push activation, FR-NTF-01 PRD amendment, EF-11, C-6 to C-9, TCP-C1, TCP-C3.
