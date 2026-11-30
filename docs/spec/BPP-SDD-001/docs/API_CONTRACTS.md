# 11 — API contracts and acceptance

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Protocol
Prefix `/v1`. JSON UTF-8; bearer OIDC access token; `X-Workspace-ID` selector validated by membership (except bootstrap/public). UUID strings, decimal money serialized as strings, dates ISO 8601, GeoJSON longitude then latitude. POST retriable commands require `Idempotency-Key` scoped to tenant+actor+route, same payload returns original resource/result, different hash 409. PATCH and replace commands require `If-Match` version; missing 428; conflict 409. Responses 200 read/update, 201 create, 202 async; cursor page `{items, next_cursor}` with scope-filter before pagination; proposed max 100. Errors `{error:{code,message,request_id,fields}}`, no secrets. 401 invalid auth, 403 denied where safe, 404 hidden/inaccessible, 409 conflict, 422 validation, 429 throttled, 503 transient unavailable. Public tokens excluded from logs/referrers; cache-control no-store for restricted responses.

| Method | Path | Permission | Contract |
|---|---|---|---|
| GET | `/me/workspaces` | `membership.read` | active memberships only |
| POST | `/workspaces` | `workspace.create` | bootstrap owner and roles atomically |
| POST | `/workspaces/{id}/invitations` | `membership.manage` | expiry and role ceiling |
| GET | `/properties` | `property.read` | scoped filters and cursor |
| POST | `/properties` | `property.create` | draft record |
| GET | `/properties/{id}` | `property.read` | field-filtered Property 360 |
| PATCH | `/properties/{id}` | `property.edit` | If-Match required |
| POST | `/properties/{id}/archive` | `property.archive` | state transition |
| POST | `/properties/{id}/buildings` | `property.edit` | positive dimensions |
| PUT | `/properties/{id}/geometry` | `geometry.edit` | versioned WGS84 |
| GET | `/admin-units` | `reference.read` | versioned administrative data |
| GET | `/offices` | `reference.read` | source and verification |
| GET | `/pois` | `property.read` | scoped radius search |
| POST | `/pois` | `poi.edit` | private default |
| POST | `/properties/{id}/documents` | `document.upload` | quarantine upload slot |
| POST | `/documents/{id}/versions` | `document.upload` | new immutable content |
| GET | `/documents/{id}/versions/{version}/download` | `document.original.read` | clean and scoped only |
| POST | `/documents/{id}/fields/review` | `document.review` | review metadata |
| GET | `/properties/{id}/tax-obligations` | `tax.read` | obligations and balances |
| POST | `/properties/{id}/tax-obligations` | `tax.entry.record` | manual assessed amount |
| POST | `/tax-obligations/{id}/entries` | `tax.entry.record` | idempotent ledger entry |
| POST | `/tax-entries/{id}/accept` | `tax.entry.approve` | review and reconcile |
| POST | `/properties/{id}/shares` | `share.draft` | audience and allowlist |
| POST | `/shares/{id}/publish` | `share.publish` | freeze approved projection |
| POST | `/shares/{id}/revoke` | `share.revoke` | disable online access |
| GET | `/public/shares/{token}` | `public projection` | token/audience/expiry check |
| POST | `/shares/{id}/exports` | `export.pdf` | snapshot-based PDF job |
| GET | `/exports/{id}` | `export.pdf` | authorized job and download |
| POST | `/properties/{id}/price-observations` | `price.observe` | owner estimate optional P1 |
| POST | `/governance/policies` | `policy.draft` | versioned policy |
| POST | `/governance/policies/{id}/approve` | `policy.approve` | review rights |
| POST | `/governance/contributions` | `contribution.request` | purpose-scoped request |
| POST | `/governance/contributions/{id}/withdraw` | `contribution.withdraw` | withdraw and impact review |
| GET | `/audit-events` | `audit.read` | safe metadata only |

