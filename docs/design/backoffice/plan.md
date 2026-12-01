# Back-office redesign: build plan for operator approval (WP-0114)

Nothing in this plan is built yet. WP-0114 delivers the shape brief, the UI critique and the API
audit only. Each slice below becomes its own Work Package and pull request after the operator
approves [shape-brief.md](shape-brief.md) and answers its seven open decisions.

## Approval asked of the operator

1. Palette decided 2026-12-01: the reference page's structure with green, teal green, mint, white,
   grey and gold (shape-brief §3), for the whole app (decided 2026-12-01).
2. Answer the open decisions in shape-brief.md §7 (palette, map timing, sub-district level, meaning
   of "Title review", staff "New asset", API slices, admin route split).
3. Approve the slice order below, or reorder it.

## Slices (each is one WP, one PR, merged by the operator)

| # | Slice | Risk | Depends on | Done when |
|---|---|---|---|---|
| S0 | **Palette and tokens** (decided 2026-12-01: green, teal green, mint, white, grey, gold): new DESIGN.md colour section and One Teal Rule, `--pt-*` values in `globals.css`, derived dark-mode values, the mobile app's tokens, the landing map and hero colours (WebGL uses the same values). Whole app, decided 2026-12-01. | R1 | none | Every pair in shape-brief §3 meets its contrast in light and dark; screenshots at 375 and 1280 px; Web E2E green |
| S1 | **Quick wins on today's screens** (no layout change): decision results shown where the decision was made (UI-01), the reason a button is disabled stated beside it (UI-03), a confirm step on Reject/Revoke/Retire (UI-05), 44 px targets with the DESIGN.md button padding amended (UI-09), Lao line height, 375 px overflow on `/assets/new`, a real 404 page. Takes the critique's quick-win list. | R1 | none | Critique quick-win findings closed with before/after screenshots at 375, 768, 1280 px; Web E2E green |
| S2 | **Staff shell and route split**: sidebar layout for `/admin/*` and `/valuer/*`; today's sections move to their own routes unchanged inside; dashboard shows "Waiting for you" from the existing list endpoints (counts from the lists we already fetch). | R1 | S1 merged; decision 7 | Every existing admin `data-testid` reachable; keyboard and screen-reader pass; no API change |
| S3 | **Queue summary endpoint** (API, `GET /admin/inbox`): one call returning true count and oldest age per queue the caller may see; fixes the silent 200-row cap shown as the queue size (BA-01). | R2 | S2 | Contract and tests; role scoping tests; dashboard uses it instead of N list calls |
| S4 | **Decision view**: record page per queue item with evidence beside facts, required reason, separation-of-duties note, 409 handling, "next item". Replaces the accordion `ReviewPanel` use in lists. API: `If-Match` on title and party decisions (BA-04). Whether ownership, title, mandate and party-level decisions get a second approver (BA-05) is an authority change for the operator, not this slice. | R2 | S2 (S3 optional) | Decision E2E for each queue; audit row written per decision (existing behaviour kept) |
| S5 | **Paginated asset register** (API + UI): `GET /admin/assets` and an audited `GET /admin/assets/{id}` (BA-02), index-only migration for the new filters (BA-03), table with URL-persisted filters, stacked rows on phones. | R2 | S3; API audit findings on pagination and indexes | p95 list latency target met on seeded data; migration reviewed (expand-only) |
| S6 | **Dashboard map and rankings** (API aggregates + UI): province and district levels, single-hue ramp, ranked list as text equivalent. | R2 | S5; decisions 2 and 3 | Map region labelled with summary; ranking list equals map values; no synthetic data |
| S7 | **Title review queue** if decision 4 makes it a new stage: product requirement, PRD trace, maker-checker design first. | R3 | decision 4 | Separate PRD change approved before any code |

## Rules every slice follows

- Rule 22: ui-ux-pro-max direction check, then impeccable build and polish against DESIGN.md.
- Strings through `@proptech/i18n`, Lao review package regenerated, Lao line height ≥ 1.5.
- Read `apps/web/node_modules/next/dist/docs/` before writing Next.js code (apps/web/AGENTS.md).
- Never stop or restart the shared verify-bizprop stack; never run `alembic upgrade` on the shared DB.
- No slice may change title or ownership data paths (AGENTS.md invariant 12).

## Baseline to capture in S1 (for the measurement section of later rounds)

- Clicks and time from sign-in to the first decision, per queue.
- Count of decisions without a reason (should be 0 today; keep it 0).
- Screens failing at 375 px; controls under 44 px; Lao text boxes under 1.5 line height.
