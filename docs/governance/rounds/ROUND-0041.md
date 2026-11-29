# ROUND-0041: Lao wording review package (WP-0044)

## Why

No Lao text has been reviewed by a native speaker (TCP-C3), and each round adds more. The text was spread
over five sources, so a reviewer could not see all of it, its English meaning, or where it appears.

## What was built

| Item | Detail |
| --- | --- |
| Builder | `.github/scripts/build_lao_review.py`. It reads the sources and never edits them. The build stops on any malformed source. |
| Package | `docs/l10n/lao-review/`: `lao-review.csv` (856 rows), `SUMMARY.md` and a README for the reviewer |
| Workbook | Generated with `--xlsx`, not committed. It has an instructions sheet, one sheet per section, a verdict drop-down (OK / CHANGE / UNSURE) and columns for a suggestion and a note. |
| Freshness | CI fails when the committed package differs from its sources |

| Section | Rows |
| --- | --- |
| Sign-in pages | 92 |
| App screens (web and mobile) | 596 |
| Text sent by the API (valuation disclaimer, push notification) | 2 |
| Province names | 18 |
| District names | 148 |

## Findings from building it

- **Unused catalog keys:** 4 keys are used by no screen: `subdistrict`, `englishOnly`, `openValuation` and `refCode`. They are marked UNUSED in the package so the reviewer can skip them. Removing them is left to a later change.
- **Flags:** 5 rows contain Latin letters inside the Lao:
  - the deed-number format hint (`PP-DDD-VVVV`) and its error message;
  - "TIN";
  - the language switcher;
  - a sign-in title that contains HTML markup.
  
  Each flag is a prompt for the reviewer to look, not a defect.
- **Context:**
  - 592 of the 596 app texts are traced to the screens that show them.
  - Error messages are labelled "after a failed request (any screen)".
  - Notification texts are labelled "notification inbox and bell".

## Verification

| Check | Result |
| --- | --- |
| Package tests | 7 passed |
| Mutants of the builder's guards | 6/6 caught: missing key, lost placeholder, no Lao script, stale check, BOM, screen search |
| `--check` | Up to date |

## Open

- **Reviewer:** the operator deferred the native-speaker review (2026-11-08). The package stays current through CI until a reviewer is named; all Lao wording remains unreviewed (TCP-C3 open).
- **Applying the answers:** a later work package.
- **Valuation disclaimer:** also needs legal review.
- **CI:** one run, pending the operator's go-ahead.
