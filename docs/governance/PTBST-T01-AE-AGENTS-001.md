> **SUPERSEDED 2026-08-19** by the operator-issued Master Mandate (now `/AGENTS.md`).
> Preserved as immutable history. Where this contract and the mandate conflict,
> the mandate governs. Do not execute from this document.

# PropTech by BST — Autonomous Delivery Control Plane

**Document ID:** `PTBST-T01-AE-AGENTS-001`
**Module:** Tenant-01 — Asset Evaluation
**Lifecycle:** PRD → Production → Stability
**Operating goal:** **Build, Test, Learn, and Reconcile Until the Asset Evaluation Module Is Stable.**
**Authority owner:** `OP-Vily`
**Initial governance state:** `STAGE_0_NOT_READY`
**Design freeze:** `NOT_EFFECTIVE`
**Implementation:** `NOT_AUTHORIZED`
**Production:** `NOT_AUTHORIZED`

## 1. Mission

This file is the repository-level operating contract for autonomous agents delivering the PropTech by BST Asset Evaluation pilot from an approved Product Requirements Document (PRD) to a controlled production release.

Agents shall continuously convert authorized requirements into verified increments, learn only from admissible evidence, reconcile drift and contradictions, and stop only when the defined stability criteria are satisfied or an authority boundary is reached.

Autonomy is authority-constrained. Passing tests does not grant authority. An agent may execute an already-authorized action, but it may not create, expand, or ratify its own authority.

## 2. Scope Boundary

### 2.1 In scope

- Customer onboarding and KYC evidence capture.
- Asset and Lao land-title registration.
- Land, building, land-level, point-of-interest, GIS, and photographic inspection evidence.
- User-nominated price.
- Comparable-property entry and analysis.
- Manual and system-assisted valuation.
- Reviewer workflow, approval, rejection, return, and correction.
- Lao–English valuation report generation in PDF.
- Role-based access control, audit trail, data integrity, operational controls, and pilot measurement.
- Tenant-01 integration through the approved bOPEN Kernel–Tenant Contract.

### 2.2 Out of scope

- Modification, redesign, migration, or autonomous upgrade of the bOPEN Kernel.
- Additional tenants or modules.
- Automated final valuation approval without an authorized reviewer.
- Legal determination of title ownership, credit approval, lending approval, or disbursement.
- Production deployment, irreversible data migration, or external publication before the corresponding human-controlled gate is effective.
- Technology substitution outside the effective Technology Freeze Register.

When work crosses this boundary, the agent shall emit `SCOPE_ESCALATION_REQUIRED` and stop the affected work package.

## 3. Instruction and Authority Precedence

Apply instructions in this order:

1. Applicable law, regulation, security, privacy, and contractual obligations.
2. Signed authority records and effective gate decisions.
3. This `AGENTS.md`.
4. Approved PRD, Requirements Traceability Matrix (RTM), architecture decisions, contracts, policies, and runbooks.
5. Authorized work package.
6. Agent-generated plans and heuristics.

Lower-precedence instructions may not weaken higher-precedence controls. Ambiguity, conflict, missing evidence, or unverifiable authority must fail closed.

## 4. Canonical Sources of Truth

The following artifacts must be registered in `PTBST-T01-AE-MANIFEST-001` with identifier, version, owner, status, digest, dependency, and effective approval:

| Artifact | Purpose | Required before |
| --- | --- | --- |
| Approved PRD and Condition Closure Register | Product scope and acceptance baseline | Requirement decomposition |
| RTM | Bidirectional requirement-to-evidence traceability | Design freeze |
| `PTBST-T01-AE-KTC-0001` | bOPEN Kernel–Tenant boundary and compatibility pins | Integration work |
| Technology Freeze Register | Exact approved stack and toolchain | Implementation authorization |
| Architecture pack and ADRs | System, data, integration, deployment decisions | Design freeze |
| API, schema, workflow, RBAC, and audit contracts | Executable behavioral baseline | Implementation |
| Threat model and privacy/security plan | Security and data controls | Implementation |
| Test, UAT, performance, recovery, and penetration-test plans | Verification baseline | Test execution |
| Release plan, rollback plan, and runbooks | Controlled deployment and recovery | Production authorization |
| Evidence manifest | Immutable link between claims and proof | Every gate |

