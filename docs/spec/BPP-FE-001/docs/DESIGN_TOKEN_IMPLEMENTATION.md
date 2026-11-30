# FE-08 — Design tokens and responsive accessibility

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Token policy
Preserve UX design-tokens.json unchanged. Derive CSS variables from semantic light/dark colors; no hardcoded feature colors, no color-only status. Noto Sans Lao + Noto Sans fallbacks; approved locally hosted fonts. Proposed breakpoints 480/768/1200; 360px minimum target, 44 CSS px interactive target. At 360–767 use single-column, at 768–1199 collapsible nav, desktop 1200+ sidebar and split views. Test 360/480/768/1024/1200/1920 and 200% zoom. Tables use labeled horizontal scroll or card fallback; maps provide text alternatives. Use prefers-reduced-motion; visible focus, AA contrast target, semantic headings, labels and live announcements. Theme cookie stores only preference, not sensitive data.

## Acceptance FE-A08
Automated contrast checks plus keyboard, screen reader, Lao glyph and zoom review. No claim WCAG compliance before independent audit. CSS example mirrors source tokens; brand remains proposed.
