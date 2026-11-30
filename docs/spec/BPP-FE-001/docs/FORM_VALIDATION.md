# FE-11 — Form and validation contracts

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Validation layers
Reuse rc.3 JSON Schema (draft 2020-12) via approved validator; field errors map by safe schema path. Client checks are convenience only; API and DB enforce business invariants. Decimal strings remain strings (no floating-point money), dates distinguish date-only vs UTC timestamp, UUIDs and enums match schema. Unknown/absent differs from zero; no silent unit conversion or default owner claims. Trim only fields whose contracts permit it. Reject unexpected properties; submit allowlisted changed fields only. Preserve required data across wizard steps in memory; draft ID is server-returned and scoped.

## Field workflows
Property: name/kind/admin reference/area per schema, geometry optional until approved activation rules. Tax: explicit currency, assessed amount and evidence; no automatic official tax calculation. Document: file checksum and size/type limits subject to scanner policy; review extracted fields separately. Share: explicit disclosure selection, no raw originals. Governance: purpose-specific grants; analytics != AI training. Prices: source/date/unit, P1 only, no verified valuation label.

## Error handling
422 map allowed field codes and focus first error; unknown code safe general fallback. 409/428 reload with permission check; retain draft only within same context. 401 reauth; 403/404 generic unavailable; 429 retry guidance; 503 temporary unavailable. Avoid echoing raw server input or secret values.

## Acceptance FE-A11
Schema positive/negative fixtures, decimal roundtrip, unknown fields, invalid enums, required values, keyboard error announcement, concurrent save and no private local persistence.
