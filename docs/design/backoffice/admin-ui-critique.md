# Back-office UI critique (admin and valuer desks)

Advisory review ahead of the WP-0114 back-office redesign. No code was changed.

- Branch: `claude/bprop-wp0114-backoffice-shape` @ `672df33`
- Date: 2026-12-01
- Reviewer: Claude (independent design reviewer), using the `design:design-critique` skill framework
- Status: advisory only. Every recommendation needs a Work Package and the normal review before build.

## 1. Scope and method

**Screens and code read in full:**
`apps/web/app/admin/page.tsx`, `components/AdminContact.tsx`, `AdminReferenceData.tsx`, `AdminStaffRoles.tsx`,
`ReviewPanel.tsx`, `components/property/AdminAssetClaims.tsx` (the only `AdminAssetClaims*` file),
`app/valuer/page.tsx`, `app/valuer/cases/[id]/page.tsx`, `app/valuer/market/page.tsx`, `SiteHeader.tsx`,
`Field.tsx`, `LoadFailed.tsx`, `app/globals.css`, `DESIGN.md`.

**Evidence** (root `D:\Works\BizProp+\BizProp+ Platform\System Test Report 2026-12-01\evidence`, shortened to `EV`):
`EV/03-ux-flow.md`, `EV/04-ui-test.md`, screenshots `EV/04-ui/shots/admin-1440-light-lo.png`,
`EV/03-ux/shots/J4-01-queue.png`, and the file list of `EV/04-ui/shots/` and `EV/03-ux/shots/`.

**Reference:** `C:\Users\Administrator\Documents\ChatGPT\bProp+\BizProp+ Products.html` (the "Products workspace"
prototype), read as source (structure, CSS, ARIA). Treated as a proposal, not as a rule.

**Not done:** the live app at `localhost:3000` was not opened (a retest was running on the shared stack, and the
admin screens need a sign-in). Staff-only screens were judged from code and the 2026-12-01 screenshots. The
valuer case desk (`ReviewDesk`, `ValuationView`) was not read beyond its page wrapper.

**Method:** the skill's five lenses (first impression, usability, hierarchy, consistency, accessibility), scored on
Nielsen's 10 heuristics (0 = absent, 4 = strong). Severity: **Critical** = blocks a staff job or risks a wrong
decision; **Major** = staff will likely miss, misread or redo work; **Minor** = friction or a design-rule breach.

## 2. Overall verdict

The back-office is governed: every decision needs evidence and a reason, maker-checker is visible, a failed
load never looks like an empty queue, and an append-only history sits next to each decision. As a working tool
it does not scale: `/admin` is one 7,666 px page holding seven queues with no navigation, filter, sort or paging,
results are announced at the top of the page while the reviewer works far below, and blocked buttons never say
why. The redesign should keep the governance model intact and replace the shell: a workspace with navigation,
tables and a detail view, like the prototype.

## 3. Heuristic scorecard (Nielsen 10)

