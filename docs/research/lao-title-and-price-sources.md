# Research Note RN-0001 — Lao Land-Title Data and Price-Evidence Sources

**WP-0007** · 2026-10-28 · Research Agent · Feeds decision: PRD v1.1 scope (FR-MKT, FR-VAL-07..09)
**Provenance tags:** `[SOURCE]` external source retrieved 2026-10-28 (secondary unless stated) · `[DESIGN-DOC]` in-repo design · `[UNVERIFIED]` needs qualified confirmation.
This note informs product decisions only. **It is not a legal opinion**; every legal point is EXTERNAL_AUTHORITY_REQUIRED (EF-02, EF-09).

## 1. Lao land-title data — what the record looks like

| Finding | Product consequence | Provenance |
| --- | --- | --- |
| Land Law (Amended) No. 70/NA (2019) replaces the 2003 law. It standardizes title registration and creates a national land information system. | The registry is the legal system of record. PropTech stores *customer-supplied evidence about* titles and does not act as the registry (§4.2, EF-05). | `[SOURCE]` UNEP LEAP; unofficial EN translation |
| The State owns the land; citizens and Lao legal persons hold long-term land-*use* rights. Foreigners may get limited state-land use rights for up to 50 years, extendable. | The data model is rights-based (`rights.land_rights`). Party nationality and right type are mandatory capture fields. Foreign-held rights carry a term and expiry. | `[SOURCE]` UNEP LEAP; Conventus Law FAQ |
| A MONRE decision standardizes certificate layout and requires a barcode on every certificate. | The barcode is a core duplicate-fingerprint component (FR-TTL-06). Barcode/QR scan intake is a cheap R2 win. | `[SOURCE]` UNEP LEAP (issue date not confirmed) |
| MONRE Instruction 0500 sets six systematic titling steps, starting with rights inquiry and survey to create technical maps. | Survey/parcel geometry is separate from the title (Parcel ≠ Title ≠ Asset, INV-LTD-03). Deed area, survey area and GIS area are stored separately. | `[SOURCE]` UNEP LEAP |
| Land-related transactions (sale, mortgage, lease) are registered with the land office. | Encumbrances such as mortgages appear on the deed's back pages (Section 09). Capture them as read-only evidence. Never infer that a title is unencumbered. | `[SOURCE]` Lao Trade Portal procedure 163 |
| Deed Sections 01–08 map field-for-field in DB design §32. | No new title fields are needed for the MVP. The design is complete; implementation is slice VS-1. | `[DESIGN-DOC]` |

**Open:** whether the 2019 national land database offers paid public lookups that a
customer could attach as evidence, and on what terms. `[UNVERIFIED]`. Folded into EF-05.

## 2. Price-evidence sources — rights and reliability

| Source class | Reliability | Rights / acquisition route | MVP decision |
| --- | --- | --- | --- |
| Valuation / appraisal firms | Highest (professional basis) | Partnership or licence agreement per firm (EF-03) | Weight 1.00. Entered by analysts from a report, with the report number as `source_reference` |
| Recorded transactions (contract or receipt shown) | High | Customer consent; the document is uploaded as evidence | Weight 0.90 |
| Real-estate portals | Medium (asking prices) | Per-site terms review (EF-03) | Weight 0.50 × asking discount 0.90 |
| **Facebook / TikTok / other social posts** | Low (asking prices, duplicates, unverifiable) | Meta restricts automated collection of Marketplace and other data. Logged-off scraping of public pages was litigated (Meta v. Bright Data, summary judgment for Bright Data on the contract claim, fact-specific). The TikTok position was not retrieved. **Decision: no automated scraping.** An analyst or user submits the post URL, a screenshot and the stated price by hand. | Weight 0.30 × asking discount. **EF-09** opens for legal confirmation |
| User-reported prices (no document) | Low; vulnerable to poisoning | Users contribute under consent and platform terms | Weight 0.30. Each contributor counts once per zone (AB-09) |

**Reusable principle:** a price's *weight* comes from its source class and verification
state. It never comes from how many copies of the price exist. One contributor can
never outvote the evidence base.

## 3. Personal data

The Law on Electronic Data Protection No. 25/NA (2017) is in force, and MTC enforces
it. Summaries differ on the consent rules for "general" versus "specific" data, and
financial data counts as specific. `[SOURCE]` (secondary summaries). The design is
consent-first (FR-REG-01), which holds up under the strictest reading.

Social-media posts may contain a seller's name or phone number. **Store only price,
area, location (zone), date, URL and screenshot. Redact personal identifiers from
stored screenshots before reuse** (FR-MKT-02).

## 4. POI and access data

OpenStreetMap is the most practical open POI and road source for the Lao PDR. It is
licensed under ODbL 1.0, which requires attribution and imposes share-alike on
publicly used derivative *databases*. **Decision:** the MVP takes POI distances as
inputs, from user entry or a geocoding step. An OSM extract is an R2 item behind a
licence review (EF-10). Land level against the road, flood exposure and utilities
come from the owner and are verified by inspection in R2.

## Sources

- [Land Law (Amended) No. 70/NA — UNEP LEAP](https://leap.unep.org/en/countries/la/national-legislation/land-law-lao-peoples-democratic-republic-amended-no-70na)
- [Land Law No. 70 (2019), unofficial English translation](https://rentsbuy.com/storage/2021/07/Land-Law-No70-21.06.2019-Eng-unofficial-Translation.pdf)
- [MONRE Instruction 0500 on land titling — UNEP LEAP](https://leap.unep.org/en/countries/la/national-legislation/instruction-0500monre-land-titling-registration)
- [Decision on specification and printing of land-use registration certificates — UNEP LEAP](https://leap.unep.org/en/countries/la/national-legislation/decision-specification-and-printing-land-use-registration)
- [Registration of land-related transactions — Lao Trade Portal](https://ftp.laotradeportal.gov.la/upload/files/163.Registration_of_Land-related_Transactions.pdf)
- [FAQ: ownership of land and property in Laos — Conventus Law](https://conventuslaw.com/report/faq-ownership-of-land-and-property-in-laos/)
- [Meta Platforms v. Bright Data — Farella Braun + Martel](https://www.fbm.com/post/102kqw7/)
- [Lao Law on Electronic Data Protection No. 25/NA — Digital Watch](https://dig.watch/resource/laos-law-on-electronic-data-protection-no-25-na)
- [Data Protection Guide: Laos — Tilleke & Gibbins / Multilaw](https://www.multilaw.com/Multilaw/Data_Protection_Laws_Guide/DataProtection_Guide_Laos.aspx)
- [OpenStreetMap copyright and licence (ODbL)](https://www.openstreetmap.org/copyright)
