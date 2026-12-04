# BPP-INIT-001 | v1.0.0-rc.10

Repository bootstrap proposal, not an initialized repository. Start with docs/REPOSITORY_BOOTSTRAP.md and OPEN_DECISIONS.md. `scaffold/` contains inert templates; `scripts/initialize.py` previews a copy into a new directory only. No dependencies selected or installed. Baseline holds all 14 previous binary releases unmodified. No runtime or stakeholder approval.

## Documents
- [INIT-01 REPOSITORY_BOOTSTRAP](docs/REPOSITORY_BOOTSTRAP.md)
- [INIT-02 MONOREPO_STRUCTURE](docs/MONOREPO_STRUCTURE.md)
- [INIT-03 DEVELOPER_ENVIRONMENT](docs/DEVELOPER_ENVIRONMENT.md)
- [INIT-04 WINDOWS_WSL2_SETUP](docs/WINDOWS_WSL2_SETUP.md)
- [INIT-05 DEPENDENCY_REGISTRY](docs/DEPENDENCY_REGISTRY.md)
- [INIT-06 LOCAL_INFRASTRUCTURE](docs/LOCAL_INFRASTRUCTURE.md)
- [INIT-07 DATABASE_BOOTSTRAP](docs/DATABASE_BOOTSTRAP.md)
- [INIT-08 FRONTEND_BOOTSTRAP](docs/FRONTEND_BOOTSTRAP.md)
- [INIT-09 BACKEND_BOOTSTRAP](docs/BACKEND_BOOTSTRAP.md)
- [INIT-10 WORKER_BOOTSTRAP](docs/WORKER_BOOTSTRAP.md)
- [INIT-11 CONTRACT_GENERATION](docs/CONTRACT_GENERATION.md)
- [INIT-12 AGENT_WORKSPACE_SETUP](docs/AGENT_WORKSPACE_SETUP.md)
- [INIT-13 TEST_INFRASTRUCTURE](docs/TEST_INFRASTRUCTURE.md)
- [INIT-14 CI_CD_BOOTSTRAP](docs/CI_CD_BOOTSTRAP.md)
- [INIT-15 FIRST_SPRINT_PLAN](docs/FIRST_SPRINT_PLAN.md)
- [INIT-16 BOOTSTRAP_ACCEPTANCE](docs/BOOTSTRAP_ACCEPTANCE.md)

## rc.9 — as-built alignment (2026-12-01)

rc.9 keeps every rc.8 file. It adds two files and appends sections to three:

- [AS_BUILT_DECISIONS.md](AS_BUILT_DECISIONS.md): the 12 rc.8 open decisions, each matched to what `bstBizEra/proptech` holds at commit `58a0e3d`, with the source file. 4 decided in code, 6 partial, 2 open.
- [GAP_ANALYSIS.md](GAP_ANALYSIS.md): the rc.8 proposal compared with the repository, part by part.

The repository is not greenfield. Do not run the rc.8 procedure (`scaffold/`, `scripts/initialize.py`) against it; the INIT-01 to INIT-16 documents stay as the historical proposal. "Decided in code" is not a G0 sign-off, and this release grants no runtime or stakeholder approval.

v1.0.0-rc.10: re-checked against bprop main (8e07bbe); scaffold, env and compose examples aligned. See CHANGELOG.md and GAP_DISPOSITION.md.
