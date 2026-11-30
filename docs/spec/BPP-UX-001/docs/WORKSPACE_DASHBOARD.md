# 08 — Workspace dashboard

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## UX02
Desktop shell: sidebar 248px; workspace header and switcher; KPI row; scoped property list/map; tasks and recent activity. Mobile: header, stacked KPI cards, tasks, list/map toggle. Map never shows unauthorized records or exact locations by default.

| Widget | Metric definition | Availability |
|---|---|---|
| Active properties | count of authorized active records | scoped aggregate API pending |
| Draft properties | count of authorized drafts | pending aggregate |
| Declared land area | sum of known area only; unknown count separate | pending aggregate |
| Tax due | accepted balance by currency, not mixed | tax.read; pending aggregate |
| Evidence pending | quarantine/review count | authorized metadata; pending aggregate |
| Published shares | active approved snapshots | share grant; pending list API |

Never infer portfolio totals from paginated rows. Use unavailable placeholder until aggregate APIs exist. No cross-tenant benchmarking or formal valuation in MVP. Tasks deep link only to authorized resources; expired grant removes widget after recheck. Loading/error/empty distinct from numeric zero. Acceptance T01,T02,UX-Q03,Q04,Q08.
