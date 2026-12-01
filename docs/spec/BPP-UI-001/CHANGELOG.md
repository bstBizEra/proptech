# Changelog

## v1.0.0-rc.7 — 2026-12-01
Repository reconciliation of rc.6 against bprop `5199fb448c2f6ae4d1a25217cd03853828445d19` (`origin/main`). Built by `tools/build_from_rc6.py` from rc.6; rc.6 is unchanged.

| File | Change |
| --- | --- |
| assets/api-mapping.json, assets/unmapped-ui-operations.json | Added a `main` block to all 78 operations: relation, repository operations on 5199fb4 (contract v0.11.0), decisions, note. EXACT 1, RENAMED 14, PARTIAL 9, CONFLICTS 7, MISSING 47. |
| assets/route-registry.json, assets/screen-mapping.json | Added a `main` block to all 17 screens and 5 auxiliary routes (status, routes, files on 5199fb4, decisions); added main_unregistered (8 built pages no screen names: /account, /assets/requests, /invitations/accept, /notifications, /organizations, /valuations/{id}, /valuer, /valuer/cases/{id}) and main_alignment. Routes unchanged. |
| assets/ui-screen-contracts.json | Added a `main` block to all 19 screen-view contracts: screen status, routes on main, relation of each operation, count of operations with any repository backing. runtime_enabled unchanged. |
| assets/repo-reconciliation.json, assets/operation-reconciliation.csv (new) | Screen and operation pairing with bprop 5199fb4, the 58 repository operations no UI operation pairs with, and where each cited decision lives. |
| README.md, docs/*.md (21) | Version banner v1.0.0-rc.6 -> v1.0.0-rc.7. |
| docs/*.md (19 screen documents) | Appended an `On main` section: screen status, routes and files on main, and the relation of each operation the view calls. rc.6 text kept. VISUAL_DESIGN_SYSTEM.md has no screen and gets none. |
| REPOSITORY_RECONCILIATION.md (new) | Human summary of the screen and operation reconciliation. |
| OPEN_DECISIONS.md | Appended UI-D16 (re-key), UI-D17 (workspace routes), UI-D18 (screens with no backing). Original table kept. |
| STATIC_VALIDATION.md | Appended the v1.0.0-rc.7 checks. |
| tools/build_from_rc6.py (new) | This build script. |

Not changed: layouts, controls, states, wireframes, tokens, task registry, permissions, `assets/openapi.json`, baselines. Baselines still bundle FE-001 rc.4, BE-001 rc.5 and CONTRACT-001 rc.3; their newer siblings (FE-001 rc.5, BE-001 rc.5.1, CONTRACT-001 rc.3.1) sit beside this package and are cited, not bundled.

## v1.0.0-rc.8 — 2026-12-01
As-built specifications for the 8 built pages rc.7 left unspecified, checked against bprop `58a0e3d27bdcf34a62397171f21be38ca2c41008`. Built by `tools/build_rc8_from_rc7.py` from rc.7; rc.7 is unchanged.

| File | Change |
| --- | --- |
| README.md, docs/*.md (20) | Version banner v1.0.0-rc.7 -> v1.0.0-rc.8 (banner line only; rc.7 sections keep their heading); README gains an v1.0.0-rc.8 section. |
| docs/ (8 new: ACCOUNT.md, NOTIFICATIONS.md, LINK_REQUESTS.md, INVITATION_ACCEPT.md, ORGANIZATIONS.md, VALUATION_RESULT.md, VALUER_DESK.md, VALUER_CASE.md) | As-built specifications UI-21 to UI-28: identity, workflow, layout, controls, API and authority, states, gaps against the shared contract, evidence, acceptance criteria. |
| wireframes/ (8 new), assets/built-screen-contracts.json (new) | Schematic as-built wireframes and a contract record per page. |
| assets/route-registry.json, assets/repo-reconciliation.json | Each of the 8 main_unregistered pages now names its document; 15 of the 58 unpaired repository operations carry `specified_in`. |
| REPOSITORY_RECONCILIATION.md, OPEN_DECISIONS.md, STATIC_VALIDATION.md | Appended v1.0.0-rc.8 sections (UI-D19, UI-D20). |
| tools/build_rc8_from_rc7.py (new) | This build script. |
