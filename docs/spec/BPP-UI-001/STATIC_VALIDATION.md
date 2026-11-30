# Static validation

Passed: 20 documents; 17 distinct original screen IDs; 26 component references registry; 78 FE/BE operation IDs, method/path/authority equality; 85 unique task IDs and byte equality; 12 previous release byte hashes; all FE runtime flags false.

Screen-view contracts explicitly map 71 distinct operations. Remaining 7 operations are retained in full API mapping and unmapped-ui-operations.json; no new UI is implied. Shared shell actions and restricted operations need approval.

Not executed: application build, browser rendering, accessibility audit, OIDC, SQL, integration tests, localization review. Layouts are schematic. Static mapping does not prove semantic coverage or business correctness.

## v1.0.0-rc.7 checks (tools/build_from_rc6.py)
Passed: all 78 operations carry a `main` block; every cited repository operation exists in `contracts/openapi/openapi.json` v0.11.0 on `5199fb4`; EXACT holds for exactly 1 operation and for no other; MISSING has no repository operation and every other relation has at least one; all 17 screens and 5 auxiliary routes carry a `main` block whose files exist on `5199fb4`; all 12 cited decisions were found where `REPOSITORY_RECONCILIATION.md` says; every file not listed in CHANGELOG.md is byte-identical to rc.6.

Not executed: field-level contract comparison, application build, browser rendering, accessibility audit, API calls.

## v1.0.0-rc.8 checks (tools/build_rc8_from_rc7.py)
Passed on bprop `58a0e3d`: each of the 8 new documents names an existing page file; every repository path it cites exists; every `METHOD /api/v1/...` it cites is an operation in `contracts/openapi/openapi.json`; every Lao label matches its key in `packages/i18n/src/index.ts`; every file not listed in CHANGELOG.md is byte-identical to rc.7.

Not executed: browser rendering, screenshots, accessibility audit. Layout widths beyond what the code states were not measured.
