# Shape brief: BizProp+ back-office redesign (WP-0114)

Status: **PROPOSED, awaiting operator approval.** No production code changes until the operator approves
this brief. Companion reports: [admin-ui-critique.md](admin-ui-critique.md) (current admin UI) and
[api-design-audit.md](api-design-audit.md) (API and data side). Build plan: [plan.md](plan.md).

Method: global Rule 22. Direction from `ui-ux-pro-max` first (`--design-system`, dials variance 3,
motion 2, density 8; UX searches on tables, admin navigation, inline validation), then `impeccable shape`
(Operate mode, code-led). Reference: the "BizProp+ Products" prototype
(`C:\Users\Administrator\Documents\ChatGPT\bProp+\BizProp+ Products.html`, outside the repo).

## What the reference page is

A single-file prototype titled "Land / Asset Management · BizProp+ Products", labelled "Demo operator ·
Products workspace". It is a staff console, not a public page:

- **Shell:** dark top bar (brand, asset search, EN/ລາວ switch, settings, profile) and a collapsible
  236 px sidebar (68 px collapsed; becomes a top strip on phones) with three destinations:
  **Dashboard**, **Asset register**, **Title review**. Skip link to the register.
- **Dashboard:** a Laos map with a geography level (province, district, sub-district) and a map layer
  (asset count, price ranks, valuation coverage, awaiting title review), "Up one level" drill-up, an
  **Area rankings** list sorted by the chosen layer, four KPI blocks with tabular figures, and an honest
  footnote that the indicators are synthetic and the boundaries come from the Lao NGD/OCHA COD-AB 2019 set.
- **Asset register:** a real `<table>` with sortable headers (`aria-sort`), filters (province, district,
  asset type, lifecycle, title verification, clear filters), a four-figure summary strip that can be
  hidden in Settings, and a **New asset** dialog (name, province, district, type, deed area m², optional
  deed reference with a duplicate-reference error).
- **Record:** a facts list (lifecycle, title verification, recorded holder, valuation, document scan
  status) beside a deed panel that accepts a PNG/JPEG/WebP/PDF up to 15 MB and previews it.
- **Title review:** the same register filtered to "Awaiting review / Awaiting required evidence", with
  "Back to title review" from the record.
- **Look:** Montserrat + Noto Sans Lao, 15 px base, 44 px controls, 6–8 px radii, flat panels with 1 px
  lines, tabular numbers, status tags (amber "review", green "active"). Palette: deep green
  `#10352f`, teal `#0b6259`, mint `#91e1c3`, ground `#f4f7f6`.

## 1. Job and audience

- **Who:** BizProp+ staff at a desk: platform administrators (`platform_admin`) who verify
  representatives, organisations, asset claims and link requests, manage staff grants, contact
  enquiries and reference data; and valuation officers (`valuation_officer`) who work valuation cases
  and market evidence. Some work on a laptop in the field. Lao first, English second.
- **Mode:** Operate. Success is a cleared queue with every decision traceable, not a pleasant visit.
- **Their need today:** see what is waiting, in what order, decide one item with its evidence at hand,
  and move to the next without scrolling a seven-section page.

## 2. Outcome and proof

- **Primary task:** open the console, see each queue's count, take the oldest item, read its evidence,
  record a decision with a reason, land on the next item.
- **Secondary tasks:** find any asset in the register by place, type, lifecycle and title state; read a
  record and its deed; see where in the country work and assets concentrate.
- **Success measures (to baseline before build):** clicks from sign-in to the first decision; time per
  decision; queue items older than N days; zero decisions without a recorded reason and evidence.
- **Product truth to keep visible:** valuations are indicative, not certified; the platform never
  changes title or ownership by itself (AGENTS.md §4.2, invariant 12). Every decision screen says so
  where the decision touches a title.

## 3. Selected direction

**Decided by the operator (2026-12-01): the reference page's structure and its palette: green,
teal green, mint, white, grey and gold.** This replaces the earlier recommendation to keep BizBlue.

- **Structure from the reference:** application shell with a staff sidebar, a work-queue dashboard, a
  filterable register, a record view with the evidence beside the facts, and a review queue.