| # | Heuristic | Score | Evidence |
|---|---|---|---|
| 1 | Visibility of system status | 2 | Good: queue counts in headings (`admin/page.tsx:80,111`), `LoadFailed` banners (`LoadFailed.tsx:17-22`). Bad: the result notice is rendered only at page top (`admin/page.tsx:76`) and the open panel collapses on success (`:51`). |
| 2 | Match with the real world | 2 | Lao-first labels and deed sections, but decision history prints raw codes such as `BASIC → IDENTITY_VERIFIED` (`ReviewPanel.tsx:63`), and a staff role is granted by typing a UUID (`AdminStaffRoles.tsx:59-61`). |
| 3 | User control and freedom | 2 | Panels toggle open and closed (`aria-expanded`, `admin/page.tsx:94`). Reject and Revoke fire on one click with no confirm (`admin/page.tsx:101`, `AdminStaffRoles.tsx:96-97`), unlike the valuer's two-step issue (`EV/03-ux/shots/J4-05-confirm.png`). |
| 4 | Consistency and standards | 2 | Shared `Field`, `Notice`, `LoadFailed`; but button classes are copied into six files (`admin/page.tsx:67-68`, `AdminReferenceData.tsx:23-24`, `AdminStaffRoles.tsx:49-50`, `AdminAssetClaims.tsx:116,192`, `market/page.tsx:71,194`), and error handling differs per screen (see UI-08). |
| 5 | Error prevention | 3 | Strong: buttons disable until evidence plus a 3-character reason exist (`ReviewPanel.tsx:51`); ownership claims need a cited document (`AdminAssetClaims.tsx:191`); listings need redaction confirmed (`market/page.tsx:69`). |
| 6 | Recognition rather than recall | 1 | No search, filter or sort on any queue (`admin/page.tsx:83-107`, `AdminAssetClaims.tsx:156-205`); valuer rows lack district, area and age (`EV/03-ux-flow.md` m8, `J4-01-queue.png`); UUID entry for staff roles. |
| 7 | Flexibility and efficiency | 1 | Seven queues on one scroll with no in-page navigation, no paging, no bulk action, no keyboard shortcut (`EV/04-ui-test.md` D10; `admin-1440-light-lo.png`). |
| 8 | Aesthetic and minimalist design | 2 | Calm and flat, but every row is a full card with three or four metadata lines (`AdminAssetClaims.tsx:160-177`), so 32 claims fill most of the page. |
| 9 | Recognise and recover from errors | 2 | Load errors recover with Try again (`LoadFailed.tsx:20-21`). Disabled buttons give no reason (UI-03); the market Decide panel closes on a failed decision and loses the typed reason (`market/page.tsx:220`). |
| 10 | Help and documentation | 3 | Each section has a one-line purpose note (`admin/page.tsx:74`, `AdminContact.tsx:50`, `AdminStaffRoles.tsx:56`, `AdminReferenceData.tsx:82`); evidence hints change with what is cited (`ReviewPanel.tsx:96-97`). |
| | **Total** | **20 / 40** | |

## 4. Findings by severity

### Critical

**UI-01. Decision outcome is reported where the reviewer is not looking.**
Where: `admin/page.tsx:51,76`; also `AdminContact.tsx:33`, `AdminStaffRoles.tsx:37`, `AdminReferenceData.tsx:74,185`.
The user experiences: the reviewer verifies claim 28 of 32, around 5,000 px down the page; the panel collapses and
the row disappears (`:51`, `:53`). The only "decided" or error text appears in the `Notice` at the top of the page,
off screen. An error such as a 409 conflict also lands up there, so a reviewer can believe a rejected decision
was recorded. Screen readers hear it (`role="status"`/`"alert"`, `Field.tsx:18`); sighted users do not.
Recommendation: show the result inline on the row (or a toast near the action), keep the row in place for a
moment with its new state, and keep the panel open on error with the message next to the buttons.

**UI-02. One page holds every back-office job, with no navigation or paging.**
Where: `admin/page.tsx:78-153`; `EV/04-ui/shots/admin-1440-light-lo.png` (7,666 px at 1440); `EV/04-ui-test.md` D10.
The user experiences: to reach Contact messages or Reference data, an administrator scrolls past 2 mandates,
2 organisations, 32 asset claims and 7 staff grants. Two asset-claim queues are the same component stacked
(`:148-149`). Nothing says how far down a section is, and every queue fetches on load.
Recommendation: a workspace shell with a section sidebar (Dashboard, Company checks, Asset claims, Title review,
Staff roles, Contact, Reference data), one queue per route, and paging or virtual lists.

### Major