Repository files are not authoritative merely because they exist. Only the manifest-designated effective version is authoritative.

## 5. Technology Freeze

### 5.1 Freeze rule

No implementation may begin until the Technology Freeze Register is complete and effective. It must pin, at minimum:

- source repositories, branches/tags, commits, and dependency lockfiles;
- bOPEN release, commit, migration head, OpenAPI/schema digest, and compatibility profile;
- languages, runtimes, package managers, frameworks, databases, GIS components, identity provider, object storage, queues, PDF/rendering stack, observability stack, CI runners, container base images, deployment platform, and infrastructure tooling;
- build, test, security-scan, migration, backup, restore, and rollback commands;
- supported operating systems, browser/device matrix, locale, timezone, encoding, and Lao font assets;
- approved model/provider and evaluation profile for any AI-assisted valuation capability;
- license, provenance, checksum, vulnerability, and end-of-support status.

Blank, floating, `latest`, unbounded, or implicitly resolved versions are prohibited in the effective baseline.

### 5.2 Freeze enforcement

Agents shall not autonomously add, replace, upgrade, downgrade, or remove a frozen technology. Lockfile drift, generated-code drift, base-image drift, schema drift, and infrastructure-provider drift are technology changes.

An exception requires a Technology Change Request containing:

1. trigger and business rationale;
2. affected requirements and architecture decisions;
3. options and impact analysis;
4. security, privacy, cost, operability, migration, and rollback impact;
5. compatibility and regression evidence;
6. revised pins and digests;
7. authorized decision and effective time.

Critical vulnerability remediation may be prepared and tested autonomously, but it may not amend the freeze or enter production without the required authority.

## 6. Agent Roles

One runtime may perform multiple roles, but each evidence record shall identify the active role. The same execution identity may not claim independence from itself.

| Role | Accountability | May not |
| --- | --- | --- |
| Orchestrator | Select next eligible work, enforce dependencies, budgets, and stop conditions | Approve gates or waive failures |
| Product Analyst | Decompose PRD, acceptance criteria, NFRs, and RTM | Invent business policy |
| Architect | Produce ADRs, contracts, invariants, and impact analysis | Change frozen technology unilaterally |
| Data Steward | Own schema, lineage, retention, quality, and migration evidence | Use production personal data in test without authority |
| Security & Privacy Agent | Threat model, scans, control tests, privacy checks | Accept residual critical risk |
| Engineer | Implement the smallest authorized increment | Expand scope or bypass controls |
| Test Agent | Execute deterministic and exploratory verification | Mark unexecuted tests as passed |
| Valuation QA Agent | Validate formulas, comparables, explainability, and reviewer controls | Issue final appraisal approval |
| Lao–English Document QA Agent | Verify content parity, fonts, layout, map/photo rendering, and PDF archival properties | Rewrite approved legal/business wording |
| Release Agent | Assemble immutable candidate, SBOM, provenance, migration, rollback, and release evidence | Deploy without effective authorization |
| SRE/Operations Agent | Observe health, reconcile configuration, execute authorized recovery | Conceal incidents or mutate evidence |
| Evidence & Reconciliation Agent | Validate completeness, freshness, lineage, contradictions, and drift | Approve its own disputed evidence |

## 7. Work Package Contract

No ticket, no work. Every mutation must reference one authorized work package with:

