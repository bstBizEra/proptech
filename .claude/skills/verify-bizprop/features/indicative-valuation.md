# Indicative valuation

An owner of verified land answers six site questions and gets an indicative value. The result page shows the value, its range, the confidence, the limits and the disclaimer that it is not an official government valuation. A new valuation supersedes the old one without overwriting it, and a strange user cannot open it.

## Sub-features

- `val-missing`: before verification, `valuation-panel` lists what is missing (`missing-RELATIONSHIP_NOT_VERIFIED`, `missing-DEED_PARCEL_REGISTRY_NOT_VERIFIED`) and has no `request-valuation` button.
- `val-verify`: an admin verifies the claim and the deed's identity, location and area (setup through `/bff/admin/...`).
- `val-market`: one analyst records market prices with evidence and a second verifies them (maker-checker). `zone-now` shows the zone price.
- `val-request`: the owner answers the six questions (`#crit-ROAD_ACCESS` and the rest), presses `request-valuation`, and lands on `/valuations/<id>`.
- `val-result`: `indicative-value` is `1,089,000,000 LAK`, `value-range` is `990,000,000 LAK – 1,188,000,000 LAK`, `confidence` is `ປານກາງ`, and `disclaimer` is shown in Lao and English.
- `val-supersede`: a second request supersedes the first (`ຖືກແທນທີ່ແລ້ວ` in `valuation-history`), and the first page still shows its figure.
- `val-review-required`: poor answers give `REVIEW_REQUIRED` with no figure.
- `val-access`: a stranger gets `valuation-not-found`, and the valuer's queue shows the case.

## How to get to it (user POV)

- Asset page `/assets/<id>`, then `valuation-panel`, the six questions, then `request-valuation`.
- The result page `/valuations/<id>`, also linked from `valuation-history` on the asset page.

## Driving it with verify.ps1

Preconditions:

- Doctor is READY.
- Attapeu / Sanamxay exists in the reference data.
- `valuer.test` and `analyst.test` are valuation officers (the global setup grants it).

- **Sign in, register, request, check the result page (the core journey).** Run `verify.ps1 drive -Spec valuation -Grep "registers land; the valuation|reviewer verifies|records market prices|six questions"`. Pass: 4 tests pass; the screenshot of "six questions" shows the result page with `1,089,000,000 LAK`; and `db-rows.txt` lists one `asset` and one `valuation` row `EV-… ISSUED 1089000000.0000 LAK`.
- **Whole feature.** Run `verify.ps1 drive -Spec valuation`. All 6 tests pass. `db-rows.txt` adds a `REVIEW_REQUIRED` valuation with no value.

## Gotchas

- The expected figures hold only because the zone's price comes from three fixed firms in Sanamxay, one vote each with its latest price. A run that left other verified prices in Sanamxay would move them. Check `zone-now` in the "records market prices" screenshot before calling a figure wrong.
- The tests share the asset and the first valuation through module variables. `-Grep "six questions"` on its own fails, because no asset exists yet.
- The first test registers the asset through `/bff/assets`, not the form. For proof of the form, see [Register an asset](./register-asset.md).
- A `valuation_model_version` other than `R1-DETERMINISTIC-1.0` in doctor's output means the valuation rules changed, so the expected figures may need to change with them in the same commit.
