# G0 repository discovery checklist

Status: pending. Record evidence and owner for every item; no code changes admitted until operator approval.

- [ ] Confirm repo URL/path, branch, commit, worktrees and dirty files; record existing AGENTS/README/CI.
- [ ] Inventory package manifests, lockfiles, language, runtime, test/lint/build commands and baseline results.
- [ ] Identify auth provider, OIDC issuer/audience/subject mapping and workspace integration; never copy secrets.
- [ ] Identify PostgreSQL/PostGIS versions, schema history, migration runner, runtime roles and RLS policies.
- [ ] Test proposed SQL on disposable DB, fresh install and upgrade; document failures and remediation ADR.
- [ ] Inventory API and frontend routes; diff against SDD, UX and 44 proposed API additions; approve contract changes.
- [ ] Identify private object store, quarantine/scanner, GIS provider licensing and environment dependencies.
- [ ] Verify actual agent identities, tool permissions, sandbox/OS enforcement, network access and worktree isolation.
- [ ] Establish synthetic tenant fixtures, baseline test evidence, local/test/staging boundaries and secrets management.
- [ ] Record unresolved legal, tax, data and licensing decisions; disable affected capabilities by default.
- [ ] Assign code owners, independent reviewer, migration coordinator, sprint capacity and authorized operator.
- [ ] Approve interface checkpoints for M14 policy, M05 base 360, M16 ops and M03/bootstrap.
- [ ] Record approved scope, baseline SHA, ADR IDs, evidence links, blockers, signatures and date.
