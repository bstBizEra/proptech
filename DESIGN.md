---
name: BizProp+
description: Real assets, real opportunities, a brighter tomorrow. Property records and valuation in the Lao PDR (formerly PropTech by BST).
colors:
  biz-blue: "#0b3d91"
  biz-blue-deep: "#082f70"
  biz-blue-wash: "#e6edf8"
  prop-green: "#1b8f5a"
  prop-green-ink: "#146c44"
  biz-gold: "#d4af37"
  stone: "#f4f6f8"
  white: "#ffffff"
  slate-ink: "#1f2a36"
  slate: "#2e3a46"
  muted: "#56636f"
  hairline: "#dde3ea"
  control-edge: "#8a96a3"
  warn-wash: "#fff4dc"
  ok-wash: "#e5f3eb"
  night: "#0d1520"
  night-surface: "#152030"
  night-ink: "#e7ecf2"
  night-muted: "#a3b0be"
  night-hairline: "#273446"
  night-control-edge: "#5c6b7c"
  night-blue: "#8eb1ee"
  night-blue-ink: "#0a1730"
  night-green-ink: "#7fd6aa"
typography:
  headline:
    fontFamily: "Montserrat, Noto Sans Lao, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Montserrat, Noto Sans Lao, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "Montserrat, Noto Sans Lao, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Montserrat, Noto Sans Lao, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.6
  caption:
    fontFamily: "Montserrat, Noto Sans Lao, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.6
  wordmark:
    fontFamily: "Montserrat, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    letterSpacing: "-0.025em"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.biz-blue}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  button-primary-hover:
    backgroundColor: "{colors.biz-blue-deep}"
  button-secondary:
    backgroundColor: "{colors.white}"
    textColor: "{colors.slate-ink}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  button-secondary-hover:
    backgroundColor: "{colors.biz-blue-wash}"
  nav-tab:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  nav-tab-current:
    backgroundColor: "{colors.biz-blue-wash}"
    textColor: "{colors.biz-blue}"
  input:
    backgroundColor: "{colors.white}"
    textColor: "{colors.slate-ink}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  card:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.lg}"
    padding: "16px"
  notice-ok:
    backgroundColor: "{colors.ok-wash}"
    rounded: "{rounded.md}"
    padding: "12px"
  notice-warn:
    backgroundColor: "{colors.warn-wash}"
    rounded: "{rounded.md}"
    padding: "12px"
  badge-count:
    backgroundColor: "{colors.biz-blue}"
    textColor: "{colors.white}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
---

# Design System: BizProp+

Source of truth for the web app is `apps/web/app/globals.css` (the `--pt-*` custom properties); the
brand kit lives outside the repository at `D:\Works\BizProp+\Brandkits`. Introduced by WP-0048,
documented by WP-0049.

## Overview

**Creative North Star: "The Clear Title"**

A clear title is land whose ownership nobody disputes. BizProp+ should feel the same: calm, factual,
legible at a glance, with nothing that makes a landowner, a valuer or a bank officer wonder whether
the record is right. The interface is an instrument for registering assets, linking parties and
reading valuations, so it stays quiet and exact; the brand shows in precise details (the B+ mark,
the blue of trust, the green of a good outcome, one gold plus) rather than in decoration.

Lao comes first. Every screen is written and laid out for Lao script, whose stacked vowels and tone
marks need generous line height, and then for English. Screens are dense enough for desk work and
still usable on a phone in the field.

**Key Characteristics:**
- Flat, bordered surfaces on a Stone ground; no glass, no gradients on text, no decorative shadows.
- BizBlue carries every action and the current place; PropGreen marks success and selection; BizGold is decoration only.
- Montserrat for Latin, Noto Sans Lao for Lao, both shipped with the app.
- One focus ring, one press response, hover only where a pointer can hover.

## Colors

A deep institutional blue and a growth green on cool neutral greys, with one warm gold accent.

