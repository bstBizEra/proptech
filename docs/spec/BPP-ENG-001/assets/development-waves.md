# Development waves

# Agent implementation task breakdown

No assignments or schedules committed. G0 inspect repository and run baseline tests; approve ADRs before coding. Five tasks per module as specified.

| Wave | Modules | Parallelization / handoff |
|---|---|---|
| 0 | G0 | Architect inventories code, SQL runtime, rights and provider constraints |
| 1 | M01,M15 | Identity and audit foundation; agree trusted context and event envelope |
| 2 | M02,M03,M17 | Bootstrap contracts first; entitlement seed and evaluator jointly reviewed |
| 3 | M04,M09,M14 | Registry, reference import and policy foundation; M14 projection waits for registry |
| 4 | M05,M06,M07,M08,M13 | Independent child domains; M08 geometry before POI; P1 price optional |
| 5 | M10,M11 | Tax and sharing; sharing requires policy foundation and document/GIS review |
| 6 | M12,M16 | PDF after sharing; ops after authorization/audit; G6 contribution worker |
| 7 | QA/security/legal | Integration, negative tests, restore, UAT and independent approval |


Conservative task graph is authoritative only after approval. Early interface checkpoints are necessary for G1 governance, G2 360 and platform controls; see ENG-ADR-005. Sprint cohorts are indicative, not delivery commitments.
