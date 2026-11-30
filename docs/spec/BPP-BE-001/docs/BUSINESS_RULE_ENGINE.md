# BE-10 — Business rule implementation references

> BPP-BE-001 | v1.0.0-rc.5 | Candidate, not approved or runtime verified.

Use typed aggregate methods and policy guards rather than a general dynamic rules interpreter. Each candidate symbol in registry is a traceability anchor, not existing code. Enforce pure validation in domain, authorization and cross-aggregate constraints in application transaction, supported invariants in database. Guard order: scope -> version -> allowed transition -> field and cross-record invariants -> independent approval -> persistence. Preserve original state machine registry; no enum extension without migration. Each rule must have RED/GREEN evidence for named acceptance plus negative and race cases; rule-to-handler mapping is module-level candidate coverage, not proof of exact invocation.

| Rule | Enforce invariant | Acceptance | Domain task |
| --- | --- | --- | --- |
| M01-R01 | Validate issuer, audience, signature, expiry and subject; map issuer+subject atomically, never email alone. | M01-A01 | M01-02 |
| M01-R02 | Disabled identity denies all contexts; session refresh cannot restore disabled access. | M01-A02 | M01-02 |
| M01-R03 | Bootstrap broker returns only own active memberships. | M01-A03 | M01-02 |
| M02-R01 | Create workspace, owner membership, seed roles and entitlements in one transaction. | M02-A01 | M02-02 |
| M02-R02 | Invite random hashed single-use token, verify recipient and expiry, enforce role ceiling. | M02-A02 | M02-02 |
| M02-R03 | Recheck active membership on switch; clear client caches and cancel stale requests. | M02-A03 | M02-02 |
| M02-R04 | Last owner cannot be revoked without approved transfer. | M02-A04 | M02-02 |
| M03-R01 | Evaluate active identity/membership, entitlement, permission, matching scope, explicit deny, field and workflow policy; deny on missing context. | M03-A01 | M03-02 |
| M03-R02 | Position never confers permission. | M03-A02 | M03-02 |
| M03-R03 | Grant cannot exceed actor delegation ceiling; independent reviewer cannot approve own sensitive action. | M03-A03 | M03-02 |
| M03-R04 | Tenant RLS is only a fence, not full authorization. | M03-A04 | M03-02 |
| M04-R01 | Create tenant record with UUID; activate only with valid location and positive area or documented exception. | M04-A01 | M04-02 |
| M04-R02 | Canonical matching in restricted broker using evidence; never reveal other tenant existence. | M04-A02 | M04-02 |
| M04-R03 | Keep parties and ownership claims private, distinguish claims from official title. | M04-A03 | M04-02 |
| M04-R04 | Archive retains children and triggers publication review. | M04-A04 | M04-02 |
| M05-R01 | Compose authorized projections, not unrestricted joins; per-tab capabilities and field filtering. | M05-A01 | M05-02 |
| M05-R02 | Never reveal hidden child counts. | M05-A02 | M05-02 |
| M05-R03 | Dashboard aggregates only scoped rows; unknown vs zero distinct. | M05-A03 | M05-02 |
| M05-R04 | Tab edits use child module contracts, not bulk overwrite. | M05-A04 | M05-02 |
| M05-R05 | Workspace switch discards stale responses. | M05-A05 | M05-02 |
| M06-R01 | Issue short-lived upload slot, verify length MIME checksum and object ownership before scan. | M06-A01 | M06-02 |
| M06-R02 | Fail closed until clean; no direct public object URL. | M06-A02 | M06-02 |
| M06-R03 | New immutable versions, encrypted extracted values; OCR optional, human review required. | M06-A03 | M06-02 |
| M06-R04 | Do not imply official verification. | M06-A04 | M06-02 |
| M06-R05 | Record original access and keep raw deeds out of snapshots. | M06-A05 | M06-02 |
| M07-R01 | Multiple buildings per parcel; store positive dimensions, floor area and floor count independently. | M07-A01 | M07-02 |
| M07-R02 | Unknown null, not zero. | M07-A02 | M07-02 |
| M07-R03 | Construction year cannot exceed current year unless planned status separately approved. | M07-A03 | M07-02 |
| M07-R04 | No valuation or depreciation computation in Phase 1. | M07-A04 | M07-02 |
| M07-R05 | Preserve history of corrections. | M07-A05 | M07-02 |
| M08-R01 | Accept WGS84 longitude then latitude, finite values and valid nonempty multipolygon. | M08-A01 | M08-02 |
| M08-R02 | Lock parent, create version, supersede old current atomically. | M08-A02 | M08-02 |
| M08-R03 | Compute area geodesically; preserve declared area. | M08-A03 | M08-02 |
| M08-R04 | POI defaults private, filter scope before radius and count; public candidate not public until disclosure review. | M08-A04 | M08-02 |
| M08-R05 | Cap radius and vertices. | M08-A05 | M08-02 |
| M09-R01 | Validate province/district/village hierarchy, no cycles, non-overlapping effective ranges, source and localized names. | M09-A01 | M09-02 |
| M09-R02 | Historical property references remain valid. | M09-A02 | M09-02 |
| M09-R03 | Office coordinates optional and verified date distinct from source. | M09-A03 | M09-02 |
| M09-R04 | No official status implied. | M09-A04 | M09-02 |
| M09-R05 | Imports staged and reviewed by restricted service. | M09-A05 | M09-02 |
| M10-R01 | Manual assessment only. | M10-A01 | M10-02 |
| M10-R02 | Balance assessed + accepted charge - accepted payment - accepted reverse_charge + accepted reverse_payment. | M10-A02 | M10-02 |
| M10-R03 | Pending excluded; overpayment negative. | M10-A03 | M10-02 |
| M10-R04 | Lock obligation and original entry, prevent cumulative over-reversal; currency match and same-property clean receipt. | M10-A04 | M10-02 |
| M10-R05 | No self approval; revisions with existing ledger blocked until carry-forward decision. | M10-A05 | M10-02 |
| M10-R06 | Reminders recheck outstanding balance. | M10-A06 | M10-02 |
| M11-R01 | Default private; build allowlisted server projection with current approved publication policy. | M11-A01 | M11-02 |
| M11-R02 | Sensitive originals, owner PII and precise private GPS denied by default. | M11-A02 | M11-02 |
| M11-R03 | Recipient auth for private, membership for internal. | M11-A03 | M11-02 |
| M11-R04 | Freeze snapshot; no live expansion on source edit. | M11-A04 | M11-02 |
| M11-R05 | Hash token, disclose once, revoke online, no token logs/referrer. | M11-A05 | M11-02 |
| M11-R06 | Independent approval before sensitive release. | M11-A06 | M11-02 |
| M12-R01 | Render only approved snapshot, never overlay masking over original deed. | M12-A01 | M12-02 |
| M12-R02 | Embed Lao fonts and selectable text, sanitize metadata and images. | M12-A02 | M12-02 |
| M12-R03 | QR resolves authorized share not raw storage. | M12-A03 | M12-02 |
| M12-R04 | Recheck policy at queue, render and download. | M12-A04 | M12-02 |
| M12-R05 | Revocation prevents online access but not previously downloaded copies. | M12-A05 | M12-02 |
| M12-R06 | Inspect text, pixels, metadata, attachments. | M12-A06 | M12-02 |
| M13-R01 | Record owner estimate, acquisition or asking price with decimal amount, currency, observed date, source. | M13-A01 | M13-02 |
| M13-R02 | Nonnegative amount; no implicit FX; zero distinct from missing. | M13-A02 | M13-02 |
| M13-R03 | Do not present as market appraisal. | M13-A03 | M13-02 |
| M13-R04 | Unit price only if area positive and show source area/version. | M13-A04 | M13-02 |
| M13-R05 | No social scraping or formal valuation. | M13-A05 | M13-02 |
| M14-R01 | Default deny by purpose; verify rights, legal basis, effective dates, field allowlist and retention; independent reviewer. | M14-A01 | M14-02 |
| M14-R02 | Analytics not training. | M14-A02 | M14-02 |
| M14-R03 | Minimize and generalize, suppress sparse cohorts (proposed >=10 independent observations); assess reidentification. | M14-A03 | M14-02 |
| M14-R04 | Versioned lineage and idempotent projection; recheck policy at consumption. | M14-A04 | M14-02 |
| M14-R05 | Withdrawal blocks future use and queues downstream impact review. | M14-A05 | M14-02 |
| M15-R01 | Write safe audit record and outbox atomically with mutations; append-only runtime access. | M15-A01 | M15-02 |
| M15-R02 | Include actor, tenant, action, resource, correlation and outcome, never raw secrets or deed content. | M15-A02 | M15-02 |
| M15-R03 | Worker at-least-once with unique consumer receipt and retry/backoff; deny stale events. | M15-A03 | M15-02 |
| M15-R04 | Denied attempts logged separately without sensitive payload. | M15-A04 | M15-02 |
| M15-R05 | Audit access itself audited. | M15-A05 | M15-02 |
| M16-R01 | Separate privileged identity and broker, no generic tenant admin escalation. | M16-A01 | M16-02 |
| M16-R02 | Break-glass time-bound, approved, read-only default, reason and audit. | M16-A02 | M16-02 |
| M16-R03 | Suspend tenant with policy recheck; prevent access by stale jobs. | M16-A03 | M16-02 |
| M16-R04 | Restore drill and credential rotation; synthetic fixtures only until legal gates. | M16-A04 | M16-02 |
| M16-R05 | No cross-tenant search in normal UI. | M16-A05 | M16-02 |
| M17-R01 | Entitlements are capability ceilings, never grants. | M17-A01 | M17-02 |
| M17-R02 | Seed approved plan atomically at workspace creation; enforce quota with lock and idempotency. | M17-A02 | M17-02 |
| M17-R03 | Downgrade blocks new writes under affected module, preserve authorized read/export subject to policy. | M17-A03 | M17-02 |
| M17-R04 | No billing/payment integration in Phase 1; plan changes require approved administrative command. | M17-A04 | M17-02 |
