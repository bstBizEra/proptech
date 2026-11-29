# ADR-0002 — Tenancy: the pilot is single-tenant; `tenant_id` is deferred

**Status:** ACCEPTED by the operator (decision in session, 2026-11-29).
**Date:** 2026-11-29 · **WP:** WP-0061 · **Deviates from:** TF-001 §6.2 ("Every
tenant-scoped operational table must contain … `tenant_id`") and TF-001 §1 ("bOPEN owns:
tenant, identity federation, membership, roles, entitlements") for the duration of the
pilot · **Answers:** conflict C1 of `docs/backlog/BPP-DEV-001-gap-analysis.md`.

## Context

Three sources disagree about tenancy:

- **TF-001** freezes PropTech as a downstream module of a multi-tenant bOPEN core and
  requires `tenant_id` on every tenant-scoped table.
- **BPP-DEV-001 v0.1.0-draft** (a proposal, not an approved contract) wants BizProp+ to own
  workspaces, memberships, positions, roles, scope grants and entitlements itself.
- **The build** (migrations `0001`–`0018`) has neither: no table carries `tenant_id`, and one
  tenant is assumed (evidence object keys start `t01/`).

The gap analysis found tenancy to be the largest change in the spec: it touches every table
and every permission check. No second organisation is waiting to share the platform, and
the pilot's users are owners, companies, valuers and platform staff of one operator.

## Decision

1. **The pilot runs as a single tenant.** No workspaces, workspace switching, memberships,
   entitlements or `tenant_id` columns are built now.
2. **TF-001 §6.2 is not met during the pilot, knowingly.** This ADR is the record of that
   deviation; it is not a silent exception.
3. **Tenancy is revisited before a second organisation shares the platform.** Who owns it
   then (BizProp+ workspaces as in BPP-DEV-001, or bOPEN as in TF-001) is decided at that
   point, with a new ADR.
4. **Guard rails that keep the later move cheap** apply to all new work:
   - UUID primary keys; no public sequential identifiers.
   - Evidence object keys keep the `t01/` prefix.
   - No query or shortcut may rely on "there is only one owner" where a tenant filter would
     later be needed: access stays decided per record (party, asset, case), as it is today.
   - New tables are designed so a `tenant_id` column and tenant-qualified keys can be added
     by migration without reshaping them.

## Also confirmed in the same session (no change to earlier decisions)

- **Identity provider (C2):** Keycloak stays. ADR-0001 left the production IdP choice to
  the operator; the operator keeps Keycloak. BPP-DEV-001's Logto proposal is not adopted.
- **API language (C3):** Python + FastAPI stays (TF-001 §3). BPP-DEV-001's TypeScript
  domain API is not adopted.

## Alternatives

- **BizProp+ workspaces now (BPP-DEV-001 §03, §13):** rejected for the pilot. It adds a
  tenant column, tenant-qualified keys and isolation tests to every table and endpoint
  before any second tenant exists, and delays the spec's missing Phase 1 outcomes
  (buildings, sharing, tax).
- **Tenancy from bOPEN now (TF-001 §1):** rejected for the pilot. There is no bOPEN
  integration in the build, and Mandate §16 forbids importing bOPEN product semantics.

## Consequences / open items

- Deferred, not dropped, from BPP-DEV-001: workspaces and workspace switch (part of
  AUTH-01–05), entitlements, cross-tenant matching rules (part of PROP-04), cross-tenant
  isolation tests (part of gate G1), the tenant boundary of the contribution gateway (part
  of INT-01).
- The move gets more expensive with every table added. The trigger to revisit is a
  concrete second organisation, not a date.
- Commercial tiers and workspace limits (BPP-DEV-001 D02) stay open; they depend on the
  tenancy decision.
- TF-001 itself is not edited by this ADR. A freeze amendment that cites this ADR can
  follow if the operator wants the freeze text to match.
