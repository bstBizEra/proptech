# Round 6 — Operator MVP Directive: PRD A-1 + Valuation Domain Extensions (2026-10-28)

**Verdict: ADVANCED** · WP-0007 (PRD v1.1.0 A-1), WP-0008 (domain code) · Stage 4 closure (WP-0006) still open.

## Trigger

Operator directive: "start build bProp+ / start MVP". It covers profiles (individual
or company), Lao title-based asset registration, multi-source pricing (appraisal
firms, Facebook/TikTok, user data), and criteria (building, land level, POIs,
access). Under Mandate §3, operator scope outranks the PRD, so it was recorded as
amendment A-1 rather than silently merged.

## Gap analysis (directive vs. PRD v1.0.0)

| Directive item | v1.0.0 state | A-1 action |
| --- | --- | --- |
| Individual profile | P1 FR-PRO-01 | unchanged |
| Company profile | P2 | **→ P1** with representative mandates |
| Title-deed asset registration | P1 FR-TTL/FR-AST, Sections 01–08 designed | unchanged; RN-0001 confirms the model (rights-based, barcode, survey separation) |
| Appraisal-firm price | R2 reference-price admin | **FR-MKT** source class, weight 1.00 |
| Facebook/TikTok price | absent | **FR-MKT** SOCIAL_LISTING, manual entry only, weight 0.30, **EF-09** |
| User-data price | absent | **FR-MKT** USER_REPORTED + FR-MKT-06 contributions |
| Building / land level / POIs / access | R2 adjustment criteria | **FR-VAL-07..09** in MVP |
| (added) range + confidence | R3 | **FR-VAL-10** in MVP (mandate §2 requires range/confidence) |

## Verification evidence

- `uv run pytest` (apps/api): **58 passed**: 36 pre-existing unchanged, plus 22 new in `test_market_evidence_and_criteria.py`.
- The hand-derived vector was computed from the PRD rules before the code ran. All 9 figures matched on the first run. The dataset digest `833143…3065` is a regression pin.
- Frozen contract untouched: `engine.py` and `golden-vectors-v1.json` show no diff.
- Adversarial coverage: 50-entry single-contributor flood (AB-09) has no effect on the median. Social-only evidence can never reach HIGH. Stacked discount below 0.60 raises ReviewRequired. Floats, non-positive prices, unknown criteria and unknown POI categories fail closed.
- Limitation: this is engine-level only. There is no persistence, API or UI yet, and all parameters are PROPOSED (C-6).

## BALLOT-0007 (R2 — PRD amendment A-1)

Bound artifact: this commit's `docs/prd/prd.md` v1.1.0. Scope originates from the
operator, so the runtime is not proposing its own scope. Deterministic leg: CI.
Independence limitation recorded (single runtime). Disposition:
**APPROVED_WITH_CONDITIONS**. New condition **C-6**: the operator ratifies the
PROPOSED methodology parameters before Stage 9 valuation acceptance. EF-09, EF-10
and EF-11 are registered.

## Measurement

| Metric | Before | After | Status |
| --- | --- | --- | --- |
| Directive items covered by testable FRs | 4/8 | 8/8 | MET |
| VERIFIED requirement rows (RTM) | 4 | 8 (+FR-MKT-03..05, FR-VAL-07..10 at engine level) | IMPROVED |
| Tests | 36 | 58 | IMPROVED |
| Open external facts | EF-01..08 | +EF-09..11 | RECORDED |
| Human intervention | — | Operator directive only (scope authority) | EXPECTED |

## Next action

1. **WP-0006 (Stage 4 closure):** ADRs; C-2 identity ballot (recommended: Release-1
   local auth behind the identity-adapter seam); fitness functions in CI. This sits
   on the critical path to E1 and user-bound slices.
2. In parallel, with no C-2 dependency: **VS-0** (geo reference tables + seed +
   audit spine), then VS-1 title capture, then VS-2 including S-E7-06
   price-observation persistence.

Operator decisions pending: C-6 parameter ratification; EF-09 legal review; EF-11 cost table; EF-08 SMS provider.
