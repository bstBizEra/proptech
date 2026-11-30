# Gap analysis: BPP-ENG-001 v0.5.0-draft against the current repository

**Compared:** [BPP-ENG-001 v0.5.0-draft](../spec/BPP-ENG-001/README.md) (BizProp+ Engineering Execution Package, 1 December 2026, "Proposed operating baseline; no execution or approval implied") against the repository at `main` `233f0ca`: the root `AGENTS.md` mandate, `docs/governance/`, the Work Package schema and admission check, `.github/workflows/ci.yml`, the ADRs, and the work merged so far (WP-0001 to WP-0083).

**Purpose:** show which of the package's process rules the repository already enforces, which it lacks, and which contradict its governance; and how the package's 85-task registry relates to what is already built.

**Status of this document:** advisory. It proposes; it authorizes nothing. The package is a proposal (AGENTS.md §3, level 11). It says so itself: it is "an overlay proposal; never replace existing agent instructions silently". Changing the root `AGENTS.md` or the authority matrix is R4 and is the operator's decision. It builds on the [SDD](BPP-SDD-001-gap-analysis.md) and [UX](BPP-UX-001-gap-analysis.md) gap analyses and reuses their decisions (D-1 to D-13, U-1 to U-11).

**How it was made:** two read-only agents compared the process documents and the task registry with the repository. These claims were re-checked by hand:

- The admission check requires `[WP-NNNN]` in every commit message (`.github/scripts/check_wp_admission.py`, `WP_REF`).
- CI has no lint job.
- `docs/governance/stage-state.md` still lists Stage 6 as NOT_STARTED.
- `docs/adr/` holds ADR-0001 and ADR-0002 only.
- The registry graph, recomputed: 85 tasks, acyclic, and 74 of them depend, directly or through other tasks, on module M02 (workspaces).

Nothing was run beyond that graph check. The module documents the registry cites (BPP-MOD-001) are not in the repository, so task-level calls are made from task titles, module ids and the earlier gap analyses, and are marked UNVERIFIED where unsure.

Provenance: source — the ENG package (hash-checked, see its README) and the repository above. Timestamp — 2026-12-01. Agent — Claude (Motor Agent), WP-0085.

---

## 1. Summary

The package was written without the repository; its own `MEMORY.md` says no code repository was inspected. About half of its process rules already exist here under other names:

| Package rule | Where the repository already has it |
|---|---|
| Implementer is never the reviewer | AGENTS.md §5.1 |
| Evidence bound to the exact commit | Invariant 5 |
| Merged is not released | AGENTS.md §11.8 |
| Migration round-trip on a disposable database | CI database job |
| Contract drift checks | CI Clients job |
| Handoff and context packets | `contracts/schemas/handoff.schema.json`, `context-receipt.schema.json` |
| Modular monolith on PostGIS | technology freeze |

The rest splits into three groups:

- **Contradicts the repository's governance or decisions (§4):**
  - A human approver at every gate, against the autonomy rule in AGENTS.md §6.4, which reserves human approval for R3 and R4.
  - Gates G0–G7, against the repository's stages 0–14 and gates G01–G09.
  - `feat/…` branches and commit messages without a Work Package reference, which the admission check rejects.
  - Pull requests into an integration branch, where R1 merges to `main`.
  - Forced RLS and two-tenant tests, against ADR-0002.
  - A 13-role taxonomy and a ban on one runtime holding several roles, against the 19 roles in AGENTS.md §5 and the single-runtime policy in the authority matrix.
  - A parallel ADR series (ENG-ADR-001…).
- **Genuine gaps worth adopting (§5):** failing-test-first evidence, a lessons register, a research registry index, task claims, a dependency licence record, restore drills, a lint gate.
- **The task registry cannot run as written:**
  - 74 of its 85 tasks wait, directly or through other tasks, on M02 (workspaces), which ADR-0002 defers.
  - Several modules are already built.
  - Its G0 is not this repository's Stage 0.

## 2. Process documents

