# 01 — Design system

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## Direction
Quiet, map-centric enterprise SaaS. Proposed identity: deep evergreen, neutral surfaces, restrained amber warnings; not an approved brand. Use Noto Sans Lao for Lao and Noto Sans for Latin/Thai with locally licensed fonts. No meaning conveyed by color alone.

| Token | Light | Dark |
|---|---|---|
| canvas | #F5F7F8 | #121C22 |
| surface | #FFFFFF | #1C2A32 |
| text | #172B32 | #F2F6F5 |
| muted | #50636B | #B4C4C9 |
| primary | #146B60 | #78D5BE |
| on-primary | #FFFFFF | #102C26 |
| border | #CBD5D8 | #50636B |
| danger | #A62236 | #FF9DA9 |
| warning | #805511 | #FFD28A |

Spacing 4/8/12/16/24/32/48; radii 6/10/16; body 16px/1.6, small 14px/1.55, title 24px/1.35, page heading 32px/1.3. Minimum interactive target proposed 44px. Verify contrast for actual combinations; target WCAG 2.2 AA, not certified.

## Component contracts
| Component | Inputs | States and requirements |
|---|---|---|
| AppShell | workspace, capabilities, locale | responsive nav; loading/no workspace; no unauthorized links |
| WorkspaceSwitcher | active membership list | current, switching, failed, revoked; clear prior workspace state |
| DataTable | rows, columns, cursor, filters | skeleton, empty, failed, scoped count; keyboard sortable headers |
| FormField | label, hint, error, required | accessible ID, error link, preserve non-sensitive draft |
| MoneyField | decimal string, currency | no float arithmetic; localized display; currency explicit |
| MapCanvas | authorized layers, geometry | no location permission, tile fail, invalid polygon; keyboard alternative |
| EvidenceCard | safe metadata, state, actions | quarantine, clean, rejected; no original thumbnail without grant |
| StatusLabel | state, text | icon/text not color alone |
| DisclosureBuilder | allowed fields, precision, audience | safe default, preview, policy conflict, expiry |
| JobStatus | state, request ID | pending, ready, failed, revoked; safe retry |
| ConfirmDialog | action, consequence, reason | focus trap, restore focus, no default destructive action |
| ErrorPanel | code, safe message, retry | no raw backend data; support request ID |

## Responsive layout
<480px single column and bottom action bar; 480–767px single column; 768–1199px collapsible sidebar and split panels where feasible; >=1200px 248px sidebar, flexible content, optional 320px inspector. Test 360/390/768/1024/1440/1920 widths. Map and table alternatives remain functional. No horizontal page scroll except deliberate table region. Use reduced-motion preferences. Acceptance: visible focus, screen reader labels, 200% zoom, Lao wrapping, contrast checks; UX-Q01/Q02/Q03 in SCREEN_REGISTRY.