### Primary
- **BizBlue** (#0b3d91): primary buttons, links, the current navigation tab, focus rings, the unread badge, text selection. 10:1 with white text. Hover deepens to **BizBlue Deep** (#082f70); quiet controls hover to **Blue Wash** (#e6edf8).

### Secondary
- **PropGreen** (#1b8f5a): fills, icons and map selection only (4.1:1 on white, enough for graphics, not for body text). Success text uses **Green Ink** (#146c44, 6.5:1); success panels use **OK Wash** (#e5f3eb).

### Tertiary
- **BizGold** (#d4af37): the + of the wordmark and other purely decorative marks. 2.1:1 on white: never text, never a control edge, never the only carrier of meaning.

### Neutral
- **Stone** (#f4f6f8): page background.
- **White** (#ffffff): cards, inputs, header.
- **Slate Ink** (#1f2a36): body text (14.6:1 on white). The kit's **Slate** (#2e3a46) appears in the mark.
- **Muted** (#56636f): secondary text, hints, inactive tabs (6.2:1 on white, 5.7:1 on Stone).
- **Hairline** (#dde3ea): card edges and dividers (decorative).
- **Control Edge** (#8a96a3): input and select borders, 3:1 on white as WCAG 1.4.11 requires.
- **Warn Wash** (#fff4dc): warnings and errors background, always with text that names the problem.

### Dark mode
Follows `prefers-color-scheme`. Night (#0d1520) ground, Night Surface (#152030) cards, Night Ink (#e7ecf2) text, Night Muted (#a3b0be), Night Hairline (#273446), Night Control Edge (#5c6b7c). BizBlue lightens to Night Blue (#8eb1ee) with Night Blue Ink (#0a1730) text on filled buttons; success text is #7fd6aa. The mark sits on a white tile.

### Named Rules
**The One Blue Rule.** Only BizBlue means "you can act here" or "you are here". Never colour static text or decoration BizBlue.

**The Gold Is Jewellery Rule.** BizGold decorates; it never informs. If removing the gold would lose information, the design is wrong.

**The Token-Only Rule.** Components use the `--pt-*` properties, never raw hex. The map (WebGL) is the one exception and uses the same values.

## Typography

**Brand / Latin Font:** Montserrat (variable, `next/font`, self-hosted at build)
**Lao Font:** Noto Sans Lao (variable, `next/font`); Montserrat has no Lao glyphs, so Lao text falls through to it automatically.

**Character:** Montserrat's geometric, open capitals give the brand its confident voice; Noto Sans Lao keeps Lao text unlooped, modern and even in weight beside it.

### Hierarchy
- **Headline** (600, 1.5rem, 1.4): page titles (`h1`). Balanced wrapping, -0.01em tracking.
- **Title** (600, 1.125rem, 1.5): section headings (`h2`).
- **Body** (400, 1rem, 1.6): running text. Line height 1.6 is a floor for Lao script, not a style choice.
- **Label** (500, 0.875rem, 1.6): field labels, buttons, navigation, most UI text.
- **Caption** (400, 0.75rem, 1.6): hints under fields, attributions, timestamps.

### Named Rules
**The Lao Room Rule.** Never set line height below 1.5 on text that can be Lao, and never clip a text box vertically.

**The Tabular Numbers Rule.** Money, areas, dates and counts use tabular figures (`tabular-nums` on tables, `time` and `[data-numeric]`).

## Layout

Tailwind's 4px spacing scale. Page container `max-w-6xl` (1152px) for the header and map pages, `max-w-5xl` / `max-w-3xl` for record and form pages, with a 16px side gutter. Groups inside a card sit 8–12px apart; separate sections 24px. Forms are one column on phones and two or three columns (`md:grid-cols-2`, `md:grid-cols-3`) from 768px.

The header is one row from 1280px (mark, tabs, sign out, language switch); that width holds a staff member's seven tabs. Below 1280px the bar keeps the mark, a Menu button and the language switch, and the Menu button opens the same links as a list under the bar: visible group labels, 44px rows, sign out last behind a rule (WP-0112, replacing the WP-0055 scrolling strip). The header is not sticky: the landing page's step journey is, and two sticky bars would take a seventh of a phone screen.

## Elevation & Depth

Flat. Depth comes from tonal layering (white surfaces on the Stone ground, Night Surface on Night) and 1px Hairline borders, never from shadows. Map controls keep MapLibre's own small shadow.

### Named Rules
**The Flat Record Rule.** A record is a sheet of paper, not a floating object: no box shadows on cards, panels or buttons.

## Shapes

Small, consistent radii: 6px (`rounded-md`) on buttons, inputs, tabs and notices; 8px (`rounded-lg`) on cards and the map frame; full pills only for counts. Borders are 1px. No side stripes on boxes; use a full border, a wash or a leading label instead.

## Components

**Buttons: firm and quiet.** Primary is BizBlue fill with white label (semibold), 6×12px padding, 6px radius; hover BizBlue Deep. Secondary is a white button with a Hairline border; hover Blue Wash. Disabled buttons drop to 40% opacity with a not-allowed cursor and stay in place. Every button scales to 0.97 on press over 160ms (`cubic-bezier(0.23, 1, 0.32, 1)`); colours change over 150ms.

**Navigation tabs.** Muted label on no fill; the current page has Blue Wash fill, BizBlue semibold text and `aria-current="page"`. The notification tab carries a BizBlue count pill, repeated on the closed Menu button. The links are rendered once and restyled by breakpoint, never duplicated, so test ids and landmarks stay unique.

**Language switch.** A labelled group of two buttons, each language named in its own script (ລາວ, EN read as "English"); the current one is filled BizBlue and `aria-pressed`. It also sets `<html lang>`.

**Skip link.** First focusable element in the header; jumps to `#content`, which takes focus.

**Inputs and selects.** White fill, Control Edge border, 6px radius, 8×12px padding, a visible label above (never placeholder-only) and an optional caption hint below. Disabled at 50% opacity.

**Notices.** `role="alert"` on Warn Wash for errors, `role="status"` on OK Wash for success, 12px padding. The text names the problem and the way out.

**Cards.** White surface, Hairline border, 8px radius, 16px padding. Never nested.

**Focus.** One ring for every control: 2px BizBlue outline, 2px offset, keyboard only (`:focus-visible`).

**Map.** BizBlue boundaries, Blue Wash for the chosen province, PropGreen line and pin (with white stroke) for the chosen district and point.

## Do's and Don'ts

- **Do** use `--pt-*` tokens; add a token before adding a second use of a new colour.
- **Do** check every new text colour against its background at 4.5:1 (3:1 for large text and control edges), in light and dark.
- **Do** gate hover effects behind `(hover: hover) and (pointer: fine)` and remove motion under `prefers-reduced-motion`.
- **Do** write the product name as **BizProp+** in copy; the internal code name PropTech stays only in identifiers, ADRs and history.
- **Don't** animate keyboard actions, page changes or anything used dozens of times a day beyond the press response.
- **Don't** use the 1.9 MB horizontal or vertical logo SVGs from the kit (they embed a raster); use the B+ mark (`/brand/bizprop-mark.svg`) with the Montserrat Bold wordmark.
- **Don't** use emoji or Unicode symbols as icons, gradient text, glassmorphism, or eyebrow labels above headings.
- **Don't** put information in BizGold or rely on colour alone; pair colour with text or an icon.
