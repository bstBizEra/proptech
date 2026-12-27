# Lao villages: NGD village points, 2015 (WP-0145)

## Source

- **Dataset:** "Village point (Laos, 2015)", National Geographic Department (NGD), Lao PDR.
- **Published by:** Decide Info (K4D), ArcGIS item `935b85e495444337ac61bc188aa0a544`, feature service
  `https://gis.cde.unibe.ch/gis/rest/services/Hosted/laos_2015_village_point/FeatureServer/0`.
- **Licence (item page):** "With proper citation of the data sources, the data can be used freely."
  The app cites it next to the map ("Villages: NGD 2015, via Decide Info").
- **Downloaded:** 2026-12-27, as WGS84 GeoJSON in five pages of up to 2,000 rows.
- **Content:** 8,499 village points, each with the NGD village code (`vcode`), Lao and English
  names, and NGD's province and district codes. 18 provinces and 148 districts, the same as
  bProp's district seed.

## In the repository

- `database/seed/geo/lao-villages-ngd-2015.geojson`, built by `database/seed/build_lao_villages_seed.py`
  and checked by `geo/SHA256SUMS` in CI. It keeps NGD's own names (`l_vname`, `vname`) and adds
  `name_lo` / `name_en` without the "ບ." / "B." (Ban, village) prefix. One source name repeats the
  prefix ("ບ. ບ.ນາ"), and both copies are removed.
- `scripts/local-windows.ps1 setup` loads it with the existing `reference.load villages` command
  under source `NGD-VILLAGE-POINT`, version `2015`. Every row is `UNVERIFIED`. Re-running the step
  skips villages that are already loaded.
- CI and the E2E database still use the synthetic test villages, so tests do not depend on this file.

## Placement check (2026-12-27, against the NGD 2019 district boundaries)

The loader puts each village in the district whose boundary covers its point; it never guesses.
8,498 villages were placed, and 1 is outside every district. These 8 do not sit in the boundary
where most villages with the same NGD district code sit, and should be reviewed:

| vcode | Village | NGD district | Placed in | Note |
| --- | --- | --- | --- | --- |
| 107028 | ຫາດຊາຍຂາວ Hadsaikhao | Hadxaifong | Sisattanak | Near the district line |
| 301046 | ສິນອຸດົມ Sinoudoum | Namtha | Namor | Near the district line |
| 407080 | ກອງວາງ Kongvang | Pakbeng | Hoon | Near the district line |
| 808016 | ນາແກ້ງມ້າ Nakaengma | Kenethao | not placed | Point is outside every district (likely across the border); not loaded |
| 1203039 | ນາໃຕ້ Natai | Nongbok | Xaybuly | Near the district line |
| 1307048 | ປ່າດ໋ອງ Pa dong | Thapangthong | Phine | Near the district line |
| 1805017 | ດອນສຳພັນ Donesamphan | Longsane | Longsane | Most NGD "Longsane" villages fall in the 2019 "Longcheng" boundary; the 2015 and 2019 district names differ |
| 1805019 | ສັນປາຕອງ Sanpatong | Longsane | Longsane | As above |

## Limits

- The list is from 2015. Villages merged, split or renamed since then are missing or out of date.
- A point is the village's location, not its boundary; `has_boundary` stays false.
- Where a point sits near a district line, the 2019 boundary decides the district, which may differ
  from NGD's own 2015 district code. The village keeps NGD's code, so the difference can be found later.
