/**
 * A minimal Android UI driver over adb + uiautomator (WP-0027): no third-party test framework.
 * React Native exposes `testID` as the accessibility view id, which uiautomator reports as
 * `resource-id`, so screens are found by the same testIDs the jest screen tests use.
 */
import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";

const run = promisify(execFile);
export const PKG = process.env.APP_ID ?? "la.bst.proptech.dev";
export const OUT = process.env.E2E_OUT ?? "e2e-android/out";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Every device call is bounded: a uiautomator dump or `am start -W` on a struggling emulator can block
// forever, and an unbounded call outlives the job (CI run 40841899230 timed out with no evidence).
const bound = () => ({ timeout: Number(process.env.ADB_TIMEOUT_MS ?? 45_000), killSignal: "SIGKILL" });
const bin = () => process.env.ADB_BIN ?? "adb";

export async function adb(...args) {
  try {
    const { stdout } = await run(bin(), args, { maxBuffer: 32 * 1024 * 1024, encoding: "utf8", ...bound() });
    return stdout;
  } catch (e) {
    if (e.killed) throw new Error(`adb ${args.join(" ")} did not answer within ${bound().timeout / 1000}s`);
    throw e;
  }
}

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Every node of the current screen: resource-id, text, content-desc and centre point. */
export async function screen() {
  const xml = await adb("exec-out", "uiautomator", "dump", "/dev/tty");
  return { xml, nodes: parse(xml) };
}

export function parse(xml) {
  const nodes = [];
  for (const m of xml.matchAll(/<node ([^>]*?)\/?>/g)) {
    // uiautomator quotes a value with ' when it contains " (a JSON record: CI run 42103714853), so accept either.
    const attr = (k) => { const v = m[1].match(new RegExp(`(?:^|\\s)${k}=(?:"([^"]*)"|'([^']*)')`)); return decode(v?.[1] ?? v?.[2] ?? ""); };
    const b = attr("bounds").match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!b) continue;
    const [x1, y1, x2, y2] = b.slice(1).map(Number);
    nodes.push({ id: attr("resource-id"), text: attr("text"), desc: attr("content-desc"), x1, y1, x2, y2,
      cx: Math.round((x1 + x2) / 2), cy: Math.round((y1 + y2) / 2) });
  }
  return nodes;
}

export const matches = (n, sel) => (sel.id ? n.id === sel.id || n.id.endsWith(`:id/${sel.id}`) : true)
  && (sel.text ? (sel.text instanceof RegExp ? sel.text.test(n.text) || sel.text.test(n.desc) : n.text === sel.text) : true);
const show = (sel) => (sel.id ? `#${sel.id}` : "") + (sel.text ? ` "${sel.text}"` : "");

/** Text of a node and of every node drawn inside it (a React Native view's children). */
export const textWithin = (nodes, box) =>
  nodes.filter((n) => n.x1 >= box.x1 && n.y1 >= box.y1 && n.x2 <= box.x2 && n.y2 <= box.y2).map((n) => n.text || n.desc).join(" ");

/**
 * Android's "… isn't responding" dialog, if it is in front: its title and the "Wait" button. A cold, software-
 * rendered CI emulator can starve System UI, and the dialog then covers the app (CI run 42055639379: the dump held
 * only "System UI isn't responding"). "Wait" keeps every process alive; "Close app" would kill it.
 */
export function systemDialog(nodes) {
  const wait = nodes.find((n) => n.id === "android:id/aerr_wait");
  if (!wait) return null;
  return { title: nodes.find((n) => n.id === "android:id/alertTitle")?.text ?? "", wait };
}

/** Every system dialog the driver had to wait out, so a hang is reported, never hidden. */
export const notes = [];
// A starved CI emulator raises "System UI / Process system isn't responding" repeatedly (CI run 42070011074:
// three in one step, one more after the GPS tap). Bounded; each one is reported.
const MAX_DISMISSALS = 12;

/** If Android's not-responding dialog is in front, tap Wait (never Close app) and say so. True if it tapped. */
export async function dismissSystemDialog(nodes, lookingFor) {
  const dialog = systemDialog(nodes);
  if (!dialog || notes.length >= MAX_DISMISSALS) return false;
  notes.push(`waited out "${dialog.title}" while looking for ${lookingFor}`);
  await adb("shell", "input", "tap", String(dialog.wait.cx), String(dialog.wait.cy));
  return true;
}

