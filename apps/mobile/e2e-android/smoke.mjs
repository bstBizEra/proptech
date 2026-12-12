/**
 * Device leg of TCP-C1 (WP-0027): the release APK on an Android emulator against the real API.
 * Exercises what jest cannot: the native build, the JS bundle, MapLibre, GPS via expo-location,
 * the network path to the API, expo-router deep links, and secure storage on the signed-out path.
 *
 *   node e2e-android/smoke.mjs        (emulator booted, APK installed, API reachable at 10.0.2.2:8000)
 */
import { adb, dismissSystemDialog, evidence, notes, PKG, screen, scrollIntoView, tap, tapUntil, textWithin, waitFor } from "./driver.mjs";

const VIENTIANE = { lat: "17.9757", lon: "102.6331" };
const MAX_GPS_RETRIES = 3;
const TAP_LOST_MS = 20_000;
// Each device call is bounded, but a step making many of them on a device that stopped answering is not: run
// 46971814179 sat in one step until the job's 12-minute limit, with no evidence. Fail the step itself first.
const STEP_LIMIT_MS = 3 * 60_000;
const steps = [];
let failed = 0;

async function step(name, fn) {
  const t0 = Date.now();
  let timer;
  try {
    await Promise.race([fn(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`did not finish within ${STEP_LIMIT_MS / 60_000} min`)), STEP_LIMIT_MS);
    })]);
    steps.push(`PASS ${name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    failed++;
    steps.push(`FAIL ${name}: ${e.message}`);
    await evidence(name.replace(/\W+/g, "-").toLowerCase(), e.xml ?? (await screen().catch(() => ({}))).xml);
    throw e;
  } finally {
    clearTimeout(timer);
    console.log(steps.at(-1));
  }
}

try {
  await step("launch: the home screen shows the location picker", async () => {
    await adb("shell", "pm", "grant", PKG, "android.permission.ACCESS_FINE_LOCATION");
    await adb("shell", "pm", "grant", PKG, "android.permission.ACCESS_COARSE_LOCATION");
    await adb("shell", "am", "broadcast", "-a", "android.intent.action.CLOSE_SYSTEM_DIALOGS");   // nothing in front of the app
    await adb("shell", "am", "start", "-W", "-n", `${PKG}/.MainActivity`);
    await waitFor({ id: "use-gps" }, 120_000);                     // first start loads the bundle
  });

  await step("GPS → API: the phone's position is suggested as Vientiane Capital", async () => {
    // A fresh AVD may have location switched off; with it off no fix reaches the app (CI run 42063588416).
    await adb("shell", "cmd", "location", "set-location-enabled", "true");
    await adb("emu", "geo", "fix", VIENTIANE.lon, VIENTIANE.lat);
    await new Promise((r) => setTimeout(r, 3000));                 // let the providers take the fix
    await adb("emu", "geo", "fix", VIENTIANE.lon, VIENTIANE.lat);
    await tap({ id: "use-gps" });
    let tappedAt = Date.now();
    const deadline = Date.now() + 90_000;                         // a starved emulator renders slowly
    let retries = 0;
    for (;;) {                                                      // a fresh fix can take a few seconds
      const s = await screen();
      if (await dismissSystemDialog(s.nodes, "#suggestion")) continue;   // the dialog hides the app (run 42070011074)
      const err = s.nodes.find((n) => n.id === "locate-error");
      // Every tap that reaches the app shows #locating until it ends in #locate-error or #suggestion. None of the three
      // means the tap was dropped (run 46971814179: 90 s with none of them and no request to the API).
      const lost = !err && Date.now() - tappedAt > TAP_LOST_MS
        && !s.nodes.some((n) => n.id === "locating" || n.id === "suggestion");
      if (err || lost) {
        // The app gives up on a fix after 20 s and says so; a person taps the button again. A starved emulator can miss
        // that window (run 42097502116), so do what the person does - at most 3 times - and fail only after that.
        const why = err ? `the app reported: ${err.text}` : `the tap did not register within ${TAP_LOST_MS / 1000}s`;
        if (retries === MAX_GPS_RETRIES || Date.now() > deadline) {
          throw Object.assign(new Error(`no position after ${retries} retries; ${why}`), { xml: s.xml });
        }
        retries++;
        notes.push(`tapped #use-gps again: ${why}`);
        await adb("emu", "geo", "fix", VIENTIANE.lon, VIENTIANE.lat);
        await tap({ id: "use-gps" });
        tappedAt = Date.now();
        // The tap clears the old message (POSITION_REQUESTED); wait for that so it is not counted as a new failure.
        for (const until = Date.now() + 15_000; err && Date.now() < until; await new Promise((r) => setTimeout(r, 1000))) {
          if (!(await screen()).nodes.some((n) => n.id === "locate-error")) break;
        }
        continue;
      }
      const box = s.nodes.find((n) => n.id === "suggestion");
      if (box) {
        const text = textWithin(s.nodes, box);
        if (!/ນະຄອນຫຼວງວຽງຈັນ|Vientiane Capital/.test(text)) throw new Error(`unexpected suggestion: ${text}`);
        break;
      }
      if (Date.now() > deadline) throw Object.assign(new Error("no suggestion within 90s"), { xml: s.xml });
      await adb("emu", "geo", "fix", VIENTIANE.lon, VIENTIANE.lat);
      await new Promise((r) => setTimeout(r, 2000));
    }
  });

  await step("accepting the suggestion, then confirming, records the GPS location", async () => {
    await tap({ id: "accept" });                                   // fills province / district / village (a suggestion)
    await scrollIntoView({ id: "confirm" });                       // below the fold since the Maps-link box (WP-0051)
    await tap({ id: "confirm" });                                  // the person confirms (two steps, as on the web)
    // The confirmation renders below the button, at or past the bottom edge on a phone, and uiautomator reports only
    // what is on screen (run 42093087033 saw the heading but not the record below it). Scroll until the record
    // itself is visible - at most 4 swipes - then check it.
    let text = "";
    for (let swipe = 0; ; swipe++) {
      const s = await screen();
      if (await dismissSystemDialog(s.nodes, "#confirmed")) continue;
      // WP-0142: the record shows names and "lat, lon · source" (#confirmed-point) instead of JSON.
      const box = s.nodes.find((n) => n.id === "confirmed-point");
      text = box ? textWithin(s.nodes, box) : "";
      if (text) break;
      if (swipe === 4) throw Object.assign(new Error(`confirmation record not visible after 4 swipes: ${text || "(no #confirmed-point)"}`), { xml: s.xml });
      await adb("shell", "input", "swipe", "540", "1800", "540", "900", "400");
      await new Promise((r) => setTimeout(r, 1500));                 // let the scroll settle on a slow device
    }
    if (!/ຈາກຕຳແໜ່ງໂທລະສັບຂອງທ່ານ|from your phone's location/.test(text)) throw new Error(`confirmed without the GPS point: ${text}`);   // ptsrc_GPS, lo or en
  });

  await step("account screen, signed out, offers sign-in", async () => {
    await tapUntil({ id: "open-account" }, { id: "sign-in" });      // a tap lost behind an ANR dialog is repeated once
  });

  await step("deep link proptech://notifications opens the inbox route behind sign-in", async () => {
    await adb("shell", "am", "start", "-W", "-a", "android.intent.action.VIEW", "-d", "proptech://notifications", PKG);
    await waitFor({ id: "signed-out" });
  });
} catch {
  /* reported below */
}
for (const n of notes) console.log(`NOTE ${n}`);                    // system dialogs waited out (a slow device, or a hang)
console.log(`\n${steps.length - failed}/${steps.length} steps passed${failed ? " — evidence in e2e-android/out" : ""}`);
process.exit(failed ? 1 : 0);
