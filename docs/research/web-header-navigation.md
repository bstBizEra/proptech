# Web header and navigation: research note (WP-0112)

Date: 2026-12-01. Scope: the BizProp+ web header (`apps/web/components/SiteHeader.tsx`, formerly
`AuthStatus.tsx`) on every page, signed out and signed in, desktop and phone. Method: screenshots of
main @ 73d7026 at 1280 px and 390 px (`docs/design/screens/header-nav/before/`), a code read, and the
`ui-ux-pro-max` guidelines (navigation, touch, accessibility), then an `impeccable` build and critique
pass against `DESIGN.md`.

## Problems found

| # | Problem | Evidence | Rule |
|---|---------|----------|------|
| 1 | On a phone the signed-in tabs scroll off the right edge with no sign that more exist; Admin, Valuation desk and Notifications (with its unread count) are hidden. | `before/mobile-signedin-assets.png` (the strip ends mid-word) | persistent-nav, tab-badge |
| 2 | The language button's accessible name is "Switch language" in English, while it shows "English" or "ລາວ". | `AuthStatus.tsx` `aria-label` | WCAG 2.5.3 Label in Name |
| 3 | The language button shows the *other* language, so a reader cannot tell which one is on. | before screenshots | visible state |
| 4 | `<html lang>` stays `lo` after switching to English: screen readers read English with a Lao voice. | `layout.tsx` | WCAG 3.1.1 |
| 5 | No skip link; a keyboard user tabs through up to ten header controls on every page. | code | WCAG 2.4.1 |
| 6 | Sign out has the same weight and row as the language button and next to the tabs. | before screenshots | destructive-nav-separation |
| 7 | Tabs are 36 px tall on touch screens. | `py-1.5 text-sm` | touch-target-size (44 px) |
| 8 | Notifications reads as part of the staff group: no divider before it. | `before/desktop-signedin-assets.png` | law of proximity |

Kept as they were: the brand tokens, the mark and wordmark, the Blue Wash current-tab treatment, the
three-area grouping (WP-0065), the group `aria-label`s, every test id.

## Direction chosen

Refinement of the existing world (flat, Swiss, BizBlue for "you are here"), not a new look. The
`ui-ux-pro-max` design-system query offered a teal palette and Cinzel/Josefin fonts for "real estate";
both were rejected because the brand kit is fixed and those fonts have no Lao glyphs. Its style row
(Minimalism and Swiss) matches `DESIGN.md` and was kept.

1. **One list of links, rendered once.** From 1280 px it is a row of tabs; below, a Menu button
   (`aria-expanded`, `aria-controls`, hamburger icon plus the word, so readers of either language find
   it) opens the same list under the bar. Rendering once keeps every test id and landmark unique.
   1280 px, not 1024, because a staff member has seven tabs: at 1024 the row pushed the language switch
   onto a second line (`after/laptop-*` were checked at both widths).
2. **Phone menu rows are 44 px**, with the group names (ບັນຊີຂອງຂ້ອຍ, ຂໍ້ມູນບໍລິສັດ, ...) visible as
   labels; on desktop the labels are read out but not shown.
3. **Unread count on the closed Menu button**, so it is never hidden.
4. **Language switch as two pressed-state buttons**, each language in its own script (ລາວ, EN named
   "English"); the filled one is on. It sets `<html lang>`.
5. **Skip link** first in the header, to `#content`, which takes focus.
6. **Sign out last, behind a rule**; Notifications gets its own rule.
7. Escape closes the menu and returns focus to the button. No animation (DESIGN.md: nothing used
   dozens of times a day animates beyond the press response).

## Alternatives rejected

- **Sticky header.** The landing page's step journey is already sticky; two sticky bars would take
  about 110 px of an 844 px phone screen, and a sticky bar can hide focused fields (WCAG 2.4.11).
- **Modal drawer from the side.** A task that needs neither interruption nor trapped focus does not
  earn a modal; an in-flow disclosure keeps the page readable and the back button simple.
- **Bottom tab bar on phones.** Seven destinations exceed the five-item limit, and the field users
  already scroll forms that end in action buttons at the bottom.
- **Keeping the scrolling strip with a fade or arrows.** Still hides the staff desks and the count, and
  horizontal swiping inside a header conflicts with page scroll.
- **Rendering separate desktop and phone lists.** Duplicates test ids and links in the DOM.
- **Renaming the "My account" group** (it shares its name with the account link). It is a copy change
  for the Lao reviewers (TCP-C3), left as a follow-up.

## Verification

After screenshots: `docs/design/screens/header-nav/after/` (1280, 1024 and 390 px; light and dark;
menu open; skip link focused; English). Signed-in shots there use a stubbed `/bff/me`, because the
local Keycloak only accepts the :3000 origin; the signed-in journeys themselves are verified by the CI
web-e2e job. Tests: see WP-0112 and the pull request.
