# FE-14 — Lao and English localization

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Locale contract
Lao (lo) and English (en) P0 candidate; Thai deferred. Preserve route paths; choose locale via validated preference cookie and server context; do not store private data. Render document lang correctly and use Intl formatting with Asia/Vientiane display timezone, UTC timestamps, date-only tax dates without timezone shift. Decimal amounts use exact precision-safe formatter and explicit ISO currency, canonical m² and m. No automatic FX or unverified local area conversion. Unknown values localized as not recorded. Locale resources use stable message IDs, interpolation with escaping, plural rules; no string concatenation. Native Lao review required.

## Acceptance FE-A14
Check matching locale keys, long text, glyph rendering, date boundaries, money precision, units, keyboard and screen reader labels. Draft Lao strings are not approved translations. Example catalog is intentionally minimal, not full translation.
