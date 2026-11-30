# Implementation task registry

> BPP-ENG-001 | v0.5.0-draft | 2026-12-01 | Proposed operating baseline; no execution or approval implied.

## Registry rules

Canonical machine-readable plan: `assets/task-registry.json`; CSV is a derived view. All 85 original IDs retained. Status transitions: not_started → ready → claimed → in_progress → review → done; blocked can be entered from any nonterminal state; deferred requires product approval. Only coordinator writes state after evidence. G0 is an external prerequisite, not an 86th module task. No estimates assigned.

## Task index
| ID | Role | Dependencies | Priority |
|---|---|---|---|
| M01-01 | ARCH | G0 | P0 |
| M01-02 | DOMAIN | M01-01 | P0 |
| M01-03 | API | M01-02 | P0 |
| M01-04 | UX | M01-03 | P0 |
| M01-05 | REVIEW | M01-04 | P0 |
| M02-01 | ARCH | G0, M01-05 | P0 |
| M02-02 | DOMAIN | M02-01 | P0 |
| M02-03 | API | M02-02 | P0 |
| M02-04 | UX | M02-03 | P0 |
| M02-05 | REVIEW | M02-04 | P0 |
| M03-01 | ARCH | G0, M01-05, M02-05 | P0 |
| M03-02 | DOMAIN | M03-01 | P0 |
| M03-03 | API | M03-02 | P0 |
| M03-04 | UX | M03-03 | P0 |
| M03-05 | REVIEW | M03-04 | P0 |
| M04-01 | ARCH | G0, M02-05, M03-05 | P0 |
| M04-02 | DOMAIN | M04-01 | P0 |
| M04-03 | API | M04-02 | P0 |
| M04-04 | UX | M04-03 | P0 |
| M04-05 | REVIEW | M04-04 | P0 |
| M05-01 | ARCH | G0, M04-05 | P0 |
| M05-02 | DOMAIN | M05-01 | P0 |
| M05-03 | API | M05-02 | P0 |
| M05-04 | UX | M05-03, M06-03, M07-03, M08-03, M10-03, M11-03 | P0 |
| M05-05 | REVIEW | M05-04 | P0 |
| M06-01 | ARCH | G0, M04-05 | P0 |
| M06-02 | DOMAIN | M06-01 | P0 |
| M06-03 | API | M06-02 | P0 |
| M06-04 | UX | M06-03 | P0 |
| M06-05 | REVIEW | M06-04 | P0 |
| M07-01 | ARCH | G0, M04-05 | P0 |
| M07-02 | DOMAIN | M07-01 | P0 |
| M07-03 | API | M07-02 | P0 |
| M07-04 | UX | M07-03 | P0 |
| M07-05 | REVIEW | M07-04 | P0 |
| M08-01 | ARCH | G0, M04-05, M09-05 | P0 |
| M08-02 | DOMAIN | M08-01 | P0 |
| M08-03 | API | M08-02 | P0 |
| M08-04 | UX | M08-03 | P0 |
| M08-05 | REVIEW | M08-04 | P0 |
| M09-01 | ARCH | G0, M03-05 | P0 |
| M09-02 | DOMAIN | M09-01 | P0 |
| M09-03 | API | M09-02 | P0 |
| M09-04 | UX | M09-03 | P0 |
| M09-05 | REVIEW | M09-04 | P0 |
| M10-01 | ARCH | G0, M04-05, M06-05, M09-05 | P0 |
| M10-02 | DOMAIN | M10-01 | P0 |
| M10-03 | API | M10-02 | P0 |
| M10-04 | UX | M10-03 | P0 |
| M10-05 | REVIEW | M10-04 | P0 |
| M11-01 | ARCH | G0, M04-05, M06-05, M08-05, M14-05 | P0 |
| M11-02 | DOMAIN | M11-01 | P0 |
| M11-03 | API | M11-02 | P0 |
| M11-04 | UX | M11-03 | P0 |
| M11-05 | REVIEW | M11-04 | P0 |
| M12-01 | ARCH | G0, M06-05, M11-05 | P0 |
| M12-02 | DOMAIN | M12-01 | P0 |
| M12-03 | API | M12-02 | P0 |
| M12-04 | UX | M12-03 | P0 |
| M12-05 | REVIEW | M12-04 | P0 |
| M13-01 | ARCH | G0, M04-05 | P1 |
| M13-02 | DOMAIN | M13-01 | P1 |
| M13-03 | API | M13-02 | P1 |
| M13-04 | UX | M13-03 | P1 |
| M13-05 | REVIEW | M13-04 | P1 |
| M14-01 | ARCH | G0, M03-05, M04-05, M15-05 | P0 |
| M14-02 | DOMAIN | M14-01 | P0 |
| M14-03 | API | M04-03, M14-02 | P0 |
| M14-04 | UX | M14-03 | P0 |
| M14-05 | REVIEW | M14-04 | P0 |
| M15-01 | ARCH | G0, M01-05 | P0 |
| M15-02 | DOMAIN | M15-01 | P0 |
| M15-03 | API | M15-02 | P0 |
| M15-04 | UX | M15-03 | P0 |
| M15-05 | REVIEW | M15-04 | P0 |
| M16-01 | ARCH | G0, M03-05, M15-05 | P0 |
| M16-02 | DOMAIN | M16-01 | P0 |
| M16-03 | API | M16-02 | P0 |
| M16-04 | UX | M16-03, M17-05 | P0 |
| M16-05 | REVIEW | M16-04 | P0 |
| M17-01 | ARCH | G0, M02-05, M03-05, M15-05 | P0 |
| M17-02 | DOMAIN | M17-01 | P0 |
| M17-03 | API | M17-02 | P0 |
| M17-04 | UX | M17-03 | P0 |
| M17-05 | REVIEW | M17-04 | P0 |
## Scheduling caveats
Wave cohorts are not strict barriers. The conservative graph waits for full upstream module review unless an approved interface checkpoint splits work. M14 policy foundation must be separately admitted at G1 before projection (G6); M05 base screen is G2, later tabs depend on downstream contracts and may be integrated after G5. Do not treat completion of the conservative aggregate task as the G2/G1 foundation checkpoint. Record split deliverables in evidence without changing original IDs. M16 early platform controls must precede privileged operations.