## Payload contracts (representative)
```json
{"name":"Synthetic parcel A","kind":"residential","admin_unit_id":"<uuid>","declared_area_m2":"500.000"}
```
Property create returns `{id,status:"draft",version:1}`; edit accepts allowlisted mutable fields only; activation requires valid location and area/exception; archive retains children. Geometry request `{pin:{type:"Point",coordinates:[102.6,17.9]},boundary:null,source:"manual",accuracy_m:10,captured_at:"2026-11-30T00:00:00Z"}` returns version and computed area where available. Building request `{kind,construction_year,floor_area_m2,width_m,length_m,floors,condition,structure}`. Directory returns `{id,parent_id,kind,code,names,source,effective_from}`. POI query `lat,lon,radius_m,category,cursor`; cap radius and results; output only authorized points.

Document upload request `{category,mime_type,size_bytes,sha256}` returns `{document_id,version_id,upload_url,expires_at,state:"quarantine"}`; upload completion verified by worker against expected bytes; download rechecks clean state. Tax obligation request `{tax_year,kind,amount:"100.0000",currency:"LAK",due_at,source}`; ledger request `{kind:"payment",amount:"40.0000",currency:"LAK",external_ref,receipt_version_id}` returns pending entry; acceptance updates ledger state only after approval. Balance = assessed + accepted charges − accepted payments − accepted reverse_charge + accepted reverse_payment; overpayment shown as negative. Reversal must match original kind, currency and amount ceiling; receipt must belong to same property; revision carry-forward rules pending D11. Share request `{audience,fields:["name","area"],precision:"village",expires_at,recipient_ids:[]}`; publish returns share URL once; snapshot includes policy ID and immutable version; public response only projection. Export returns `{job_id,state}`; QR resolves current share, not raw storage. Policy request `{purpose,field_rules,legal_basis,rights_evidence,retention_days,effective_from}`; contribution request `{property_id,policy_id,purpose,source_version}`; withdrawal returns impact-review job. Exact OpenAPI schemas, enums, upload-complete route, job polling, activation and invitation acceptance routes remain G0/G1 implementation work.

## Acceptance traceability
| ID | Gate | Test and expected evidence |
|---|---|---|
| T01 | G1 | Same user personal/bank switch: isolated data, roles and cache |
| T02 | G1 | Foreign tenant direct API, search, file, export and FK: denied |
| T03 | G1 | Revoked member token/job: rejected at policy recheck |
| T04 | G2 | Invalid polygon/SRID and unknown area: reject invalid; NULL distinct |
| T05 | G2 | Concurrent edits: one succeeds, stale 409 |
| T06 | G2 | Duplicate candidate: restricted review, no foreign disclosure |
| T07 | G3 | Unscanned/infected: no preview or download |
| T08 | G5 | Extract PDF text, pixels, attachments, metadata: no forbidden data |
| T09 | G5 | Source changes: published snapshot unchanged |
| T10 | G5 | Expired/revoked token and export: online denied |
| T11 | G4 | 100 assessed + 10 accepted charge − 40 payment = 70; pending excluded |
| T12 | G4 | Retried ledger same key: one entry; different payload 409 |
| T13 | G4 | Foreign private POI query: no geometry/count leak |
| T14 | G6 | No approved policy: no shared projection |
| T15 | G6 | Replay event: one contribution |
| T16 | G6 | Withdrawal: future use blocked and impact review logged |
| T17 | G7 | Isolated restore preserves integrity and policies |
| T18 | G7 | Lao font PDF, QR scan, keyboard/mobile accessibility |
| S19 | G1 | Missing context, expired grant, explicit deny and self-approval: denied |
| S20 | G5 | Private recipient mismatch: generic 404; raw URL not exposed |
| S21 | G6 | Analytics-only authorization: training denied |
| S22 | G2 | Cross-tenant FK and duplicate current geometry: constraint violation |
| S23 | G4 | Currency mismatch and over-reversal: rejected |
| S24 | G5 | Snapshot and audit mutation: rejected |
| S25 | G7 | No critical/high unresolved security defects; signed UAT/legal gates |
All tests proposed, not executed. Evidence: test ID, fixture, expected/actual, build hash, environment, owner, date. P0 failures block pilot.
