# Register an asset

An owner registers land with its Lao land title deed: the location from the province and district lists, the deed number, holder and spouse, parcel and area. The asset page shows the deed, the relationship waiting for verification and the address. The owner can attach the deed image, which is scanned for malware.

## Sub-features

- `asset-register`: the form at `/assets/new`. `submit-asset` stays disabled until there is a location and a deed, then the asset page opens.
- `asset-deed-upload`: uploading `deed-front.png` under `deed-docs` shows `scan-status` `ກວດແລ້ວ — ປອດໄພ`.
- `asset-list`: the new asset appears in `asset-list` on `/assets`.
- `asset-correct`: a correction is saved while nothing is verified yet.
- `asset-stale-edit`: an edit from an outdated page is refused.
- `asset-privacy`: another user cannot see the asset or register the same deed again.
- `asset-province-mismatch`: a deed number whose province digits disagree with the location is kept and flagged (`deed-warning`).
- `asset-archive`: archive, find under archived, restore.
- `asset-site-facts`, `asset-buildings`: site facts and buildings.

## How to get to it (user POV)

- Header `assets-link`, then `register-asset`.
- Directly at `/assets/new` when signed in (the specs onboard first, at `/profile`).

## Driving it with verify.ps1

Preconditions:

- Doctor is READY.
- Champasak / Khong exists in the reference data (it has no villages, so `no-villages` shows).

- **Register through the form, with the deed image.** Run `verify.ps1 drive -Spec assets -Grep "registers land with its deed"`. Pass: the asset page shows `deed-ltd` (the run's number), `deed-area` `600.5 m²`, and the holder and spouse in `deed-parties`; the upload's `scan-status` is clean; and `db-rows.txt` lists one new `asset` row.
- **Whole feature.** Run `verify.ps1 drive -Spec assets`. All 8 tests pass.

## Gotchas

- This is the spec that registers an asset through the form. The valuation spec registers its asset through `/bff/assets` to save time, so use this spec as proof of the form.
- The deed upload needs ClamAV (container `malware-scanner`). With it down, `scan-status` never turns clean.
- The `ວັນທີອອກ` field takes `dd/mm/yyyy`.
