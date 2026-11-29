# Round 7 — OSM + Lao Boundaries, Location Selection, ERD, Client Platforms (2026-10-28)

**Verdict: ADVANCED** · WP-0009 (research + TCP-0001 + ERD), WP-0010 (VS-0 reference geography, implemented)

## Trigger

Operator directive: add OpenStreetMap; Lao map boundaries (province, district,
sub-district, village); data selection; an ER diagram; the technology for the web
app and for Android/iOS.

## Contradictions recorded and resolved (§3: higher authority wins, fail-safe)

| ID | Conflict | Ruling |
| --- | --- | --- |
| R-02 | DB design §38 uses schemas `geo`/`cadastre`/… and BIGSERIAL keys; TF-001 §6.1/§6.2 uses 11 fixed schemas and UUID keys | TF-001 wins (approved architecture). Geography lives in `reference` with UUID keys. The DB design remains the field-level source |
| R-03 | TF-001 §16 defers native mobile; the operator asks for Android/iOS | Resolved through the TF-001 §18 change-control path: TCP-0001, BALLOT-0008 |
| R-04 | geoBoundaries ADM1 is OSM/ODbL, ADM2 is NGD/CC BY IGO | No ODbL geometry is stored in administrative tables. Province boundaries are the union of NGD districts |

## Work executed

- **Migration 0002**
  - Renames `bopen_reference` → `reference`; this closes the C-2 schema-naming leg. The identity leg remains open.
  - Province → district → optional sub-district (TASSENG/VILLAGE_CLUSTER) → village. A composite FK enforces that a village's sub-district is in the same district.
  - Effective dating, with at most one current version per natural key. Provenance and verification status on every row.
  - `poi` and `main_road` tables carry a per-row `license`.
- **Seed**
  - 18 provinces and 148 districts from the NGD/OCHA 2019 COD-AB via geoBoundaries, sha256-pinned.
  - The builder script aborts if any district has ≠ 1 parent province.
- **API** `/api/v1/reference/…`: provinces → districts → subdistricts → villages (Lao/English type-ahead), boundary GeoJSON for MapLibre, `locate` (map pick → units), `poi-proximity` (feeds criteria POI level, with OSM attribution).
- **Importers** (CLI `python -m proptech_api.reference.load`): `admin`, `villages` (placed by geometry, never by name; unplaced rows reported), `osm` (Overpass JSON → POIs + main roads; unrelated tags dropped).
- **CI**: new `db-tests` job on the digest-pinned PostGIS image. It runs a migration up → down to base → up round-trip, a seed checksum check, and DB tests with `REQUIRE_DB=1`.
- **Docs**: RN-0002, TCP-0001, ERD (4 mermaid diagrams plus PNGs).

## Verification evidence

| Check | Result |
| --- | --- |
| `pytest` with PostGIS 17.11/3.6 (`TEST_DATABASE_URL`, `REQUIRE_DB=1`) | **76 passed** (58 prior + 18 new) |
| `pytest` without DB | 60 passed, DB module skipped (2 new WP schema tests) |
| Migration up → down 0001 → up; down base → up; offline `--sql` render | PASS |
| DB state after test run | 0 rows (rollback isolation proven) |
| Seed counts per province vs. published | Vientiane Capital 9, Savannakhet 15, Luang Prabang 12, Champasak 10: match |
| Landmarks | 5/6 match; Patuxai assigned Xaysetha (border, simplified geometry), which led to the UX rule "suggest, user confirms" |
| ERD mermaid blocks | 4/4 render (mermaid-cli 11.4.2) |
| Bug found and fixed in-round | Boundary endpoint returned `Polygon` for single-part units; wrapped in `ST_Multi` to give a stable `MultiPolygon` contract |

**Limitations:**
- Villages and POIs are not loaded. No licensed village source is confirmed (EF-12), and OSM hosts are blocked by this environment's network policy.
- District Lao names and codes are absent from the mirror.
- All reference rows are UNVERIFIED.

## BALLOT-0008 (R2 — TCP-0001 client platforms)

Bound artifact: `docs/architecture/TCP-0001-client-platforms.md` at this commit.
Business driver from the operator; alternatives evaluated (Flutter, native,
PWA-only, Capacitor). Disposition: **APPROVED_WITH_CONDITIONS** TCP-C1..C4
(device PoC, low-end Android performance, Lao shaping, store accounts).
Independence limitation recorded.

## Measurement

| Metric | Before | After | Status |
| --- | --- | --- | --- |
| Reference geography rows | 0 | 18 provinces, 148 districts | IMPROVED |
| Villages / POIs | 0 | 0 (importers ready) | BLOCKED_BY_DEPENDENCY (EF-12, network) |
| Tests (with DB) | 58 | 76 | IMPROVED |
| CI jobs | 1 | 2 (DB job fails closed) | IMPROVED |
| Open contradictions | 0 | 0 (R-02..R-04 resolved) | MET |
| Client platform decision | web only | web + Android + iOS (conditional) | DECIDED |

## Next action

1. **VS-5 PoC (TCP-C1):** scaffold `apps/web` (Next.js) and `apps/mobile` (Expo) with the shared OpenAPI client. First screen: location picker (dropdowns plus MapLibre map pick → `/locate` → confirm).
2. **WP-0006:** C-2 identity leg (OIDC + PKCE provider choice), ADRs, fitness functions.
3. **VS-1:** title capture tables on top of `reference.admin_village`.

Operator inputs pending:
- EF-12: village source, district Lao names and codes (COD-AB full release or LSB list).
- OSM extract: run `load osm` where OSM is reachable.
- TCP-C4: store accounts.
- C-6, EF-08, EF-09, EF-11 (carried).