**UI-03. Disabled buttons never say what is missing (silent validation).**
Where: `ReviewPanel.tsx:51` with `admin/page.tsx:100-101,138`; `AdminAssetClaims.tsx:191`; `AdminStaffRoles.tsx:67,91-97`;
`AdminReferenceData.tsx:146,224,244`; `market/page.tsx:69,192-193`. Same pattern as owner-side M2
(`EV/03-ux-flow.md`, `J5-05-invalid-deed.png`).
The user experiences: Verify stays grey. The reason needs 3 characters, an ownership claim needs a cited
document (`AdminAssetClaims.tsx:191`), and a listing needs redaction ticked; none of this is said. The `*` marks
only show which fields are required, not the 3-character minimum or the "cite or reference" either-or.
Recommendation: list the unmet conditions under the action ("Add a reason (3+ characters)", "Cite at least one
document"), or keep the button enabled and on click focus the first unmet field with its message.

**UI-04. Queues cannot be searched, filtered, sorted or scanned as a table.**
Where: `AdminAssetClaims.tsx:156-205`, `admin/page.tsx:83-144`, `valuer/page.tsx:51-57`, `market/page.tsx:199-223`;
`J4-01-queue.png`; `EV/03-ux-flow.md` m8.
The user experiences: 32 cards in creation order; to find the oldest claim, a duplicate-flagged one, or one
district's cases, staff read every card. Valuer rows are one sentence of EV code, name, date and reason.
Recommendation: a table per queue (code, type, district, claimant, age, flags, status) with sort, filters
(province, district, type, flag, status) and a "waiting since" column, oldest first by default.

**UI-05. Irreversible decisions have no confirm step.**
Where: `admin/page.tsx:100-101` (Verify/Reject mandate), `:138` (Set level), `AdminAssetClaims.tsx:191-196`,
`AdminStaffRoles.tsx:96-97` (Revoke), `AdminReferenceData.tsx:244-245` (Retire), `market/page.tsx:70-73`.
The user experiences: a stray click on Reject or Revoke records an append-only decision at once. The valuer's
issue flow already has a two-step confirm (`J4-05-confirm.png`), so staff meet two standards.
Recommendation: for Reject, Revoke, Retire and level changes, one confirm that restates subject, decision and
reason; Verify on a low-risk row can stay one step.

**UI-06. Granting a staff role means typing a raw account UUID.**
Where: `AdminStaffRoles.tsx:59-61,67`.
The user experiences: the administrator must get a 36-character ID out of band and paste it; the button stays
disabled until the regex passes (`:51`) with no feedback, and a typo names the wrong person.
Recommendation: a person picker (search by name, email or phone among verified accounts) that shows who is
chosen before proposing.

**UI-07. Decision history shows codes and IDs, not words.**
Where: `ReviewPanel.tsx:63-64` (`from_value → to_value`, raw `evidence_ref`); `AdminReferenceData.tsx:208`
(`source_id`).
The user experiences: a checker reads `BASIC → IDENTITY_VERIFIED` or `UNVERIFIED → VERIFIED` mixed into Lao text,
and cannot tell at a glance who decided (no decider name in `ReviewPanel` history, unlike `AdminReferenceData.tsx:259`).
Recommendation: map values through the catalog (`level_*`, `vs_*`), add the decider's name, and render history as
a small timeline.

**UI-08. Failures on the market desk are silent or lose work.**
Where: `market/page.tsx:100-101` (province and district loads have no error path), `:102` (village failure becomes
an empty list), `:55` (`openDocument` error ignored; compare `ReviewPanel.tsx:89`), `:220` (Decide closes on any
result, so a failed decision discards the cited documents and reason), `:122` (no signed-out branch; a signed-out
user sees "valuer only").
The user experiences: an empty province list with no explanation, a View button that does nothing, and retyping a
reason after a 409.
Recommendation: reuse `LoadFailed` for the reference loads, surface `openDocument` errors, close Decide only on
success.

**UI-09. Controls are below the 44 px target the redesign is aiming for.**
Where: button classes `px-3 py-1.5` (about 36 px) in all files listed under heuristic 4; `LoadFailed.tsx:20`
`py-1` (about 32 px); `ReviewPanel.tsx:88` `py-0.5` View (about 28 px); market View `px-2` with no vertical padding
(`market/page.tsx:54`); native 13 px checkboxes (`ReviewPanel.tsx:79`, `market/page.tsx:50,61`); valuer case Open
buttons 22 px tall and `market-link` 20 px (`EV/04-ui-test.md` D6). DESIGN.md itself specifies 6×12 px button
padding (`DESIGN.md:216`), while the header already uses 44 px rows on touch (`SiteHeader.tsx:15-16`).
Recommendation: one control height token (44 px touch, 36 px allowed only for dense desktop tables), 20 px
checkboxes inside a 44 px label, and amend `DESIGN.md:216` in the same Work Package.

### Minor

| ID | Where | What the user experiences | Recommendation |
|---|---|---|---|
| UI-10 | `admin/page.tsx:31,132` | The selected verification level is one state for all organisations; opening a second organisation keeps the first one's choice. | Keep the level per subject (inside the panel). |
| UI-11 | `ReviewPanel.tsx:85`, `AdminAssetClaims.tsx:75,84,172,175` | "⚠" Unicode glyphs as icons, against `DESIGN.md:242`. | Use an SVG warning icon with a text label. |
| UI-12 | `admin/page.tsx:62-64`, `valuer/page.tsx:32-34`; `EV/04-ui-test.md` axe `page-has-heading-one` | Loading and access-denied states render no `h1`; the denial is a dead end with no way back (`EV/03-ux-flow.md` m9, `J5-08-owner-admin.png`). | Render the page `h1` in every state; add a link to the user's own desk. |
| UI-13 | `AdminReferenceData.tsx:285` | A failed village search reports at page top and clears the hits. | Show the error inside the search card. |
| UI-14 | `AdminReferenceData.tsx:107-118` | Village tabs use the primary filled button style, so a tab looks like an action; three filters run over the same array per render. | Use the header's tab style (wash and `aria-current`/`aria-selected`). |
| UI-15 | `admin/page.tsx:80,111`, `AdminAssetClaims.tsx:152` | Counts in headings and dates in metadata are not marked `data-numeric`, so they are proportional figures (Tabular Numbers Rule, `DESIGN.md:195`). | Wrap counts and dates in `<time>` / `data-numeric`. |
| UI-16 | `valuer/page.tsx:47` vs `SiteHeader.tsx:105` | The market desk is a small underlined link (20 px) at the right of a heading, not a tab of the valuer desk. | Make Cases and Market two tabs or sidebar items of one desk. |
| UI-17 | `AdminContact.tsx:64-65` | "Mark handled" is a primary BizBlue button on every message, so a list of 10 messages shows 10 primary buttons. | Use secondary style; primary is for the one decision on screen. |

## 5. Gap analysis against the Products prototype

The prototype is a staff "Products workspace" (Land / Asset Management). Figures below are from its source.

| Capability | Prototype | Current back-office | Gap |
|---|---|---|---|
| App shell | Deep-teal top bar `#10352f`, collapsible sidebar 236 px / 68 px (`--sidebar-width`), `aria-current` items | Shared customer header; staff desks are two more tabs (`SiteHeader.tsx:103-108`); no sidebar | Need a staff shell with section navigation |
| Dashboard | Laos map with level and layer selects, area rankings, 4 KPI blocks | None; `/admin` opens straight on the first queue | New: queue counts, ageing, claims by province |
| Register / queue view | `<table>` with `scope="col"` headers, `aria-sort`, sort buttons (name, location, area, registered) | Card lists (`AdminAssetClaims.tsx:156`) | Tables with sort |
| Filters | Province, district, asset type, lifecycle, title verification, Clear filters | None on any queue; province and district selects only in Reference data and Market | Filter bar per queue |
| Summary strip | Counts above the table, `role="status"` | Count in the heading only | Small, cheap win |
| Create flow | New asset `<dialog>` with Cancel / Add to register | No staff-side create; owners create on `/assets/new` | Out of scope unless staff assisted entry is a requirement |
| Record detail | Record facts, Edit record, deed drop zone and preview | `DeedReview` facts list and per-domain status (`AdminAssetClaims.tsx:56-100`); documents open in a new view (`ReviewPanel.tsx:89`) | Side-by-side deed preview next to the fields being verified |
| Title review | A section of its own | Embedded inside each asset claim (`AdminAssetClaims.tsx:184`) | Give title review its own queue |
| Governance | No reason, history or maker-checker in the source ("reason" and "history" never appear) | Evidence plus reason on every decision, history, maker-checker | The prototype must gain these; the current model is the requirement |
| Failure states | One `role="alert"`; no load-failure pattern seen | `LoadFailed` with retry on every load | Keep the current pattern |
| Language | EN / ລາວ select (`id="language"`) | Two pressed buttons, each language in its own script (`SiteHeader.tsx:149-160`) | Keep the current switch (clearer state) |
| Control size | `min-height:44px` on controls (3 rules), 36 and 32 px elsewhere | About 36 px buttons (UI-09) | Adopt 44 px |
| Numbers | `tabular-nums` (4 uses) | Rule exists (`globals.css:62`) but staff screens rarely opt in (UI-15) | Apply in tables |
| Colour | Teal family (`--deep:#10352f`, `--teal:#0b6259`) plus about 25 raw hex values | BizBlue / PropGreen / BizGold tokens only (`globals.css:5-21`) | Teal is not in the brand kit; decide before build |
| Depth | Two `box-shadow` rules | Flat (Flat Record Rule, `DESIGN.md:208`) | Conflicts with DESIGN.md |
| Dark mode, motion | No `prefers-color-scheme`, no `prefers-reduced-motion` | Both supported (`globals.css:26-44`; `EV/04-ui-test.md` Theming, Reduced motion) | Prototype regresses both |
| Lao Room Rule | Body `15px/1.5`; `h1` line height 1.15 | Body 1.6 (`globals.css:50`); Tailwind `text-sm`/`text-xs` 1.43/1.33 on metadata | Both break the rule somewhere |

**Where the prototype differs from DESIGN.md.** Teal top bar and teal accents instead of BizBlue (`DESIGN.md`
Colors; One Blue Rule cited in `EV/04-ui-test.md` D9); raw hex instead of tokens (Token-Only Rule, `DESIGN.md:176`);
shadows (Flat Record Rule, `DESIGN.md:208`); `h1` at 1.15 (Lao Room Rule, `DESIGN.md:193`); no dark mode. Its
structure (shell, sidebar, table, filters, summary, detail with deed preview, 44 px controls, tabular numbers) is
the useful part. Recommendation: take the structure, render it in the existing tokens. If the operator wants a
distinct staff colour, add it as named tokens with a DESIGN.md change note, not as raw hex.

## 6. What to keep

- **Evidence-gated decisions.** Reason plus cited document or reference before any decision (`ReviewPanel.tsx:50-51`);
  only clean-scanned files can be cited (`:79`); duplicate-digest warning (`:84-86`).
- **Maker-checker made visible.** "Waiting for another administrator" instead of controls for the author
  (`AdminStaffRoles.tsx:83`, `AdminReferenceData.tsx:226-227`, `market/page.tsx:215-216`).
- **Honest load failures.** A failed load is never an empty queue (`admin/page.tsx:44`, `LoadFailed.tsx:7-11`).
- **Reviewer context on claims.** Duplicate class, match fields and consistency warnings next to the deed
  (`AdminAssetClaims.tsx:73-89`); per-domain verification status (`:92-99`).
- **Safe rendering of public input.** Contact messages are shown as text only (`AdminContact.tsx:60-62`).
- **Tokens, focus and dark mode.** Contrast-checked tokens (`globals.css:3-44`), one focus ring (`:65-69`), axe clean
  on `/admin` and `/valuer` apart from the intermittent `h1` (`EV/04-ui-test.md` Axe summary).
- **Header patterns.** Grouped navigation, 44 px rows on touch, pressed-state language switch, skip link
  (`SiteHeader.tsx:15-16,59-62,93-108,149-160`).

## 7. Accessibility and Lao-script notes

- **Line height.** Body is 1.6 (`globals.css:50`), but Tailwind v4 `text-sm` (20/14 = 1.43) and `text-xs`
  (16/12 = 1.33) set their own line height. Every metadata line on staff cards uses them
  (`admin/page.tsx:89-91`, `AdminAssetClaims.tsx:164-166`, `ReviewPanel.tsx:58-82`), and those lines carry Lao names.
  `text-2xl` headings are 1.33. This breaks the Lao Room Rule (`DESIGN.md:193`); same root cause as
  `EV/04-ui-test.md` D2. Fix once: a `:lang(lo)` or global override that sets `line-height: 1.5` minimum on these
  utilities, rather than per component.
- **Mixed scripts in one line.** Rows join Lao names, Latin codes and dates with " · " (`admin/page.tsx:89`). In a
  table each value gets its own cell, which also fixes wrapping of long Lao names at 375 px.
- **Touch targets.** See UI-09; WCAG 2.5.8 floor is 24 px, and the redesign goal is 44 px.
- **Status messages.** `Notice` uses `role="alert"`/`"status"` (`Field.tsx:18`): good for screen readers, but see
  UI-01 for sighted users. Inline results should keep a live region.
- **Tabs.** Contact uses `aria-pressed` toggles (`AdminContact.tsx:38`) and Reference data uses `role="tab"`
  (`AdminReferenceData.tsx:107-119`) without arrow-key handling; pick one pattern. A `tabpanel` needs
  `aria-labelledby`.
- **Checkbox labels.** Case-file checkboxes have an `aria-label` naming the file (`ReviewPanel.tsx:80`); market ones
  rely on the wrapping label only (`market/page.tsx:49-52`), which is fine but the hit area is 13 px.
- **Headings.** `h1` missing in loading and denied states (UI-12). The `h2` group / `h3` queue structure on `/admin`
  (`admin/page.tsx:78-80`) is correct and should map to sidebar sections.
- **Language of parts.** Village name inputs set `lang="lo"` / `lang="en"` (`AdminReferenceData.tsx:136,139`); Lao
  user data shown in English mode is not marked `lang="lo"` (`EV/04-ui-test.md` Localization). Add `lang="lo"` on
  `*_name_lo` values so screen readers switch voice.

## 8. Recommendations

### Quick wins (current shell, small diffs)

1. Show decision results inline next to the acted row; keep the panel open on error (UI-01, UI-08 `:220`).
2. Under each decision button group, list the unmet conditions (UI-03).
3. Confirm step for Reject, Revoke, Retire and level changes (UI-05).
4. Translate history values and add the decider (UI-07).
5. Raise control height to 44 px on touch, 20 px checkboxes; amend `DESIGN.md:216` (UI-09).
6. Global Lao line-height floor for `text-sm`/`text-xs` and headings (section 7).
7. Replace "⚠" with an SVG icon; mark counts and dates `data-numeric` (UI-11, UI-15).
8. `h1` in every state; a way back from access-denied (UI-12).
9. Market desk: `LoadFailed` on reference loads, surface `openDocument` errors (UI-08).
10. Per-subject level state (UI-10).

### Redesign (WP-0114 scope)

1. **Staff workspace shell**: section sidebar (collapsible, 236/68 px as in the prototype) inside the BizBlue token
   set; one route per queue; customer header kept for customer pages.
2. **Dashboard**: queue counts, oldest waiting item per queue, claims and valuations by province (map optional).
3. **Queue tables** with summary strip, sort, filters (province, district, type, flag, status, age) and paging.
4. **Detail view**: deed fields and the document preview side by side, per-domain verification, evidence and
   reason form, history timeline; maker-checker state on top.
5. **Person picker** for staff roles (UI-06).
6. **Separate Title review queue**, as in the prototype, decoupled from the claim decision.
7. **Design-system decisions to record in DESIGN.md before build**: staff shell colour (BizBlue vs a new teal token),
   dense-table control height, table component, dialog component (still flat).

Verification note: findings are from code and the 2026-12-01 evidence; none were re-checked in a running browser
for this review.
