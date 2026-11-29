# Research Note RN-0003 — Lao Enterprise Forms and Registration Identifiers

**WP-0013** · 2026-10-28 · Research Agent + Domain Specialist · Decision fed: `customer.organization` model (migration 0004)
**Not a legal opinion.** Unofficial translations; the Lao-language text prevails.

## Governing law

**Enterprise Law (Amended) No. 74/NA**, adopted 29 December 2022, promulgated by Presidential
Decree No. 029/PO (10 February 2023), in force 30 March 2023. It supersedes Enterprise Law
No. 46/NA (2013). `[SOURCE]` official gazette English translation; UNEP LEAP; KPL.

## Enterprise forms → `enterprise_form`

| Code | Form (Lao) | Basis in No. 74/NA |
| --- | --- | --- |
| `INDIVIDUAL_ENTERPRISE` | ວິສາຫະກິດສ່ວນບຸກຄົນ | Art. 3, 12; Part III |
| `ORDINARY_PARTNERSHIP` | ຫ້າງຫຸ້ນສ່ວນສາມັນ | Art. 13; Part IV §2 |
| `LIMITED_PARTNERSHIP` | ຫ້າງຫຸ້ນສ່ວນຈຳກັດ | Art. 13; Part IV §3 |
| `LIMITED_COMPANY` | ບໍລິສັດຈຳກັດ | Art. 13; Part V §2 |
| `SOLE_LIMITED_COMPANY` | ບໍລິສັດຈຳກັດຜູ້ດຽວ | Art. 13; Part V §3 |
| `PUBLIC_COMPANY` | ບໍລິສັດມະຫາຊົນ | Art. 13; Part V §4 |
| `STATE_ENTERPRISE` | ລັດວິສາຫະກິດ | Art. 11, 189; Part VI |
| `MIXED_ENTERPRISE` | ວິສາຫະກິດປະສົມ | Art. 11, 202; Part VII |
| `COOPERATIVE` | ສະຫະກອນ | Art. 11 (cooperative enterprise) |
| `OTHER_REGISTERED_ORGANIZATION` | — | Associations, NGOs, foreign representative offices: not Enterprise Law forms, but they own or lease property |

The Lao labels in the UI are pending native-speaker and legal review (C-8 family).

## Identifiers

| Identifier | Rule in PropTech | Basis |
| --- | --- | --- |
| Enterprise registration certificate / **enterprise code** → `registration_number` | Required. Stored as entered. Unique after normalisation (separators and case ignored), so the same enterprise cannot be registered twice. Locked once verified | No. 74/NA (certificate and enterprise code) |
| **TIN** → `tax_id` | Optional, **12 digits**; separators accepted on input and stored bare | TIN decree: 8-digit order number + 1 check digit + 1 VAT digit + 2-digit branch code |

**Open (EF-14):** the exact format of the enterprise code and whether it equals the TIN for
newer registrations. Secondary sources say they do; no official confirmation was found. Until
confirmed, the number is validated only as non-empty and unique, never as a fixed pattern,
because a wrong pattern would block real companies.

## Sources

- [Enterprise Law (Amended) No. 74/NA — Lao Official Gazette (English)](https://laoofficialgazette.gov.la/kcfinder/upload/files/Eng_Enterprise%20Law_%20Final.pdf)
- [Enterprise Law No. 33/NA / successor entry — UNEP LEAP](https://leap.unep.org/en/countries/la/national-legislation/enterprise-law-no33na)
- [Minister presents amendments to Law on Enterprises — KPL](https://kpl.gov.la/En/Detail.aspx?id=70592)
- [Lao Trade Portal — TIN decree](https://laotradeportal.gov.la/en-gb/site/display/1735)
- [New TINs for individuals — DFDL](https://www.dfdl.com/?p=39185)
