# Reconciliation workstream

> BPP-G0-001 | v1.0.0-rc.2 | Proposed admission supplement; unsigned. No runtime evidence.


Compared SDD endpoint tables, MOD additions, SQL table inventory, UX registry, module rule/test identifiers, ENG task registry/dependency edges, OPS acceptance assets and previous archive copies. Reviewed security, approval, recovery, legal and localization clauses. This is a targeted static reconciliation, not exhaustive legal review, executable SQL validation or proof of semantic completeness.

| ID | Finding | Source evidence | Candidate resolution (not approved) | Owner / gate |
| --- | --- | --- | --- | --- |
| RC01 | RTO conflict | SDD SYSTEM_DESIGN 4h vs OPS BACKUP_DISASTER_RECOVERY 8h | Use stricter 4h planning target until owner approves; no SLA claim | OPS/PRODUCT G7 |
| RC02 | Self approval | SDD IDENTITY_ACCESS personal nonsensitive exception vs MOD-D07 and S19 independent approval | Deny sensitive self-approval; no exception until exact allowlist approved | SEC G1/G5 |
| RC03 | Permission seed gap | SDD matrix excludes membership.read, workspace.create, reference.read; MOD gap authorities sometimes list whole module | Default deny; define bootstrap broker and per-operation permission mapping; no OR/AND inference | SEC G1 |
| RC04 | Physical schema drift | MOD GAP approval section requires invitation binding, versioning, reviewer metadata, draft rules, archive/correction/import/support history | Keep original SQL unchanged; additive reviewed migrations before affected routes | DBA G0/G1 |
| RC05 | Tenant context trust | SDD current_tenant reads caller-settable GUC; runtime grants broad; OPS SEC-01/02 | No direct SQL from users; trusted middleware, restricted service roles, pool tests; assess compromised runtime | SEC G1 |
| RC06 | Publication broker | SDD SQL intentionally lacks global token lookup and broker grants; OPS requires hashed token and current audience | Disable public route until broker and revocation design tested | SEC G5 |
| RC07 | UX contract gaps | UX registry 17 screens, MOD M16 proposes UX18; M17 settings extension | Keep UX18 unregistered pending separate restricted UX approval; no tenant admin escalation | UX/SEC G0 |
| RC08 | Dependency ordering | ENG waves differ from conservative DAG; M14 policy needed G1 but module wave 3; M05/M16 checkpoints | Approve split interface checkpoints before task claim; do not reorder original IDs | ARCH G0 |
| RC09 | HTTP contract ambiguity | SDD 34 and MOD 44 paths have draft payloads, grouped permissions, success codes and version semantics | Inventory OpenAPI only; require exact schemas, response codes, per-route idempotency and scope tests | API G0 |
| RC10 | PDF revocation | OPS security notes signed URLs retain TTL and downloaded PDFs cannot be recalled | Broker streaming or approved residual TTL; distinguish online revoke from downloaded copy | SEC G5 |
| RC11 | Tax revision | SDD D11 and MOD-D03 unresolved carry-forward; physical ledger constraints insufficient for full semantics | Manual amounts only; block revision with ledger until approved; reversal tests | PRODUCT/DBA G4 |
| RC12 | Scope and localization | UX Lao/English P0 Thai follow-on; earlier design language ambitions not approved | Lao/English candidate, Thai deferred; native review | UX G7 |
| RC13 | SQL probe coverage | OPS smoke probe only checks limited property visibility and insert/FK; FORCE RLS owner setup may need privileged fixture role | Run disposable cluster with approved fixture role; add update, pool, jobs, scope, revoke and broker tests | DBA/QA G1 |
| RC14 | Availability and workload | SDD 99.5% candidate and OPS performance hypotheses not measured; no capacity sizing | Approve load profile and SLOs at G0/G7; no contractual promise | OPS G7 |
| RC15 | Global role grants | SDD SQL creates NOLOGIN roles, no identity bootstrap or publication grants; production provisioning unspecified | No production migration until approved least-privilege broker grants and migration rehearsal | DBA/SEC G0 |
| RC16 | Legal and data rights | OPS C01–C12 and MOD-D02–D06 unresolved | Synthetic only; no real data, official verification, collection or training until authorization | LEGAL G7 |
| RC17 | Archived property sharing | M04 archive triggers publication review; snapshot immutable and share revoke separate | Decide immediate suspend versus independent review; fail closed for archived source until approved | PRODUCT/SEC G5 |

## Findings disposition
All RC items open. RC03–06, RC08–09, RC13 and RC15 block affected implementation/admission pending technical review; RC16 blocks real-data pilot; other items block relevant gate. No conflict silently resolved by editing source. Candidate defaults are conservative proposals, not signed decisions. Further review must compare exact payload types, state enum coverage, per-action authorization and full ERD-to-DDL constraints. Track new findings in decision register.

For every RC row, use assets/reconciliation-register.csv to record owner, exact affected contracts, decision, evidence and independent reviewer. A proposed default is not approval. RC03–06, RC08–09, RC13 and RC15 block affected admission. RC16 blocks real-data use. Keep restricted functions disabled until their gate passes. Any change to source SQL or API contracts is a new reviewed revision, never a silent edit.
