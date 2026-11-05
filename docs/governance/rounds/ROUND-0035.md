# Round 35 — "Use my location" Always Ends; Android GPS Step (2026-11-05)

**Verdict: PARTIALLY_ADVANCED** · WP-0038 · operator decision: "New GPS task, 2 tries" · CI pending (iteration 1 of 2)

## Constraint

WP-0027 reached its circuit breaker on run 42063588416. The release app launched on the emulator, but after "Use my location" no position reached it within 60 s. There was no request, no error and no crash.

## Root cause: in the app, on both clients

| Client | Defect | Effect |
| --- | --- | --- |
| Mobile | `getCurrentPositionAsync({ accuracy: Balanced })` with no time limit, and no handling of a rejection | Balanced asks for network location. Where only GPS exists (an emulator, or a phone with weak mobile data in rural Laos) it may never answer. Location off produced an unhandled rejection. The person saw nothing |
| Web | The geolocation error path dispatched `LOCATE_FAILED` for the point `{0, 0}`; the shared reducer ignores failures for a point that is not current | A refused or failed request showed nothing |

## Fix (WP-0038)

| Piece | Change |
| --- | --- |
| Shared state | `POSITION_REQUESTED` / `POSITION_FAILED` (`LOCATION_DENIED` \| `NO_POSITION`) and `awaitingPosition`. A map tap made meanwhile wins |
| Mobile `devicePosition()` | Permission first. Then a recent cached fix (≤ 2 min, ≤ 200 m). Otherwise a fresh **High**-accuracy fix with a **20 s** limit. It always returns a point or a reason |
| Web | `enableHighAccuracy`, 20 s timeout, 2 min `maximumAge`. A permission error gives `LOCATION_DENIED`; anything else gives `NO_POSITION` |
| Messages | "ບໍ່ສາມາດຫາທີ່ຕັ້ງຂອງທ່ານໄດ້…" / "Could not get your location…"; "PropTech ບໍ່ໄດ້ຮັບອະນຸຍາດ…" / "PropTech may not use your location…" |
| Android smoke | Location switched on (`cmd location set-location-enabled true`) and the fix seeded before the tap. The app's own error text goes into the failure. Evidence: app-only logcat (`--pid`), `dumpsys location`, view dump up to 20 kB |

## Verification

| Check | Result |
| --- | --- |
| Shared picker | 105 (+5) |
| `devicePosition` | 6: High (never Balanced), cached fix used, denied, location off, time limit (150 ms in test), cache failure falls through |
| Mobile screens | 77 (+8 total, including location off and denied shown in Lao) |
| Web E2E | **74/74**. New: a refused permission is explained (desktop + mobile-web) |
| Mutants | **8/8** killed across the reducer, `devicePosition` and the screen wiring |
| Android CI | Pending: iteration 1 of 2 |

## Learning

- **A device call needs a deadline and a visible failure.** "Balanced" accuracy and no timeout is a silent hang wherever network location is weak.
- **Failure actions keyed to state that does not exist yet are dropped.** The web GPS error path keyed its failure to a point the picker never had.
