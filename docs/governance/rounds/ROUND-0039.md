# ROUND-0039: Android emulator starvation (WP-0042)

## Constraint

Two of the last three Android runs failed because the emulator was starved, not because of the code.

| Run | Commit | Symptom |
| --- | --- | --- |
| 42162936052 | `446485c` (docs only) | Step 3 timed out on `#confirm`; uiautomator returned a null root; `dumpsys location` timed out; binder errors (-28) |
| 42173897172 | `6684f2b` (WP-0041) | Steps 1–3 passed, and the district showed **ໄຊເສດຖາ**. Step 4 tapped `#open-account`, but the home screen stayed up, so `#sign-in` never appeared. 8 System UI ANR dialogs; frames every 2.5–6 s, with one 19 s gap |

Host memory available after the 18–19 minute Gradle build was 2.0–2.4 GiB. In run 42173897172 the API and Web E2E jobs passed (77/77), so WP-0041's code is sound.

## Cause (inference from the logs)

- **Leftover build processes.** `--no-daemon` still leaves the Kotlin compile daemon and the Gradle workers holding memory after the build.
- **Lost taps.** A tap can land while the ANR dialog has focus and be lost. The driver dismisses the dialog while it waits, but it never repeats the tap.

## Change

Operator decision (2026-11-06): **"Fix both + one run"**.

**CI.** A new step runs after the APK build:
- prints memory and the largest Kotlin/Gradle JVMs;
- runs `gradlew --stop` and stops `KotlinCompileDaemon`, `GradleWorkerMain` and `GradleDaemon`;
- prints memory again, so the next run shows what was freed.

**Driver.** A new helper, `tapUntil(sel, expected)`:
- taps and waits;
- if the expected element is missing while the tapped control is still on screen, it notes this and taps once more, then waits again;
- never repeats a tap blindly or more than once.

Smoke test step 4 uses it.

## Verification

| Check | Result |
| --- | --- |
| Driver tests | 10/10 (+2: one noted retry; no retry once the screen has moved on; failure after a second miss) |
| Mutants | 2/2 caught (no retry; blind retry) |
| Workflow YAML | parses |

The one approved CI run is pending.

## Learning

- **On a starved device, a lost tap looks exactly like a navigation bug.** Repeat a tap only when the control is provably still there, and print every repeat.