- **Palette (roles, contrast measured on white unless stated):**

  | Role | Name | Value | Use | Contrast |
  |---|---|---|---|---|
  | Shell | Deep Green | `#10352f` | top bar, sidebar text, headings ink on mint | 13.4:1 |
  | Action | Teal Green | `#0b6259` | primary buttons, links, focus ring, "you can act here" | 7.2:1 (6.7:1 on ground) |
  | Action hover | Teal Deep | `#134942` | primary hover, white text | 10.2:1 |
  | Current place | Mint | `#91e1c3` on Deep Green; Mint Wash `#d8ebe4` behind Deep Green text | wordmark accent, current sidebar item | 8.8:1 / 10.8:1 |
  | Ground | Grey Ground | `#f4f7f6` | page background | — |
  | Surface | White | `#ffffff` | panels, tables, inputs | — |
  | Text | Ink | `#182d32` | body text | 14.4:1 |
  | Secondary text | Grey | `#4e6267` | hints, captions, table meta | 6.4:1 (6.0:1 on ground) |
  | Control edge | Grey Edge | `#829690` | input and select borders | 3.1:1 (WCAG 1.4.11) |
  | Hairline | Grey Line | `#d8e4e0` | dividers, decorative only | — |
  | Jewellery | Gold | `#d4af37` | the + of the mark, decorative only; text only on Deep Green | 2.1:1 on white (never text), 6.4:1 on Deep Green |
  | Success | Green Ink on Green Wash | `#125c3a` on `#e3f3eb` | "verified", "active" tags | 7.0:1 |
  | Warning | Amber Ink on Amber Wash | `#704900` on `#fff0d2` | "awaiting review" tags | 7.1:1 |

- **Kept from DESIGN.md:** Montserrat + Noto Sans Lao, the Lao Room Rule, tabular numbers, flat
  records, token-only colour, Gold Is Jewellery. The One Blue Rule becomes the **One Teal Rule**:
  only Teal Green means "you can act here"; success is a separate green with a text label, never
  teal, so action and outcome are not confused.
- **Build consequence:** DESIGN.md and the `--pt-*` tokens in `apps/web/app/globals.css` change in
  their own slice (plan S0) before any screen work. Dark-mode values are not in the reference and are
  derived and contrast-checked in S0. This reverses the WP-0112 note that rejected a teal direction;
  the operator's decision here supersedes it.
- **ui-ux-pro-max output taken:** Minimalism / Swiss style, dense spacing (8–32 px), status colours
  carried with text, 150–250 ms state transitions only, table-to-cards below 768 px, bulk actions
  where safe, labelled map region with a text equivalent, sequential single-hue map ramps.
- **ui-ux-pro-max output rejected:** dark-first slate palette and green CTA (conflicts with the
  brand kit), Fira Code / Fira Sans (no Lao glyphs), GSAP scroll reveal (Operate surfaces load into a
  task; DESIGN.md forbids animating frequent actions).
- **Structural thesis:** *the queue is the home page.* The dashboard leads with "Waiting for you"
  (one row per queue: count, oldest age, open), and the map and rankings sit below it as context.
  Decisions happen in a record view with a fixed decision panel, not in accordions inside a list.
- **Focal moment:** the decision panel: evidence on the left, facts and the decision form on the
  right, the reason field required, and the separation-of-duties note ("you cannot decide an item you
  created") shown before the buttons, not after a 403.

## 4. Scope and boundaries

- **In (design and later build, after approval):** a staff shell for `/admin/*` and `/valuer/*`;
  routes split from today's single `/admin` page: Dashboard, Verification (representatives,
  organisations), Assets (register, claims, link requests), Title review, Valuation desk (existing
  `/valuer` pages moved into the shell), Platform (staff roles, contact enquiries, reference data).
- **Fidelity:** production-ready screens in slices (see [plan.md](plan.md)), each slice behind its
  own Work Package and pull request.
- **Untouched:** public pages, the owner-facing `/assets`, `/account`, `/organizations` flows, the
  mobile app, Keycloak, the public `SiteHeader` behaviour for non-staff users, every existing
  `data-testid` (kept or mapped one-to-one in the E2E specs).
