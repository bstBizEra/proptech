# Discovery Landscape — Data, Market, Legal, Integration

**Stage 1 discovery artifact** · WP-0003 · 2026-08-19 · Provenance tags as in the charter.

## Data-source landscape

| Source class | What it provides | Rights / status |
| --- | --- | --- |
| Customer-supplied: deed images, documents, photos, self-entered data | The primary Release-1 data source — asset, title Sections 01–08, evidence | Consent-based; consent records required `[DESIGN-DOC]` governance tables; privacy obligations at Stage 6 |
| Jurisdiction reference data (province/district/village) | Administrative hierarchy with history | Public-administrative facts; seeding provenance must be documented (EF-06) |
| Reference prices per area/zone | Baseline valuation input | `[UNVERIFIED]` EF-03/EF-06 — no source with confirmed rights exists yet; Release 1 can operate with operator-seeded, provenance-tagged reference prices |
| Market listing sources (e.g. Lao real-estate portals) | Comparables, market evidence (Release 2+) | `[WORKSPACE]` a prior BST effort cataloged Lao real-estate sources and applied a rights review (some approved, some blocked, some permission-gated) — evidence that a governed source-registry approach works; **no rights carry over**: each source needs fresh review under this product (EF-03) |
| Government land registry | Authoritative legal title | Boundary actor; no integration assumed (EF-05); PropTech stores *references and customer-supplied evidence*, never claims registry authority |

## Market landscape

In-repo evidence of market structure is limited to `[WORKSPACE]` signals (prior BST
real-estate intelligence work, an MFI-facing pilot portal). Formal market sizing,
competitor analysis, and willingness-to-pay are **UNVERIFIED (EF-01, EF-07)** and
deliberately deferred to operator input / condition C-4 experiments rather than
fabricated here.

## Legal landscape (all items EXTERNAL_AUTHORITY_REQUIRED for conclusions)

- Status of indicative-valuation services under Lao law: EF-02. Mitigation until
  resolved: the §4.2 disclaimer is binding product copy on every valuation output.
- Personal-data handling obligations in Lao PDR: `[UNVERIFIED]`; design proceeds
  on data-minimization + consent + retention classification (mandate invariant 10),
  which is compatible with strict outcomes.
- Land-title document handling: PropTech treats deed data as customer-supplied
  evidence about a legal document, never as the legal record itself. `[MANDATE]` §4.2

## Integration landscape

| System | Direction | Status |
| --- | --- | --- |
| Identity provider | inbound auth | Open decision **C-2** (Stage 4): TF-001 assumed bOPEN OIDC; mandate §16 re-opened it. Candidates: bOPEN OIDC, self-hosted OIDC (e.g. Keycloak-class), or Release-1-local auth with OIDC-ready seams. Decision needs no external fact — architecture ballot at Stage 4 |
| Object storage (S3-compatible) | internal | Frozen `[TF-001]`; SeaweedFS 4.48 in dev/CI (MinIO image withdrawn from Docker Hub, Round 13); production provider open |
| Market-data sources | inbound (R2+) | Per-source rights gate (EF-03) |
| Institutional consumers (MFI/bank APIs) | outbound (R3 era) | EF-04; design keeps API-first contracts so this is additive |
| Government registry | none | Assumed absent (EF-05) |

## Competitive/duplicate-work check (Invariant 3)

`[WORKSPACE]` The bstLDM project contains a prior asset-evaluation portal (MFI
tenant). Operator ruling (recorded 2026-08-19, pre-mandate): PropTech builds
standalone; bstLDM is reference-only. No other overlapping BST initiative
observed in the workspace. External competitors: `[UNVERIFIED]`, EF-01 scope.
