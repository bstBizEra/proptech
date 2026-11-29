# Round 33 — Village Search Across Districts (2026-11-05)

**Verdict: ADVANCED** · WP-0036 · FR-AUD-02 / S-E3-03 extended · CI verification **BLOCKED_BY_DEPENDENCY** (GitHub Actions still not starting workflows)

Operator directive: "start the village search across districts".

## Constraint

Village administration works one district at a time. To act on a report like "Ban Phonsavan is misspelt", an administrator first had to know or guess its province and district. Duplicates filed in different districts could not be seen side by side.

## Design decisions

| Decision | Why | Rejected alternative |
| --- | --- | --- |
| Admin-only `GET /admin/reference/villages?q=&state=` returning district and province with each hit | Answers "where is it filed?" in one step and covers every state | Reuse the public per-district list |
| Lao by substring (`LIKE`; Lao has no letter case), English case-insensitive (`ILIKE`), code exact | Codes are identifiers: `VT-004` must not match `VT-0042` | Substring-match codes |
| LIKE wildcards **escaped** with an explicit `ESCAPE` | A search for `100%` or `a_b` must not match unrelated villages | Pass input through |
| Rank exact, then prefix, then anywhere, on the name **without the customary ບ້ານ / Ban prefix** | Nearly every Lao village name begins "ບ້ານ"; without stripping it, typing the real name is never an exact match. The stored name is unchanged | Rank on the raw name |
| Collapse repeated spaces; at least 2 and at most 100 characters; at most 50 hits, with a "make it more specific" note | Typing between Lao words often doubles spaces; bounded cost | Unbounded |
| Hits open the existing unit panel | Same maker-checker rules, no second code path | A separate edit screen |
| No trigram index yet | About 8,500 villages are expected nationally; a scan is fine until measured | Index now (speculative) |

## Delivered

| Piece | What it does |
| --- | --- |
| API | `GET /api/v1/admin/reference/villages`: `VillageSearchHit` adds district and province ids and names to the unit state. Platform admins only |
| Web `/admin` | A "ຊອກຫາບ້ານໃນທຸກເມືອງ" (find a village in any district) search above the province and district pickers. <ul><li>Each hit shows name, code, district · province, status and retirement date.</li><li>Open → correct, verify, reject or retire there; the results refresh after each action.</li></ul> Lao and English |

## Verification evidence

| Check | Result |
| --- | --- |
| DB tests (`test_reference_admin_db.py` +7, 20 in total) | <ul><li>Cross-district, with location and states.</li><li>Ranking, tested twice (Lao and English) with names whose alphabetical order is the reverse of the match order.</li><li>Codes match exactly; retired villages are found.</li><li>`%`, `_` and extra spaces are taken literally.</li><li>Input and access checks; at most 50 hits.</li></ul> |
| Mutants | **13/13** killed: escaping, admin gate, space collapsing, minimum length, state filter, code substring, English case, each ranking tier, each prefix strip, limit, province id. Four survived the first run because my ranking fixtures were already alphabetical; I redesigned them, and all four are now killed |
| API suite | **529** pass |
| Clients | api-client 85 + typecheck, i18n 3, web unit 14, mobile typecheck |
| Web E2E (real Keycloak) | **72/72**. The new step: admin2.test searches "  ທົດສອບ  " and gets 3 hits across two districts (Sangthong and Xaysetha, from the imported sample), with where each is filed. It verifies the corrected village from the hit; `100%` gives "no match". The spec's picker selectors are now exact, because the search label contains "ເມືອງ" |
| CI | Not run: Actions is still not starting workflows |

## Risks and open items

| Class | Item | Release condition |
| --- | --- | --- |
| Product / data | Romanisation varies (Phonsavan, Phonsavanh, Phonesavanh); English search finds only the spelling stored | Transliteration rules or an alias list from the official gazetteer (EF-12) |
| Performance | Sequential scan assumed adequate (~8,500 villages) | Measure once the national list is loaded; add a trigram index if p95 is over budget |
| Language | New Lao strings unreviewed | TCP-C3 |
| Platform | CI cannot run | Account owner clears the Actions block; then close WP-0027 to WP-0036 |

## Reusable learning

- **A ranking test needs data whose natural order disagrees with the ranking.** Otherwise the default sort passes for the ranking, as four mutants showed.
- **Strip conventional prefixes before ranking names.** "ບ້ານ" (village), like "Ban", carries no identity; leaving it in hides exact matches.

## Next action

1. When Actions runs again: verify and close WP-0027 to WP-0036.
2. Next build candidates with no external dependency:
   - a mobile notice for valuation officers that the desk is web-only;
   - possible-duplicate warnings when adding a village whose name matches one in a neighbouring district.