- **Anti-goals:** a second brand palette; a map that implies authoritative land data (it shows
  BizProp+ records only, labelled as such); bulk approval of title-affecting or identity decisions;
  modals as the first choice for decisions; demo/synthetic numbers on a production screen.

## 5. States and ranges

- **Queues:** 0 to low hundreds of items each today; design for 0, 1, 25 and 500+ (server pagination
  needed, see BA findings in the API audit).
- **Register:** thousands of assets; filters and sort must be server-side; empty-filter and
  no-results states that name the filter to clear.
- **Every list and panel:** loading (skeleton rows, not a spinner), empty (says what fills it),
  failed (keeps the last data, offers retry; a failed load is never shown as an empty queue, as today's
  `LoadFailed` already does), forbidden (role missing), stale (409 on a decision: reload the item and
  say someone else decided it).
- **Text:** Lao names up to ~60 characters, mixed Lao/English registration numbers, missing English
  names. Line height never below 1.5.

## 6. Interaction and layout

- **Shell:** top bar (mark, global asset search, language switch, notifications, profile) and a left
  sidebar with grouped destinations and per-queue counts; collapses to icons at 1024–1279 px and to
  the existing WP-0112 Menu pattern below 1024 px (one navigation model, not two).
- **Lists:** real tables with sortable headers and `aria-sort`; filters above the table persisted in
  the URL (deep links, back button works); row opens the record; tables become stacked rows below
  768 px (fixes the 375 px overflow class of issue).
- **Record / decision view:** two columns at ≥1024 px (evidence | facts + decision), one column below
  with the decision panel last; "Next item" after a decision; the reason field validates inline on
  blur and on submit with the message beside the field (fixes "silent validation").
- **Dashboard:** "Waiting for you" queue table first; then the map with a geography level and layer
  selector, a ranked list as the text equivalent, and four KPI figures. Map colours use a single-hue
  sequential ramp from BizBlue tints; the ranking list carries every value the map shows.
- **Feedback:** toast-free; results appear inline at the place of action and in a polite live region.
- **Targets:** 44 px minimum for every control (fixes small touch targets).

## 7. Constraints and open decisions

- **Constraints:** Next.js app router (read `node_modules/next/dist/docs/` before building, per
  `apps/web/AGENTS.md`), Tailwind with `--pt-*` tokens only, `@proptech/i18n` for every string with
  the Lao review package regenerated, BFF calls through `components/bff.ts`, WCAG 2.2 AA, dark mode via
  `prefers-color-scheme`, no new runtime dependency without a decision record.
- **Decisions the operator must make before build (a builder must not invent these):**
  1. **Palette: DECIDED 2026-12-01** by the operator: green, teal green, mint, white, grey and gold
     (see §3). **Scope decided 2026-12-01: the whole app** (public site, owner-facing web, back-office
     and the mobile app, which shares the design system), through the shared `--pt-*` tokens; no
     scoped staff theme.
  2. **Map on the dashboard:** ship it in the first slice, or defer until the aggregate endpoint
     exists (recommended: defer; the first slice is the queue home and the shell).
  3. **Sub-district level:** the reference marks sub-districts "(demo)". Ship province and district
     only until a sub-district boundary source is approved (recommended).
  4. **"Title review" meaning:** in BizProp+ today the closest queues are asset claims and link
     requests. Confirm whether "Title review" is a new review stage for deed data (Sections 01–08) or a
     rename of the claims queue. A new stage is a product and possibly an R2/R3 change.
  5. **"New asset" from the console:** staff creating assets on an owner's behalf is not in the PRD
     today. Keep the register read-only for staff (recommended) unless the operator approves an
     assisted-registration feature.
  6. **API slices:** approve the candidate endpoints in [api-design-audit.md](api-design-audit.md)
     (queue summary, paginated register, aggregates) as separate R2 Work Packages.
  7. **Route split: DECIDED 2026-12-01** by the operator (keep `/admin` and `/valuer` as roots; built in WP-0118). Options were: keep `/admin` and `/valuer` as the roots and add child routes
     (`/admin/verification`, `/admin/assets`, `/admin/platform`, …) (recommended, keeps bookmarks
     and test ids), or move both under one `/console` root.
