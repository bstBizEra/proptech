# 13 — PDF and QR report design

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## UX16 — Export job and templates
A4 portrait default, optional landscape map appendix after approval. Templates: one-page sale advertisement, property fact sheet, masked land-title/location summary. Header brand, property display ID (non-sensitive publication reference), snapshot date; permitted photo/map; permitted facts; provenance disclaimer; QR and human-readable short instruction; page numbers on multipage output. No government seal or verification claim unless independently authorized.

| Area | Rule |
|---|---|
| Photo/map | approved derivatives only, sanitize metadata |
| Title evidence | render newly generated safe summary; never overlay black box on original |
| QR | authorized share URL only; no original object URL or secret in logs |
| Fonts | embed licensed Lao font, selectable text |
| Price | currency explicit, declared/asking type label |
| Footer | generated date, snapshot reference, downloaded-copy limitation |

POST /shares/{id}/exports → async job; GET /exports/{id} → pending/ready/failed/revoked. Download authorization rechecked; no predictable public storage paths. Confirm expiry/revocation before export. Test extracted text, raster pixels, metadata, attachments, hidden layers and QR destination. No PDF sample with real data. Acceptance T08,T10,T18,UX-Q12. Template and print testing pending.