| Package item | Status | Evidence in repository | Gap / note |
|---|---|---|---|
| Read the existing AGENTS.md first; overlay, never replace | BUILT | Root `AGENTS.md` §3 source order; authority matrix lists AGENTS.md as R4 | The package stays subordinate |
| Task ID, base SHA, branch, allowed paths | BUILT | `contracts/schemas/context-receipt.schema.json`; Work Package `scope` | The package's task ID is a WP-NNNN here |
| Claim a task through a coordinator; 4-hour lease | PARTLY / MISSING | Governor role in AGENTS.md §5 | No claim or lease mechanism; parallel sessions coordinate by hand (WP-0079 to WP-0083) |
| Failing test before code (RED, GREEN, REFACTOR) | MISSING (as a rule) | Tests exist in every job | Failing-first evidence is not required |
| Small PR with evidence and an independent reviewer | PARTLY | `contracts/schemas/evidence-receipt.schema.json`; authority matrix | For R1, CI is the independent leg, not a second reviewer |
| Implementer is never the reviewer | BUILT | AGENTS.md §5.1; Work Package `roles` | |
| "Never substitute a second self-review" | CONFLICTS | Authority matrix single-runtime policy | |
| 13 role codes, HUMAN approves privileged actions and releases | CONFLICTS | AGENTS.md §5 (19 roles), §6.4; authority matrix | Human approval only for R3/R4 here |
| Role-to-authority CSV | BUILT (different) | `docs/governance/authority-matrix.md` maps risk class to decider | |
| Handoff packet | BUILT | `handoff.schema.json`, `context-receipt.schema.json`, AGENTS.md §8.2, §8.4 | Package templates are free-form Markdown; the repository validates JSON Schema |
| Five task stages per module | CONFLICTS | AGENTS.md stages 0–14; Work Package `stage` | "Stage" would mean two things |
| Commit, commands, exit codes, environment recorded | BUILT | Invariant 5; AGENTS.md §8.3; CI run ids in Work Packages | |
| No open critical security finding | PARTLY | AGENTS.md §11.6, §13; `docs/security/threat-model.md` (WP-0079) | P0/P1 labels are not repository vocabulary |
| Modular monolith, PostgreSQL/PostGIS, typed contracts | BUILT | `docs/technology-freeze.md`; OpenAPI drift check in CI | |
| Idempotency and outbox | PARTLY | Migrations 0011, 0012 | Not a general rule |
| Forced RLS, tenant-qualified references | CONFLICTS | ADR-0002 | |
| Migration round-trip on a disposable database | BUILT | CI database job: upgrade, downgrade, upgrade | |
| Migration slots handed out by a DBA role | MISSING | — | Little value with one writer at a time |
| Lao text, small screens, keyboard | PARTLY | `docs/l10n/lao-review/`; Playwright mobile project | No 360 px or keyboard check |
| Formatter and linter gate | MISSING | No lint job in `ci.yml` | §5 |
| Pinned lockfiles; dependency licences recorded | PARTLY | `--frozen-lockfile`, `uv sync --frozen` | No licence record (also threat model FU) |
| Performance targets only after a baseline | BUILT | `perf/load_baseline.py` (WP-0045) | |
| Branch `feat/bpp-m04-02`, commit `feat(property): M04-02 …` | CONFLICTS | `check_wp_admission.py` requires `[WP-NNNN]`; branches `claude/…-wpNNNN-…` | The admission check would reject these commits |
| Worktree per task | PARTLY | Practised (one worktree per Work Package) | Not written down |
| PRs into an integration branch, never `main` | CONFLICTS | Authority matrix R1 row: merge to `main` | |
| No force-push; explicit `git add` | PARTLY | AGENTS.md §15 | Not mechanised |
| Gates G0–G7 with human approvers | CONFLICTS | AGENTS.md §10 stages, §6.3 ballots; `docs/governance/PTBST-T01-AE-AGENTS-001.md` gates G01–G09 | |
| Approval bound to an exact commit; stale on change | BUILT | AGENTS.md §6.3, §11.5, §11.9 | |
| An agent cannot waive evidence | BUILT | Invariant 15; `docs/governance/exceptions/EXC-0001.yaml` | |
| Unit, database, contract, browser tests | BUILT | pytest, vitest, jest; CI database job; OpenAPI drift, error catalog (WP-0081), permission matrix (WP-0080); Playwright, Android smoke | |
| Two synthetic tenants, cross-tenant probes | CONFLICTS | ADR-0002 | |
| Restore and outbox-replay tests | PARTLY | Migration downgrade only | No restore drill (threat model FU) |
| Coverage threshold only after G0 | MISSING | No `--cov` | Agrees with not inventing one |
| ENG-ADR-001 to 008 | CONFLICTS (numbering) | `docs/adr/ADR-0001`, `ADR-0002`; technology freeze | 001 and 002 overlap the freeze and ADR-0002 |
| Durable memory facts | CONFLICTS (stale) | Package `MEMORY.md` says no repository was inspected; L-001 says migrations are unexecuted, but CI runs them | |
| Lessons register, research registry | PARTLY | Learning sits in `docs/governance/rounds/`; research in `docs/research/` | No register or index |
| ADR, research and memory entry templates | MISSING | — | Could be adopted (§5) |
| G0 discovery template | CONFLICTS | Stage 0 passed (BALLOT-0002) | |

