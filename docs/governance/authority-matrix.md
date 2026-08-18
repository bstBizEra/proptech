# Authority Matrix and Autonomy Envelope

**Version:** 1.0.0 · **Effective:** 2026-08-19 · **Governed by:** `/AGENTS.md` (Master Mandate) §5–§6
**Root authority:** the operator (`OP-Vily`), who issued the mandate. The chain is
non-circular: operator → mandate → this matrix → Work Packages → changes. No
artifact downstream may enlarge the authority of anything upstream (Invariant 6).

## Runtime reality (recorded, not hidden)

The team currently executes on **one runtime** (a single Claude Code session)
performing multiple mandate roles. Per §5.1 this is permitted only for low-risk
change with independent *deterministic* verification. Consequences, binding until
a genuinely multi-runtime team exists:

- Deterministic gates (CI, schema validation, golden vectors, exact-revision
  digests) are the independent verifier for R1.
- Single-runtime "ballots" are recorded with an explicit `independence_limitation`
  and can never satisfy R3 quorum on their own.
- **R3 and R4 approvals resolve to the operator** — via structured decision
  prompt (as used for TF-001 ratification) or explicit instruction.

## Risk-class → mechanism (this environment)

| Class | Examples here | Decided by |
| --- | --- | --- |
| R0 | Read repo/infra state, measure, compare | Execute freely; record provenance |
| R1 | Docs, tests, isolated code, local infra config | Implement → CI + deterministic gates green → merge to `main` |
| R2 | DB schema, API contracts, dependency changes, shared compose env | R1 mechanism + impact/compatibility note + recorded ballot (independence limitation stated) + rollback path |
| R3 | Security policy, data migration affecting real data, model promotion, any production release | Operator decision, evidence package prepared by team |
| R4 | Trust roots, destructive data ops, legal acceptance, authority expansion, changes to `/AGENTS.md` or this matrix | Operator only, explicit and prior |

## Protected surfaces (changes are R2 minimum; the first two are R4)

- `/AGENTS.md` (the mandate) and `docs/governance/authority-matrix.md`
- `.github/workflows/` (CI gates) — R3
- `contracts/schemas/` (work/evidence/ballot contracts) — R2
- `contracts/valuation/golden-vectors-v1.json` (calculation contract) — R3; a change is a valuation-methodology decision
- `database/migrations/` — R2 (R3 once real data exists)
- `docs/governance/` (work packages, ballots, evidence, rounds) — append-only; supersede, never rewrite (Invariant 9)

## Separation of duties, single-runtime policy

For every material change the evidence receipt records which roles the runtime
performed and the conflict analysis. Minimum preserved: the runtime that
implements never *solely* attests its own success — a deterministic gate (CI on
the pushed revision) or the operator provides the independent leg.

## External authority boundaries (standing)

- Lao legal/regulatory interpretation, data rights to external sources, and any
  government-registry integration: `EXTERNAL_AUTHORITY_REQUIRED` — decision
  package prepared, transition blocked, unrelated work continues.
- Production activation (Stage 12): R3/R4 — operator.
- GitHub org/repo administration beyond this repo: operator credentials only.

## Budgets and circuit breakers (defaults; a WP may tighten, never loosen)

- Per-WP retry limit: 3 same-signature attempts, then approach must change; 2
  changed approaches, then quarantine and select other work.
- Scope breaker: touching files outside the WP's `affected.files` domains stops
  the change for re-classification.
- Evidence breaker: any gate result that cannot be reproduced marks the claim
  UNVERIFIED and blocks promotion.
