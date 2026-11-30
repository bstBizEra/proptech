# UI-01 — Visual Design System
> BPP-UI-001 | v1.0.0-rc.7 | Proposed

## Design direction
Map-centric enterprise SaaS, quiet neutral canvas, teal primary actions, clear property evidence and authority status. Use Noto Sans Lao / Noto Sans; no approved logo or high-fidelity artwork is implied. Existing tokens are preserved; supplemental tokens define layout only.

## Layout and components
12-column desktop grid, 24px gutters; tablet 8 columns, 16px gutters; mobile 4 columns, 16px gutters. Header 64px desktop / 56px mobile. Tenant rail 248px expanded / 72px collapsed. Public pages have no tenant rail. Forms use persistent labels, inline validation and a summary for multiple errors. Tables support scoped cursor paging and accessible headers. Map and table have alternative list/form modes. Confirmation dialogs show exact action and affected record, restore focus and never default to destructive action. Status chips combine text and icon. Loading skeletons must not imitate sensitive values.

## Typography
Proposed body 16px/1.6, compact metadata 14px/1.6, page heading 28px/1.35, section heading 20px/1.45. Allow Lao glyph ascenders and descenders; never truncate essential labels. Use tabular numbers for amounts. Dark/light contrast must be measured rather than assumed.

## Shared rules
## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## Acceptance
Review each semantic token pair for contrast, 200% zoom, keyboard navigation, reduced motion, touch targets, Lao line height and all component states. No claim of tested compliance.
