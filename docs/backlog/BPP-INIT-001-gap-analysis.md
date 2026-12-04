# Gap analysis: BPP-INIT-001 v1.0.0-rc.9 against the current repository

**Compared:** [BPP-INIT-001 v1.0.0-rc.9](../spec/BPP-INIT-001/README.md) (BizProp+ repository bootstrap package, 1 December 2026) against the repository at `main` `58a0e3d`. `main` has since moved to `8559478`; the only change between them is `docs/governance/work-packages/WP-0063.yaml`, so every row below still holds.

**rc.10 (WP-0107):** the spec copy is now [v1.0.0-rc.10](../spec/BPP-INIT-001/README.md), re-checked against `main` `8e07bbe`. Its [`GAP_DISPOSITION.md`](../spec/BPP-INIT-001/GAP_DISPOSITION.md) is the package's own per-gap view; the I-rows below stay this repository's view. The operator issuing rc.10 means the recommendation for N-1 below ("no further INIT release") did not stand.

**Purpose:** say what the bootstrap proposal still means for a repository that already exists, and list the gaps worth a Work Package.

**Status of this document:** advisory. It proposes; it authorizes nothing. The package is a proposal (AGENTS.md §3, level 11).

**How it was made:** the package's own [`AS_BUILT_DECISIONS.md`](../spec/BPP-INIT-001/AS_BUILT_DECISIONS.md) and [`GAP_ANALYSIS.md`](../spec/BPP-INIT-001/GAP_ANALYSIS.md) were written from `git show` / `git ls-tree` at `58a0e3d`. This file summarizes them instead of copying them. Nothing was run.

Provenance: source — the INIT package (hash-checked, see its README) and the repository above. Timestamp — 2026-12-01. Agent — Claude (Motor Agent), WP-0095.

---

## 1. Summary

rc.8 assumed no repository existed. The repository was built since, so its procedure (`scaffold/`, `scripts/initialize.py`, INIT-01 to INIT-16) is history, not instructions.

Of rc.8's 12 open decisions, the code settles 4 (repository, Node/pnpm/Next.js/Expo, FastAPI/SQLAlchemy/Alembic, test runners and generator), settles 6 in part (image digests, permission seeds, OIDC, provider licensing, agent permissions, CD), and leaves 2 open (sprint staffing, data-sharing rights).

Of the package's 32 comparison rows, 3 match the repository, 20 are superseded by a different shape, and 9 are gaps.

## 2. Gaps (candidate Work Packages, none opened here)

| # | Gap | Repository evidence | Suggested next step |
|---|---|---|---|
| I-1 | The OCR image's apt packages are not pinned, so two builds of one commit can differ. (First written as "has no image digest": the image is built locally and its Debian base is already pinned by digest, WP-0051.) | `infrastructure/compose/docker-compose.yml` (`build: ../ocr`); `infrastructure/ocr/Dockerfile` | WP-0097: install from a fixed Debian snapshot with pinned versions |
| I-2 | No SBOM or dependency scan in CI | `.github/workflows/ci.yml` (5 jobs, none scans) | WP-0099: `.github/workflows/sbom.yml` makes Trivy SBOMs for the lockfiles and images, gates the lockfiles on CRITICAL and HIGH with a fix, and runs weekly |
| I-3 | No import-boundary check | No such step in `ci.yml` | WP-0101: `apps/api/tests/test_module_boundaries.py` fails on any new API module import, private import or table write beyond the baseline in `docs/architecture/module-boundaries.md`. UI code reaches the API only over HTTP through `packages/api-client` (not checked here) |
| I-4 | `apps/worker` not built | `apps/worker/README.md` only | Already chosen as a Work Package by operator decision B-2 ([BE gap analysis](BPP-BE-001-gap-analysis.md)) |
| I-5 | No ADR for the backend framework | TF-001 covers it; no ADR file | WP-0105: `docs/adr/ADR-0003-backend-stack.md` records the stack from TF-001 §2 and decision B-1 |
| I-6 | 52 scaffold validation schemas not compared with `contracts/` | `docs/spec/BPP-INIT-001/scaffold/packages/contracts/validation/` | Compare field by field only if a feature needs them |
| I-7 | No agent sandbox tests | `AGENTS.md`, `docs/governance/authority-matrix.md` | Decide whether agent permissions need executable tests |
| I-8 | No CD pipeline | No deploy workflow | Belongs to Stage 11–12 readiness, not now |
| I-9 | Items not checked: port bindings, permission seeds, licences other than OSM | — | Check when the related Work Package opens |

## 3. Operator decisions

| # | Decision | Recommendation |
|---|---|---|
| N-1 | Is BPP-INIT-001 closed as history once imported? | Yes: no further INIT release; new gaps go to Work Packages |
| N-2 | Which of I-1 to I-3 opens first? | I-1 (one image, small and reversible), then I-2 |

The production IdP (ADR-0001) and real-data rights (D12) stay reserved to the operator and are not reopened here.
