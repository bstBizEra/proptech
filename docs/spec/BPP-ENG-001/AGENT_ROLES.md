# Agent roles and authority

> BPP-ENG-001 | v0.5.0-draft | 2026-12-01 | Proposed operating baseline; no execution or approval implied.

| ID | Position | Authority | Restriction |
|---|---|---|---|
| PRODUCT | Product owner | Scope, priority, UAT | No code/security self-certification |
| ARCH | Architect | Contracts, ADR proposals, interface review | No unilateral breaking change |
| DOMAIN | Domain/DB engineer | Domain logic, migrations in disposable DB | No production DDL |
| API | Backend/security implementer | API, authorization, events | No self-approved security change |
| UX | Frontend/GIS/document specialist | UX, accessible integration, field flows | No bypass of server policy |
| QA | QA engineer | Independent tests and reproduction | No suppressing failures |
| SEC | Security owner | Security approval and threat review | No author-as-reviewer |
| DATA | Data steward | Contribution purpose and lineage approval | No raw cross-tenant access |
| OPS | DevOps engineer | CI, recovery, deployment proposals | No unsanctioned deploy |
| REVIEW | Independent reviewer | Review diff, rerun tests, reject | No review of own work |
| RELEASE | Release coordinator | Gate evidence and release proposal | No production authorization by default |
| LEGAL | Legal/compliance owner | Validate regulatory and licensing gates | No assumed approval |
| HUMAN | Authorized human operator | Approve privileged actions and release | Explicit approval required |

Role codes are engineering assignments, not BizProp+ runtime roles. One agent may hold multiple engineering capabilities but cannot act as both implementer and independent reviewer for the same change. Human owners approve scope, legal, security and privileged execution; agent output is recommendation only. Use minimum filesystem/network access, per-task credentials and short-lived tokens. If staffing is insufficient, mark review blocked, never substitute a second self-review. Coordinator assigns actual identities after G0; all assignments currently null. DOMAIN may be split into DBA and backend specialists; UX may delegate GIS and PDF work.
