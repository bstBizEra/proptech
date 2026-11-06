# ROUND-0037: failed loads are visible (WP-0040)

Operator directive (2026-11-06): "Push it and start WP-0040". This follows the ROUND-0036 finding that some pages ignore a failed BFF call.

## Audit

Every web page load that calls `bff()` was reviewed: about 30 load paths in 20 files. Most hid a failure in one of these ways:

| Pattern | Effect | Where |
| --- | --- | --- |
| `r.ok ? r.data : []` | An outage looked like an empty list ("nothing waiting", "no assets", "no notifications") | claims and requests queues, mandates, companies, staff roles, valuation review queue, reference lists, decision history, case files, price lists, asset list, claim requests, inbox |
| `if (r.ok) set…` with nothing else | "Loading…" forever, or a blank section | deed review, reference unit panel, documents panel, invitations, valuation panel, review desk |
| any failure → "404" | A timeout looked like "not found" | asset, company and valuation pages |
| profile loaded empty on failure | **The empty form could be saved over an existing profile** | /profile |

## Change

- **`LoadFailed`** (`apps/web/components/LoadFailed.tsx`):
  - shows "This could not be loaded." plus the reason, using the same catalog key as everywhere else (for example `errTimeout` after the WP-0039 504);
  - has a **Try again** button;
  - is in Lao and English.
- **Each load path** now:
  - records the failure;
  - leaves the data unset, so a failed load never reads as empty;
  - renders `LoadFailed`.
- **Not-found** is shown only for 404 and 403.
- **The profile Save button** is disabled while the profile or consents failed to load.

Left as is: the notifications bell's unread badge. It polls, so showing 0 after a failed poll is acceptable for a badge.

## Verification

| Check | Result |
| --- | --- |
| Typecheck (workspace) | ✅ |
| Unit tests | web 21, api-client 105, mobile 80, i18n 3 |
| `e2e/load-errors.spec.ts` (desktop; real stack; the browser fails one BFF call, then lets the next through) | 3 pass: claims queue 504 → message, no "queue empty", Try again loads the real queue; asset list 502 → message, not "no assets", recovers; profile 504 → Save disabled, Try again loads the real profile |
| E2E mutants | **3/3 killed**: claims failure shown as empty; asset-list failure shown as "no assets"; save allowed over a failed profile load |
| Full web E2E | **77/77** |

## Learning

- **A load has three outcomes, not two: data, empty, failed.** Mapping "failed" to "empty" makes an outage look like a quiet day. On a form it can erase data.
