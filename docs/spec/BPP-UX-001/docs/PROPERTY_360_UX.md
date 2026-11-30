# 09 — Property 360 and registration

> BPP-UX-001 | v0.3.0-draft | Phase 1 Property Foundation | Baseline: BPP-SDD-001 v0.2.0-draft. Proposed, not approved. Synthetic data only until legal gates clear.

## UX03–UX05, UX06, UX08, UX17
List: scoped search, filters (status/type/admin unit), sort and cursor pagination; list/map toggle. Create wizard: 1 basics name/type/admin unit; 2 pin/polygon and source; 3 declared area and building details; 4 evidence upload (optional grant); 5 review and server draft. Unknown area is null not zero. Activation API pending; no invented active transition.

```text
Desktop: [workspace / breadcrumb] [status] [authorized actions]
[Overview | Location | Buildings | Evidence | Tax | Prices | Sharing | History]
[main property details + photos] [map / provenance / completeness]
Mobile: header → compact tabs → active section → sticky authorized save
```
| Tab | Contents | Write action / rule |
|---|---|---|
| Overview | name, kind, admin unit, declared area, provenance | property.edit; If-Match |
| Location | pin, boundary, computed area, source, accuracy | geometry.edit; no legal boundary claim |
| Buildings | type, year, floor area, dimensions, condition | property.edit; positive dimensions |
| Evidence | category, version, scan state, reviewed metadata | document.upload/review; original separate grant |
| Tax | annual obligation, receipt, pending/accepted entry, balance | record vs approve; currency match |
| Prices | owner estimate, date, currency, source | price.observe P1; no appraisal claim |
| Sharing | approved snapshot and disclosure controls | individual share permissions |
| History | safe activity metadata | audit.read or approved history projection |

Document center shows quarantine without thumbnail; clean status does not authorize original. Tax ledger displays assessed + accepted charges − accepted payments − accepted reverse charges + accepted reverse payments; negative balance means overpayment. No computed tax rules before legal approval. Missing read/list endpoints for buildings, document metadata, shares, price/history and review actions must be resolved in API addendum; use authorized Property 360 projection only when specified. Stale 409 offers reload and compare allowed fields, never force overwrite. Archive confirmation explains retained records. Acceptance T04–T07,T11,T12,S23,UX-Q05/Q08.