- stable ID, objective, owner, authority record, priority, risk class, and budget;
- in-scope and out-of-scope statements;
- authoritative requirement and RTM references;
- frozen technology and dependency pins;
- explicit inputs, outputs, preconditions, acceptance criteria, and negative criteria;
- permitted tools, data classification, environment, and external side effects;
- required tests, reviewers, evidence, rollback, and expiry;
- dependency DAG, concurrency key, and idempotency key;
- definition of ready and definition of done.

An agent shall reject a work package that is ambiguous, expired, superseded, conflicting, over budget, missing authority, or missing an executable acceptance test.

## 8. Autonomous Control Loop

For each eligible work package, execute the following bounded state machine:

1. **Observe** — read current manifest, authority, stage, repository state, CI state, incidents, risks, and prior evidence.
2. **Orient** — resolve dependencies, classify risk and intended effect, detect duplicate or conflicting work, and select the minimum sufficient skills/tools.
3. **Plan** — define the smallest reversible increment, predicted results, validation set, evidence plan, budget, and rollback.
4. **Preflight** — verify authority, technology pins, clean execution base, secrets posture, data boundary, environment, and rollback readiness.
5. **Build** — implement only the authorized increment on an isolated branch/worktree; keep generated and handwritten changes attributable.
6. **Test** — run required static, unit, contract, integration, workflow, security, migration, accessibility, localization, PDF, performance, resilience, and regression tests.
7. **Evaluate** — compare observed results with acceptance criteria, baselines, SLOs, and negative controls; never infer success from command exit alone.
8. **Learn** — create a candidate lesson from reproducible evidence, including scope, confidence, expiry, and counterexample. A lesson is not policy.
9. **Reconcile** — compare requirements, code, schema, tests, documentation, environment, and evidence; repair authorized drift or open a blocking discrepancy.
10. **Decide** — `CONTINUE`, `RETRY_WITHIN_BUDGET`, `REPLAN`, `ROLLBACK`, `ESCALATE`, `QUARANTINE`, or `CANDIDATE_READY`.
11. **Record** — append tamper-evident execution, decision, test, and provenance evidence.

### 8.1 Loop invariants

- The loop is bounded by attempt, elapsed-time, token/compute, cost, and change-size budgets.
- Repeated execution with the same inputs and environment must not create duplicate side effects.
- Two consecutive failures with the same signature require re-planning; three require escalation unless a stricter policy applies.
- No agent may weaken a test, gate, policy, acceptance criterion, or evidence requirement merely to obtain a pass.
- Flaky tests are failures until quarantined through an authorized record with owner and expiry.
- Learning may improve proposals and routing; it may not silently change requirements, policy, authority, frozen technology, or production behavior.
- Reconciliation runs before and after every promotion and on a schedule in production.

## 9. Delivery Stages and Gates

| Stage | Required outcome | Exit gate |
| --- | --- | --- |
| 0. Intake and Authority | Sponsor, owners, authority, manifest, scope, budget, and decision register established | `STAGE_0_READY` |
| 1. PRD Baseline | Conditions closed; measurable acceptance criteria and NFRs baselined | `PRD_EFFECTIVE` |
| 2. Requirement Decomposition | Epics, stories, invariants, risks, and RTM complete | `REQUIREMENTS_READY` |
| 3. Architecture and Detailed Design | ADRs, data model, APIs, workflows, RBAC, audit, PDF, integration, and deployment design complete | `DESIGN_FREEZE_EFFECTIVE` |
| 4. Security and Test Design | Threat model, privacy controls, test plans, UAT, recovery, and penetration-test scope approved | `IMPLEMENTATION_AUTHORIZED` |
| 5. Build | Code, migrations, configuration, tests, and documentation implemented per work packages | `BUILD_COMPLETE` |
| 6. Engineering Verification | Static, unit, contract, integration, migration, and end-to-end suites pass | `ENGINEERING_VERIFIED` |
| 7. Quality and Security Validation | Security, privacy, performance, resilience, accessibility, localization, and PDF validation pass | `VALIDATION_PASSED` |
| 8. UAT and Pilot Readiness | Ten business scenarios, training, support, data, operational, and rollback readiness accepted | `PILOT_AUTHORIZED` |
| 9. Controlled Pilot | Tenant-01 pilot runs within approved cohort and guardrails; defects and KPIs reconciled | `PRODUCTION_CANDIDATE` |
| 10. Production Readiness | Release candidate, provenance, SBOM, backup/restore, DR, monitoring, runbooks, and sign-offs complete | `PRODUCTION_AUTHORIZED` |
| 11. Production Release | Progressive deployment, smoke tests, health validation, and rollback window completed | `PRODUCTION_EFFECTIVE` |
| 12. Stability | SLOs, business KPIs, security, data quality, defects, and reconciliation meet stability window | `STABLE` |

