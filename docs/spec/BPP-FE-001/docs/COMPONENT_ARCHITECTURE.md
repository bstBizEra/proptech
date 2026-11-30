# FE-07 — Component architecture

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Boundaries and interaction
Use semantic primitives (Button, Input, Dialog, Table, Status, Alert, Skeleton) with consistent accessible names and no automatic action on focus. Feature controllers own request state; presentation components receive safe DTOs only. For every async feature support initial, loading, empty, denied/unavailable, validation, conflict, temporary failure and success states. Destructive actions show scope and consequences then confirm; never optimistic-approve or publish. Modal focus trap/restore; data tables retain keyboard navigation and accessible mobile card alternative.

| Component | Screens | Boundary | Module | Contract |
| --- | --- | --- | --- | --- |
| WorkspaceShell | UX02, UX03, UX04, UX05, UX06, UX07, UX08, UX09, UX11, UX12, UX14, UX15, UX16, UX17 | server shell + client navigation | M02 | Resolve verified workspace; keyed subtree; clear on switch |
| WorkspaceSwitcher | UX01, UX02, UX03, UX04, UX05, UX06, UX07, UX08, UX09, UX11, UX12, UX14, UX15, UX16, UX17 | client | M02 | Confirm dirty changes; cancel old requests; server verify target |
| CapabilityGate | UX02, UX03, UX04, UX05, UX06, UX07, UX08, UX09, UX11, UX12, UX14, UX15, UX16, UX17 | server + client | M03 | Deny unknown; UI hint only; never replace API auth |
| OnboardingForm | UX01 | client | M01, M02 | Invitation token never persisted; validate bootstrap |
| DashboardMetrics | UX02 | server | M05 | Only authorized aggregates; no fabricated zero |
| PropertyTable | UX03 | client | M04 | Cursor paging; safe columns; no foreign totals |
| PropertyWizard | UX04 | client | M04 | Draft creation then independently authorized steps |
| PropertyTabs | UX05 | client | M05 | Per-tab read capability; no hidden fetched data |
| BuildingEditor | UX05 | client | M07 | Versioned save/archive; preserve decimal text |
| InterestEditor | UX05 | client | M04 | Restricted party data; ownership claims not official |
| DocumentCenter | UX06, UX15 | client | M06 | Quarantine status; no original preview until clean and authorized |
| ParcelMap | UX03, UX07, UX15 | client lazy | M08 | WGS84; keyboard alternative; private coordinates not sent to telemetry |
| GeometryEditor | UX07, UX15, UX04 | client lazy | M08 | Explicit save; server topology validation; initial write blocked |
| POIEditor | UX07, UX15 | client | M08 | Visibility default private; scoped search |
| TaxLedger | UX08 | client | M10 | Separate recorder/approver; accepted ledger only |
| ShareBuilder | UX09 | client | M11 | Allowlisted fields; server preview; disabled publication |
| PublicProjection | UX10 | server | M11 | No private shell; no-store; disabled until broker |
| ExportStatus | UX09, UX16 | client | M12 | Bounded polling; stop on terminal or tenant change |
| MemberRoleEditor | UX11 | client | M02, M03 | Role ceiling and revocation; server enforced |
| GovernancePanel | UX12 | client | M14 | Separate purposes; default deny; withdrawal status |
| AuditTable | UX12 | server + client | M15 | Safe events only; no raw sensitive metadata |
| MarketingLanding | UX13 | server static | M17 | No private data or official claims |
| DirectoryLookup | UX14, UX07 | client | M09 | Versioned sourced locations; no official claims |
| FieldSurvey | UX15 | client | M08, M06 | Explicit geolocation consent; online only |
| PriceObservationForm | UX17 | client | M13 | P1; declared price not appraisal |
| ErrorBoundary | UX01, UX02, UX03, UX04, UX05, UX06, UX07, UX08, UX09, UX10, UX11, UX12, UX13, UX14, UX15, UX16, UX17 | server + client | M05 | Safe error codes; focus recovery; no sensitive details |

## Acceptance FE-A07
Component tests cover disabled, keyboard, loading, error, empty and localized text. UI inventory is candidate; no Figma or runtime visual validation.
