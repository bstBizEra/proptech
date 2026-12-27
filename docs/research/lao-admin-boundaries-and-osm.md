# Research Note RN-0002 — Lao Administrative Boundaries, OSM, and Location Selection

**WP-0009** · 2026-10-28 · Research Agent + Data Architect · Decisions fed: migration 0002, reference API, seed data
**Tags:** `[SOURCE]` retrieved 2026-10-28 · `[MEASURED]` computed in this repository · `[UNVERIFIED]` needs confirmation.

## 1. Hierarchy: is there a "sub-district"?

| Level | Lao term | Status | PropTech model |
| --- | --- | --- | --- |
| Province (17 + Vientiane Capital = 18) | ແຂວງ khoueng / ນະຄອນຫຼວງ | Formal | `reference.admin_province` (required) |
| District (148 in COD-AB 2019) | ເມືອງ muang | Formal | `reference.admin_district` (required) |
| Sub-district | ຕາແສງ tasseng (historic), ກຸ່ມບ້ານ kum ban (village cluster) | **Uncertain**. Sources describe the tasseng as a former lowest state tier and mention a 2025 reform. Village clusters are used for development planning | `reference.admin_subdistrict`, **optional**, `kind` ∈ {TASSENG, VILLAGE_CLUSTER} |
| Village | ບ້ານ ban | Formal; used in addresses and on the title deed (Section 01) | `reference.admin_village` (required in addresses) |

**Design rule:** a village always points to its **district**. It points to a sub-district
only when one is recorded, and the database rejects a sub-district from a different
district (composite FK). The schema therefore stays correct whichever way the
sub-district question is settled. That makes it a data question rather than a schema
change (**EF-12**).

## 2. Data sources

| Dataset | Content | Licence | Use in PropTech |
| --- | --- | --- | --- |
| **COD-AB Lao PDR** (HDX; NGD + OCHA ROAP) | ADM0–2: 18 provinces, 148 districts; 2019 baseline, reviewed Oct 2024 | CC BY 3.0 IGO (commercial use with attribution) | **Authoritative** admin boundaries. Seeded via the geoBoundaries mirror `LAO-ADM2-54806243` |
| geoBoundaries LAO-ADM1 | Province polygons | **ODbL** (derived from OSM) | **Not stored.** Used only to assign each district to its province. Province polygons are rebuilt as the union of the NGD districts |
| Open Development Laos "village boundaries" | Village polygons/points | `[UNVERIFIED]` licence | Candidate for `import_villages` after licence review |
| Lao Statistics Bureau census village list | Village names and codes | `[UNVERIFIED]` | Candidate source for village codes and Lao names |
| **OpenStreetMap** | POIs (markets, schools, hospitals, banks, offices), roads, base map | ODbL 1.0 | `reference.poi`, `reference.main_road` (kept in separate tables, licence column per row). Base-map tiles from a tile provider or a self-hosted extract |

**Licence separation (reusable principle):** ODbL share-alike attaches to a *derivative
database*. Keeping OSM-derived rows in their own tables, never merged into
NGD-licensed tables, confines the obligation to those tables. Valuation outputs are
*produced works*: they need the attribution line "© OpenStreetMap contributors", and
the API returns it with every POI-proximity response.

## 3. What was loaded (this round)

`[MEASURED]` From `database/seed/geo/` (sha256-pinned, verified in CI):

- **18 provinces** and **148 districts**. Every district is assigned to exactly one province.
  - Spot checks: Vientiane Capital has 9 districts, Savannakhet 15, Luang Prabang 12, Champasak 10. All match published counts.
- Derived province boundaries are all valid geometries. Total area is ≈ 230,600 km², against ≈ 236,800 km² official (−2.6%) because the source is simplified. **These boundaries are fit for selection and display, not for measurement.**
- Landmark checks: That Luang → Xaysetha, Wattay airport → Sikhottabong, Pakse → Pakse, Luang Prabang town → Luangprabang, Udon Thani (Thailand) → no district. **Patuxai → Xaysetha**, although sources usually place it in Chanthabuly. It sits on the border, and the simplified boundary shifts it.

**Consequence → UX rule:** a map pick *suggests* province, district and village, and
the user confirms them. Automated location is never silently written to a title or
address (Invariant 12).

## 4. Data-quality gaps (DATA_QUALITY_HOLD on title-ID parsing only)

| Gap | Impact | Resolution |
| --- | --- | --- |
| ~~District **Lao names** absent from the mirror~~ **Resolved (WP-0041, 2026-11-06)** | Lao UI fell back to English for districts | Seeded from OCHA COD-AB cod-ab-lao v01 (`adm2_name1`), matched spatially 148/148; rows UNVERIFIED pending maker-checker review |
| District **codes** absent; province numeric codes UNVERIFIED | Title-ID ("xxxxxx xx xxx xxxx") cannot yet be validated against reference codes | Same source as above. All rows stay UNVERIFIED until reconciled |
| **Villages** not loaded | Village dropdown is empty until import | `load villages` CLI is ready and tested. Run it once a licensed source is chosen |
| **POIs / roads** not loaded | POI proximity returns LOW everywhere | `load osm` CLI is ready and tested (Overpass JSON). Run it where OSM is reachable; this sandbox's network policy blocks it |

## 5. Location selection flow (web and mobile)

```text
Province ▾  →  District ▾  →  [Sub-district ▾ if any]  →  Village ▾ (type-ahead, Lao/English)
        ↕ either path ↕
Map: tap / GPS point → GET /api/v1/reference/locate → pre-fills the dropdowns → user confirms
                     → GET /api/v1/reference/poi-proximity → POI_PROXIMITY criterion (FR-VAL-08)
Boundaries for highlight: GET /api/v1/reference/{provinces|districts|villages}/{id}/boundary
```

## Sources

- [COD-AB Lao PDR (HDX via OCHA IM toolbox)](https://humanitarian.atlassian.net/wiki/spaces/imtoolbox/pages/2557378679)
- [Laos Administrative Boundaries — Open Development Mekong](https://data.opendevelopmentmekong.net/vi/dataset/laos-administrative-boundaries-country-province-and-district)
- [geoBoundaries (wmgeolab) LAO releases](https://github.com/wmgeolab/geoBoundaries)
- [Administrative divisions of Laos](https://en.wikipedia.org/wiki/Administrative_divisions_of_Laos)
- [OSM WikiProject Laos](https://wiki.openstreetmap.org/wiki/Laos)
- [OSM Import catalogue: Laos roads, rivers, boundaries](https://wiki.openstreetmap.org/wiki/Import/Catalogue/Laos/RoadsRiversBoundaries)
- [OpenStreetMap copyright (ODbL)](https://www.openstreetmap.org/copyright)

> **Update 2026-12-27 (WP-0145):** villages now come from the NGD "Village point (Laos, 2015)" dataset, free with citation. See [lao-villages-ngd-2015.md](lao-villages-ngd-2015.md). The "Villages not loaded" row above describes the state before that change.