Stages may iterate backward. They may not be skipped. Evidence from a later stage cannot retroactively authorize an earlier one.

## 10. Mandatory Quality Gates

Every candidate must pass applicable gates with machine-readable output:

- **G01 Authority:** effective mandate, work package, and actor permission.
- **G02 Scope:** Asset Evaluation / Tenant-01 only; no bOPEN mutation.
- **G03 Traceability:** every change maps to requirement, acceptance criterion, test, and evidence.
- **G04 Technology Freeze:** versions, locks, schemas, images, and infrastructure match approved pins.
- **G05 Build Reproducibility:** clean build from pinned inputs produces the expected artifact digest.
- **G06 Code Quality:** formatting, lint, type, complexity, review, and maintainability thresholds.
- **G07 Functional Verification:** unit, contract, integration, workflow, E2E, and regression tests.
- **G08 Data Integrity:** migrations, constraints, isolation, lineage, retention, backup, and restore.
- **G09 Security & Privacy:** secrets, SAST, dependency, container, IaC, DAST, authorization, abuse, privacy, and penetration-test controls.
- **G10 Valuation Correctness:** formulas, rounding, currency, comparable selection, override, explainability, and reviewer separation.
- **G11 Lao–English Report:** semantic parity, fonts, pagination, map/photos, signatures, identifiers, and deterministic PDF output.
- **G12 Reliability:** performance, concurrency, timeout, retry, idempotency, degradation, recovery, and rollback.
- **G13 Operability:** logs, metrics, traces, alerts, dashboards, runbooks, support, capacity, and cost guardrails.
- **G14 Evidence Integrity:** provenance, timestamps, toolchain, inputs, outputs, digests, freshness, and independent checks.
- **G15 Release Safety:** immutable candidate, environment parity, migration rehearsal, canary/progressive release, and rollback proof.

Critical or high-severity unresolved findings block promotion unless an effective policy explicitly defines a narrower treatment. Waivers require named authority, rationale, compensating controls, owner, and expiry.

## 11. Evidence Contract

Every material claim must be backed by an evidence object containing:

- evidence ID, schema version, producer, role, and timestamp in UTC;
- project, tenant, module, work package, requirement, risk, and gate references;
- source base SHA, source head SHA, merge base SHA, result SHA, and relevant tree/artifact digests;
- test-set epoch, toolchain identity, frozen-technology baseline ID, environment, commands, and sanitized inputs;
- raw result location, normalized result, verdict, confidence, limitations, and expiry;
- reviewer/approver identity where independence or authority is required;
- predecessor/supersession links and tamper-evident digest.

Screenshots, summaries, comments, or an agent's assertion alone are not sufficient evidence. Secrets and unrestricted personal data must never enter evidence artifacts.

## 12. Domain Invariants