## 3. Task registry (85 tasks, 17 modules × 5 steps)

Each module has five steps: 01 architecture and failing tests, 02 domain and migrations, 03 API, 04 UX, 05 review and evidence. All 85 are `not_started`. Module names come from the `source` column of `assets/task-registry.csv`.

| Module | Built today | Status | Note |
|---|---|---|---|
| M01 Identity | `apps/api/src/proptech_api/identity/`; migration 0003; ADR-0001 | BUILT (MFA missing) | D-6 |
| M02 Workspace | — | CONFLICTS | ADR-0002 (D-1) |
| M03 Role / authority | `staff/router.py`, migration 0013; permission matrix (WP-0080) | PARTLY | No action catalogue or evaluator (D-2) |
| M04 Property registry | `asset/`; migrations 0007, 0008, 0016, 0019, 0022; property identity (WP-0083) | PARTLY | No BPID (D-7) |
| M05 Property 360 | `apps/web/app/assets/[id]`, `apps/mobile/app/assets/[id].tsx` | PARTLY | Panels, no tax, sharing or history (UX05) |
| M06 Land title | Migration 0007; `ocr/`; admin title verification | BUILT | No document versions |
| M07 Buildings | `asset/buildings.py`; migrations 0020, 0021 | BUILT (web) | Mobile parity in WP-0084 (open) |
| M08 GIS / POI | Point location; `reference/router.py`; web location picker | PARTLY | No polygon or private POIs (D-11) |
| M09 Administrative directory | Migrations 0002, 0014; `reference/admin.py` | PARTLY | No government offices |
| M10 Land tax | — | MISSING | |
| M11 Sharing | — | MISSING | Needs the threat model's U5 controls (WP-0079) |
| M12 PDF / QR | — | MISSING | PRD Release 2 |
| M13 Price observation | Migration 0009; `valuation/`; `apps/web/app/valuer/market` | CONFLICTS (shape) | Valuer market evidence, not owner estimates (UX17) |
| M14 Intelligence gateway | — | MISSING | |
| M15 Audit | Migration 0003 append-only audit; `/admin/decisions` | PARTLY | No audit read API or screen (UX12) |
| M16 Platform administration | `apps/web/app/admin`, `apps/web/app/valuer` | PARTLY | No break-glass, DB roles (D-3) or backups |
| M17 Subscriptions | — | CONFLICTS | ADR-0002; the technology freeze gives entitlements to bOPEN |

Totals: 3 BUILT, 7 PARTLY, 4 MISSING, 3 CONFLICTS.

**Dependency graph.** Recomputed from `assets/task-registry.csv`: 85 tasks, no cycles, no unknown ids, and the same edges as `assets/dependency-graph.json`.

- M03-01 and M17-01 depend on M02-05, and M04-01 depends on M02-05 and M03-05.
- So **74 of the 85 tasks wait, directly or through other tasks, on M02**, a module ADR-0002 defers. The registry cannot run past wave 2 without a decision (E-1).
- M05-04 (wave 4) depends on M10-03 and M11-03 (wave 5); the package accepts that waves are not strict barriers.