export async function waitFor(sel, timeoutMs = 30_000) {
  const until = Date.now() + timeoutMs;
  let last;
  while (Date.now() < until) {
    try {
      last = await screen();
      const hit = last.nodes.find((n) => matches(n, sel));
      if (hit) return { node: hit, nodes: last.nodes };
      if (await dismissSystemDialog(last.nodes, show(sel))) continue;
    } catch { /* uiautomator can fail while the screen is changing; try again */ }
    await sleep(1000);
  }
  throw Object.assign(new Error(`not on screen within ${timeoutMs / 1000}s: ${show(sel)}`), { xml: last?.xml });
}

/**
 * Swipe the screen up until `sel` is on screen, at most `maxSwipes` times, as a person scrolls to a button below
 * the fold (WP-0051: the location form grew a Google Maps link box, so Confirm sits past a phone's bottom edge).
 * Returns quietly when it is still missing; the following tap() reports it with the screen as evidence.
 */
export async function scrollIntoView(sel, maxSwipes = 4) {
  for (let swipe = 0; ; ) {
    const s = await screen().catch(() => null);
    if (s?.nodes.some((n) => matches(n, sel))) return;
    if (s && await dismissSystemDialog(s.nodes, show(sel))) continue;
    if (swipe++ >= maxSwipes) return;
    await adb("shell", "input", "swipe", "540", "1800", "540", "900", "400");
    await sleep(1500);                                              // let the scroll settle on a slow device
  }
}

export async function tap(sel, timeoutMs) {
  const { node } = await waitFor(sel, timeoutMs);
  await adb("shell", "input", "tap", String(node.cx), String(node.cy));
  return node;
}

/**
 * Tap `sel` and wait for `expected` to appear. On a starved emulator a tap can land while Android's "not
 * responding" dialog has focus and be lost (run 42173897172: #open-account tapped, the screen never changed).
 * If `expected` does not appear and `sel` is still on screen, tap once more - as a person would - and wait again.
 * A second miss fails; the retry is noted so a pass that needed it is visible.
 */
export async function tapUntil(sel, expected, timeoutMs = 30_000) {
  await tap(sel, timeoutMs);
  try {
    return await waitFor(expected, timeoutMs);
  } catch (first) {
    const still = (await screen().catch(() => null))?.nodes.find((n) => matches(n, sel));
    if (!still) throw first;
    notes.push(`tapped ${show(sel)} again: ${show(expected)} did not appear after the first tap`);
    await adb("shell", "input", "tap", String(still.cx), String(still.cy));
    return waitFor(expected, timeoutMs);
  }
}

/** Evidence on failure: screenshot, view hierarchy and the app's log, for the job log and artifacts. */
export async function evidence(name, xml) {
  mkdirSync(OUT, { recursive: true });
  try { writeFileSync(`${OUT}/${name}.png`, (await run(bin(), ["exec-out", "screencap", "-p"], { encoding: "buffer", maxBuffer: 64 * 1024 * 1024, ...bound() })).stdout); } catch { /* best effort */ }
  if (xml) writeFileSync(`${OUT}/${name}.xml`, xml);
  try { writeFileSync(`${OUT}/${name}.logcat.txt`, await adb("logcat", "-d", "-t", "400")); } catch { /* best effort */ }
  // The app's own log lines (the last 400 system lines rarely contain them) and the location service state.
  try {
    const pid = (await adb("shell", "pidof", PKG)).trim();
    if (pid) writeFileSync(`${OUT}/${name}.app-logcat.txt`, await adb("logcat", "-d", `--pid=${pid}`));
  } catch { /* best effort */ }
  // Whether location is on, then the full service dump (run 42097502116's dump matched none of the CI filter's words).
  let location = "";
  try { location += `is-location-enabled: ${(await adb("shell", "cmd", "location", "is-location-enabled")).trim()}\n`; } catch (e) { location += `is-location-enabled: (failed: ${e.message})\n`; }
  try { location += await adb("shell", "dumpsys", "location"); } catch (e) { location += `dumpsys location failed: ${e.message}\n`; }
  writeFileSync(`${OUT}/${name}.location.txt`, location);
}