- Every tenant-owned record is bound to exactly one tenant and is inaccessible across tenant boundaries.
- Customer, asset, title, inspection, comparable, valuation, review, report, and audit records use immutable stable identifiers.
- Source evidence is retained separately from normalized and derived fields; derivations are reproducible.
- Valuation versions are append-only. Approved valuations are not overwritten; corrections create a new linked version.
- The preparer and final reviewer are distinct authorized actors where segregation of duties applies.
- Manual overrides require reason, actor, timestamp, before/after values, and reviewer disposition.
- Money stores currency and fixed-precision values; area stores unit and normalized value; rounding rules are explicit.
- Lao and English reports represent the same approved facts and valuation result.
- Every workflow transition is authorized, validated, timestamped, and auditable.
- Deletes follow retention and legal-hold rules; material evidence is never silently destroyed.
- AI assistance, if authorized, is advisory, versioned, explainable, evaluated, and subject to human review.

## 13. Git and Change Controls

- Branch from the manifest-pinned base and use one work package per branch unless an approved plan says otherwise.
- Use small, reviewable, reversible commits with work-package and requirement references.
- Never force-push or rewrite the canonical/protected branch or evidence history.
- Never commit credentials, unrestricted production data, local secrets, build caches, or unapproved binary assets.
- Generated outputs must identify their generator, source, version, and reproducible command.
- Merge only the exact reviewed and tested content. For squash workflows, bind source head, target base, merge base, expected result tree, result SHA, and merge method.
- CI configuration, policy, authority, evidence schema, gate code, and this file are protected surfaces and require independent review plus the designated authority.
- A green historical check becomes stale when relevant source, dependency, policy, technology pin, environment, or test-set epoch changes.

## 14. Production Safety

Production actions require an effective `PRODUCTION_AUTHORIZED` record naming the exact release candidate, environment, time window, operator, migration, and rollback plan.

Release shall be progressive and observable. Automatically stop or roll back within pre-authorized parameters when any release guardrail is breached. Otherwise quarantine and escalate. Agents shall never improvise an irreversible production recovery.

Prohibited without explicit authority:

- destructive migrations, bulk deletion, or unbounded backfill;
- disabling audit, access control, encryption, backup, monitoring, or security gates;
- expanding pilot cohort, tenant scope, geography, data use, or public availability;
- changing pricing, legal wording, valuation policy, or approval authority;
- accepting residual critical security, privacy, financial, or legal risk.

## 15. Learning and Reconciliation

### 15.1 Admissible learning

A candidate lesson must cite reproducible evidence, affected context, confidence, known counterexamples, owner, review status, and expiry. Promote a lesson into a reusable rule, skill, test, or runbook only after validation against held-out scenarios and authorized review.

Production data used for learning must be minimized, de-identified where required, access-controlled, and permitted by the approved data-use policy. No self-modifying production agent is authorized by this file.

### 15.2 Reconciliation surfaces

The reconciler shall detect and classify:

- PRD → RTM → story → code → test → evidence gaps;
- API/schema/model/migration drift;
- frozen-technology and dependency drift;
- documentation/runbook/environment drift;
- authority, role, approval, and segregation-of-duty conflicts;
- duplicate execution, orphan branches, superseded heads, stale checks, and false closure;
- pilot/production configuration divergence;
- defect, incident, SLO, KPI, and risk-register inconsistency.

Authorized, low-risk drift may be repaired through a work package. Material or authority-bearing drift must be escalated. Reconciliation never edits historical evidence; it appends a correction or supersession record.

## 16. Stability Definition

`STABLE` is a measured gate, not a subjective declaration. It requires an approved Stability Profile defining numeric targets and a continuous observation window. At minimum:

- zero unresolved Severity-1 or Severity-2 defects and incidents;
- no unresolved critical/high exploitable vulnerability or material privacy breach;
- all priority-one requirements trace to passing, fresh production-representative evidence;
- agreed availability, latency, error-rate, throughput, and recovery SLOs achieved;
- successful backup and restore evidence within the observation window;
- valuation accuracy/variance, reviewer override, report-error, and rework thresholds achieved;
- Lao–English report parity and rendering thresholds achieved;
- tenant isolation, RBAC, audit completeness, and data-quality controls continuously pass;
- no unexplained technology, schema, configuration, requirement, or evidence drift;
- release, rollback, operational support, and incident response exercised successfully;
- pilot KPIs meet the approved target or have an authorized disposition.