**Work already done.** No task can be marked done under the package's own rules without its evidence bundle and requirement ids, which live in the missing module documents. These steps are already shipped in substance:

| Task steps | Already delivered by |
|---|---|
| M01-02 to 04 | WP-0012, WP-0032 |
| M06-02 to 04 | WP-0017 to WP-0020, WP-0024 |
| M07-02 to 04 (web) | WP-0062 |
| M09-02 to 04 (admin units) | WP-0010, WP-0033, WP-0035, WP-0036, WP-0041 |
| M04-02 and 03 (partly) | WP-0017, WP-0062, WP-0073, WP-0074 |
| Every module's step 01 (discovery input) | WP-0077 to WP-0083 |

The M01 attribution was checked against the Work Package objectives (WP-0012: OIDC sign-in on web and mobile; WP-0032: the identity provider's sign-in pages). The others come from the Work Package titles cited in the earlier gap analyses.

## 4. Decisions for the operator

These add to D-1 to D-13 (SDD) and U-1 to U-11 (UX).

| ID | Decision | Options |
|---|---|---|
| E-1 | **Re-base the task graph without M02 and M17.** 74 tasks wait on M02 | Mark M02 and M17 deferred (the registry allows it with product approval) and cut their edges, or reopen ADR-0002 (D-1) |
| E-2 | **Precedence.** Does the package stay an overlay under the root AGENTS.md? | Overlay only (recommended; changing the mandate is R4) |
| E-3 | **Human approval versus autonomy.** A human at every gate versus human approval only at R3/R4 | Keep the mandate; take the package's gate content as checklists for the stages |
| E-4 | **Gate model.** G0–G7 versus stages 0–14 and gates G01–G09 | Map G0–G7 onto the stages, or drop them; and pick one meaning for "stage" |
| E-5 | **Git rules.** `feat/…` and conventional commits versus `[WP-NNNN]` commits and `claude/…-wpNNNN-…` branches; an integration branch versus R1 to `main` | Keep the admission-check rules and rewrite the package's examples |
| E-6 | **ADR numbering.** ENG-ADR-00x versus ADR-000x | One series; renumber the package's proposals if adopted |
| E-7 | **Roles.** 13 package roles versus 19 in AGENTS.md §5; the single-runtime policy | Map the roles; keep CI as the independent leg for R1 |
| E-8 | **Task model.** M01–M17 tasks versus Work Packages | Convert only the tasks the operator chooses into Work Packages; credit existing Work Packages for built steps |
| E-9 | **G0.** Run the package's G0 checklist as a Work Package citing existing evidence, or declare Stage 0 (BALLOT-0002) equivalent | |
| E-10 | **Stale governance state.** `stage-state.md` still shows Stage 4 and Stage 6 NOT_STARTED although the threat model now exists | A governance round to bring it up to date |

## 5. Candidate Work Packages (genuine gaps)

Each is a candidate until the operator opens it.

| # | Candidate | Note |
|---|---|---|
| 1 | Lint gate in CI (ruff for the API, eslint for web and mobile) | Fails on new warnings only at first |
| 2 | Failing-test-first evidence in the Work Package template | An `evidence_obligations` line, no new tooling |
| 3 | Lessons register and research registry index | Two short files; entries extracted from rounds and `docs/research/` |
| 4 | Dependency licence record | Generated from the lockfiles; also a threat-model follow-up |
| 5 | Restore drill | Also a threat-model follow-up; needs a backup first (D-3 area) |
| 6 | Governance round updating `stage-state.md` | E-10 |
| 7 | Import BPP-MOD-001 (v0.4.1 is in the operator's folder) with its gap analysis | Gives the task registry its requirement and test ids |

## 6. Not checked

- The package's template bodies in detail; the module documents (BPP-MOD-001, not imported).
- Mobile parity beyond file names.
- Whether any Work Package before WP-0077 already records a lesson or research entry in the package's shape.
