# 14 — Localization and frontend conventions

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## Locale and formatting
Lao and English P0; Thai proposed follow-on pending translation review. Locale keys, no string concatenation; Noto Sans Lao font fallback; local names preserve authoritative spelling and source. Asia/Vientiane display timezone, UTC storage; date-only tax due dates treated according to approved API semantics. Decimal strings for money/areas; currency LAK/USD/THB explicit, no implicit conversion. m² canonical; dimensions m; optional local area units only after conversion conventions verified. Unknown values use “Not recorded” rather than zero.

| Key | English | Lao draft (native review required) |
|---|---|---|
| property.title | Property | ຊັບສິນ |
| property.land | Land | ທີ່ດິນ |
| document.deed | Land title deed | ໃບຕາດິນ |
| property.area | Land area | ເນື້ອທີ່ດິນ |
| tax.title | Land tax | ອາກອນທີ່ດິນ |
| location.title | Location | ທີ່ຕັ້ງ |
| share.private | Private | ສ່ວນຕົວ |
| common.save | Save | ບັນທຶກ |

## Frontend boundaries
Proposed Next.js/TypeScript shell, typed API adapter, locale resources, feature modules by SDD domain; server-derived capabilities, workspace-scoped cache keys, sensitive requests no-store, no client-only authorization. API errors map to local keys with safe fallback. 401 reauthenticate; 403/404 safe unavailable; 409 conflict; 422 field errors; 428 refresh version; 429 retry guidance; 503 temporary unavailable. Do not cache restricted responses in service worker or local storage. Test real Lao glyph rendering, long translations, screen-reader labels and PDF font embedding. Acceptance UX-Q01–Q05/Q08/Q12.

## Open decisions
Brand approval, locale glossary and native review, accessibility audit, actual stack/repo inspection, map licensing and data residency, privacy/consent/retention, exact API gaps, scope and role seed approval, offline device security, public recipient mechanism, PDF template approval, tax rules, official registry and valuation standards all remain unresolved. No real customer data or official claims until relevant gates clear.