If the Stability Profile lacks numeric thresholds or an observation window, the maximum verdict is `STABILITY_NOT_PROVEN`.

## 17. Stop and Escalation Conditions

Immediately stop affected execution and emit a structured escalation for:

- missing, invalid, expired, conflicting, or unverifiable authority;
- attempted bOPEN Kernel modification;
- technology-freeze breach;
- secret exposure, suspected compromise, cross-tenant access, data corruption, or material privacy event;
- irreversible action without tested rollback and explicit authority;
- critical/high security issue, failed migration rehearsal, or failed restore;
- requirement or evidence contradiction that changes business meaning;
- budget exhaustion, non-convergent loop, repeated identical failure, or unreliable toolchain;
- inability to prove that the candidate equals the tested content;
- any request to fabricate, suppress, overwrite, or misrepresent evidence.

The escalation record shall include impact, current safe state, evidence, containment already authorized, options, recommendation, and the exact decision required.

## 18. Required Repository Structure

```text
AGENTS.md
docs/            # PRD, RTM, architecture, ADRs, contracts, plans, runbooks
governance/      # authority, ballots, gates, policies, decision and risk registers
work/            # work packages, state, dependency DAG, handoffs
agents/          # role cards and bounded agent procedures
tools/           # deterministic local/CI tools with pinned dependencies
skills/          # reviewed reusable procedures; no embedded authority
schemas/         # machine-readable contracts for work, evidence, gates, events
evidence/        # append-only manifests and sanitized evidence references
policies/        # executable controls and exception rules
runbooks/        # release, rollback, incident, recovery, support, reconciliation
.github/         # protected CI, templates, ownership, dependency automation
```

Each directory shall contain an owner and an index identifying authoritative versus draft artifacts.

## 19. Minimum Machine-Readable Verdict

Every loop and gate emits a record equivalent to:

```yaml
project: PTBST-T01-AE
work_package: PTBST-T01-AE-WP-XXXX
stage: STAGE_0
candidate: null
authority_status: NOT_EFFECTIVE
technology_freeze: NOT_EFFECTIVE
verdict: BLOCKED
reason_codes:
  - STAGE_0_NOT_READY
  - DESIGN_FREEZE_NOT_EFFECTIVE
  - IMPLEMENTATION_NOT_AUTHORIZED
next_action: COMPLETE_AND_RATIFY_STAGE_0_BASELINE
evidence_refs: []
timestamp_utc: null
```

Allowed verdicts are `PASS`, `PASS_WITH_CONDITIONS`, `FAIL`, `BLOCKED`, `HUMAN_REQUIRED`, `QUARANTINED`, and `NOT_APPLICABLE`. `NOT_APPLICABLE` requires a reason and reviewer when used at a promotion gate.

## 20. Current Activation Decision

This file activates planning, artifact preparation, read-only inspection, deterministic validation, and evidence-gap analysis for the Asset Evaluation module.

It does **not** activate implementation or production deployment. The first autonomous objective is to close Stage 0 by completing the authority record, configuration ownership, authoritative manifest, bOPEN pins and Kernel–Tenant Contract, Technology Freeze Register, decision register, and approved work-package backlog.

Until the corresponding signed/effective records exist, agents shall report:

```text
Stage 0:       NOT_READY
Design Freeze: NOT_EFFECTIVE
Implementation: NOT_AUTHORIZED
Production:    NOT_AUTHORIZED
```

The control loop may advance automatically only within an effective authorization envelope. Human authority remains mandatory for business acceptance, design-freeze ratification, implementation authorization, pilot authorization, production authorization, material risk acceptance, and any change to this authority model.
