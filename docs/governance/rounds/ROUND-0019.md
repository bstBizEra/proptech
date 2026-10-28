# Round 19 — Professional Review Workflow (2026-10-28)

**Verdict: ADVANCED** · WP-0022 · S-E7-08 complete. Every valuation the system sends to review can now be resolved by people, maker-checker, without editing any record.

## Delivered

| Part | What |
| --- | --- |
| Schema (migration 0010) | `valuation.review_proposal` and `valuation.review_decision`, both append-only. **The checker can never be the maker**: the decision repeats the maker, tied to the proposal by a composite foreign key, and a CHECK forbids equality. New evaluation type PROFESSIONAL_REVIEW, linked to its proposal. New outcome DECLINED, only by review and never with a figure. New evidence subject EVALUATION for reviewer worksheets. Downgrade tested |
| Review API | **Case**: proposals with a preview of the figure each would issue, the decisions, and the criteria catalog. **Propose ISSUE**: confirmed criteria, price per m² inside its range, confidence, a building value exactly when the asset has buildings, and at least one cited scan-clean document of this case. **Propose DECLINE**: a reason code. **Decide**: a different reviewer, unrelated to the asset or requester, APPROVEs (a new immutable evaluation supersedes the case) or RETURNs (the case stays open) |
| Reproducibility | A reviewed figure is computed by the same engine, bound to `REVIEW:<proposal>` instead of a market dataset. It re-verifies like an automated one |
| Web | Review desk on `/admin/valuations/[id]`: proposals and decisions, a proposal form with criteria prefilled from the customer's answers, an upload-and-cite case file, and approve or return. The customer's result and history show "Reviewed by a professional" or the decline reason, with the bilingual notice |

## Control design

| Risk | Control | Proof |
| --- | --- | --- |
| A reviewer issues a figure alone | Maker ≠ checker in the API **and** the database (CHECK, plus a composite FK so the maker can't be misstated) | DB test, mutant |
| Conflict of interest | Neither proposer nor checker may be related to the asset or requesting party | DB test, mutant |
| A figure without basis | ISSUE requires cited, scan-clean documents of this case; the range must contain the price | DB tests, 2 mutants |
| Silent overrides | Exceeding the automated guard band is allowed for a reviewer but **recorded** as a limitation; the building value is disclosed | DB tests, 2 mutants |
| Rewriting history | Proposals and decisions are append-only; the review case is superseded, never edited; DECLINED can't carry a figure (DB) | DB tests, mutants |
| Stale or duplicate decisions | One pending proposal per case; approval only on an open case (CASE_CLOSED); a unique supersession link backs both | DB tests, 3 mutants |
| Mistaken for an appraisal | PROFESSIONAL_REVIEW_NOT_CERTIFICATION limitation and the bilingual notice | DB test, E2E |

## Verification evidence

| Check | Result |
| --- | --- |
| API (real PostGIS + S3 + ClamAV) | **321 passed**, 14 new in `test_valuation_review_db.py`. Hand-derived: 600.5 m² × 1,000,000 × 1.10 = **660,550,000** (range 594,495,000–759,632,500). With a 200M building: **860,550,000** |
| Mutation testing | **16/16 killed**, run against **both** valuation test files. One equivalent mutant (stale approval, caught by the DB unique link) was made distinguishable with a CASE_CLOSED code |
| Playwright | **52/52**, 4 new. Land with no evidence → review. Reviewer A uploads and cites a worksheet and proposes 800,000/m² (preview **440,000,000 LAK**, 385M–495M), and cannot approve it. Reviewer B approves. The customer sees the reviewed figure, the earlier case superseded, the "not certified" limitation, and the reproducibility check. Then the roles swap for a decline: the customer sees the reason and no figure |
| Clients | Typecheck clean; api-client 69, i18n 3, web 14, mobile 32 |

## In-round findings

- **Regression caught before push.** Making reproducibility building-aware passed the stored `0.0000` building value back into the engine for *automated* figures; they had been computed with `0`. The input digests differed, so automated results showed "not reproducible". The full regression caught it (2 API tests and the valuation E2E). Fixed: automated figures re-verify with building value 0; reviewed ones with their stored value. A mutant now pins this.
- **Process lesson.** The first mutation pass ran only the review tests, so it could not see that regression. Mutation runs now cover every test file that touches the mutated module.
- **Environment.** The Docker daemon in the dev container stopped between rounds; it and the containers were restarted. Data and the dev users persisted.

## Open items

| Item | Type | Release condition |
| --- | --- | --- |
| Who may sign a professional valuation in Lao PDR (valuer licensing) | External authority | Operator or legal ruling. Until then reviewed figures stay indicative, and reviewers are platform admins |
| EF-11 building cost table | External fact | Replaces reviewer-entered building values |
| C-6 PROPOSED parameters; EF-09; TCP-C3 (now including the review texts) | External authority | Unchanged |
| Valuer role separate from platform admin; site inspection; customer dispute; mobile and PDF | Next WPs | — |

## Next action

1. **Mobile valuation screens**: eligibility, questions, results including reviewed and declined.
2. **Mobile deed capture**: camera and file upload.
3. **Valuer role**: separate from platform admin, with a licence reference on each approval.
