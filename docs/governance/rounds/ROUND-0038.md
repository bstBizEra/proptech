# ROUND-0038: Lao district names in the seed (WP-0041)

Operator directive (2026-11-06): "start the Lao district names in the CI seed".

## Constraint

The district seed has English names only. Every Lao-language district label therefore fell back to English with an "(EN)" marker:
- "Xaysetha (EN)" on the Android picker;
- "Khong (EN)" in four web E2E specs.

RN-0002 §4 had recorded this gap and named the fix: the full COD-AB release, which has Lao-script fields (EF-12).

## Source

| | |
| --- | --- |
| Data set | OCHA COD-AB **cod-ab-lao v01**, "Lao PDR - Subnational Administrative Boundaries"; source **National Geographic Department (NGD)**; CC BY 3.0 IGO; HDX, reviewed 30 Oct 2025 |
| File | `lao_admin_boundaries.xlsx`: 40,603 bytes, sha256 `4b657ffd647d607d96895b19a92d4cef42ac5e8153b5c22b2a4a6175fcef6ded`. Downloaded with the operator-approved allowlist entry `data.humdata.org`. Not committed. |
| Field | sheet `lao_admin2`: `adm2_name1` (`lang1` = `lo`), 148 rows, every one prefixed "ມ. " (abbreviation of ເມືອງ) |

## Match

The two releases romanise names differently. For example, "Bolikhanh" in the seed is "Bolikhamxai" in COD-AB, and matching by English name reached only 70 of 148 districts. The match is therefore spatial, implemented in `database/seed/add_codab_names.py`:
- Each COD-AB district's centre point must fall inside exactly one seed polygon, or lie within 0.02° of one.
- The result: **148/148, one-to-one**. No seed district was left without a row, and no COD-AB row was left unplaced.
- The English names agree on every pair, with similarity ≥ 0.8 for all 148.
- Each of the 18 seed provinces maps to exactly one COD-AB province.

Any failure of these guards stops the build. No name is guessed.

Spot checks:

| Seed district | COD-AB pcode | Lao name |
| --- | --- | --- |
| Chanthabuly | LA0101 | ຈັນທະບູລີ (the value the reference-admin DB test had used as its "gazetteer" correction) |
| Xaysetha (Vientiane Capital) | LA0103 | ໄຊເສດຖາ |
| Sangthong | LA0108 | ສັງທອງ (the value the reference-data E2E had set by hand) |
| Khong | LA1610 | ໂຂງ |
| Pakse | LA1601 | ປາກເຊ |

**Provinces:** all 18 Lao names and codes (01–18) in `lao-provinces.json` equal COD-AB's `adm1_name1` and `adm1_pcode`. Their provenance moves from UNVERIFIED to **CORROBORATED**; the data itself is unchanged.

## Change

**Seed geojson**
- Adds `name_lo` (the source spelling, with only the "ມ. " prefix removed), `codab_pcode` (provenance only) and `name_lo_source` (data set, file digest, match result).
- Geometry and existing properties are byte-identical.
- `SHA256SUMS` is updated.

**Loader:** writes district `name_lo`. Rows stay **UNVERIFIED**, to be verified through the WP-0033 maker-checker workflow.

**Tests**
- `test_reference_geo` +2:
  - all 148 named in Lao script, distinct per province, with spot checks;
  - the source is recorded in the seed.
  - A mutant that drops `name_lo` in the loader is caught.
- `test_reference_admin_db`: corrections now start from the seeded name.
- E2E: labels now use the official names (ໂຂງ, ໄຊເສດຖາ). The Sangthong correction now starts from ສັງທອງ.

## Verification

| Check | Result |
| --- | --- |
| API + DB tests | **543** pass (2 new; the 2 reference-admin tests adapted) |
| Seed mutant (loader drops `name_lo`) | caught |
| Web E2E (real stack, reseeded) | **77/77** |
| E2E database after reseed | 148 districts, 148 with `name_lo` |

## Open

- **District codes:** COD-AB pcodes are kept as provenance. Loading them as `district_code` waits on reconciling the title-ID scheme (EF-12).
- **Villages:** still no licensed village list (EF-12).
- **Native-speaker review** of the names (TCP-C3).
- **Existing databases** keep their loaded districts. Names reach them only through the governed workflow.

## Learning

- **Match reference data by geometry when both sides derive from the same boundaries.** Names are where the romanisations disagree.
