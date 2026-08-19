# Round 4 — Stage 2 PRD Baseline (2026-08-19)

**Verdict: STAGE_GATE_PASSED (PRD_BASELINED)** — conditions C-5 (threshold
ratification) added; C-2/C-3/C-4 carried. WP-0004.

## Work executed

`docs/prd/prd.md` v1.0.0-baseline: 5 personas; capability map with R1/R2/R3
boundary and binding out-of-scope; 27 functional requirements across 7 groups
(REG/PRO/AST/TTL/DOC/VAL/AUD), each with priority + testable acceptance
criterion; 15 NFRs **all with numeric thresholds** (9 `[SET]`
engineering-standard, 6 `[PROPOSED]` business-sensitive); 11 abuse/edge cases
bound to countering requirements; release hypothesis + KPI targets.
`docs/prd/rtm.md`: initial RTM — the ahead-of-stage valuation engine, golden
vectors, migration, and admission gate are now formally requirement-bound
(FR-VAL-01/02, NFR-REP-01, invariant-2 rows = VERIFIED with exact evidence refs).

## Contradiction scan (recorded, none critical)

1. DB schema `bopen_reference` (migration 0001) presumes the identity/platform
   ruling that C-2 keeps open → flagged in RTM; rename decision folds into C-2
   at Stage 4. Not critical: schema is empty; rename is a reversible migration.
2. TF-001 §9 assumes bOPEN OIDC; FR-REG-01..04 are written
   mechanism-neutral so no PRD requirement depends on C-2's outcome.
3. Charter SI targets and PRD KPI table are mirrored (single source: PRD §6).

## Stage 2 exit-gate evaluation

| Gate | Result | Evidence |
| --- | --- | --- |
| Every priority requirement necessary, unambiguous, testable, risk-classified, traceable | PASS | 27 FRs tabled with acceptance criteria; all R1-class this release; RTM rows exist for every group |
| NFRs have measurable thresholds | PASS | 15/15 numeric; PROPOSED tags mark ratification-pending, none blank |
| No unresolved critical contradiction | PASS | Scan above; two minor items tracked into C-2 |
| MVP fits declared product boundary | PASS | §2 boundary cross-checked against Mandate §4.2 — no capability crosses it |

## BALLOT-0004 (R2 — stage-state advancement)

Decision: assign PRD_BASELINED at this round's revision. Disposition:
**APPROVED_WITH_CONDITIONS**; independence limitation recorded; CI is the
deterministic second leg; operator is reviewer of record for `[PROPOSED]` values.

- **C-5 (new):** the 6 `[PROPOSED]` NFR thresholds + 5 `[PROPOSED]` KPI targets
  require operator ratification at or before the Stage 4 freeze ballot; until
  then they gate design work but no irreversible commitment.
- Carried: C-2 (identity, Stage 4 — now also owns the `bopen_reference` rename),
  C-3 (breaker exercise, Stage 7), C-4 (user falsification, before Stage 9).

## Next action

Stage 3 — Requirement Decomposition and Backlog: epics/features/stories with
acceptance tests, dependency DAG, Definition of Ready/Done, vertical release
slices, and dependency-ordered Work Packages — the first implementation-bearing
WPs (registration + asset + title capture vertical slice) become READY.
