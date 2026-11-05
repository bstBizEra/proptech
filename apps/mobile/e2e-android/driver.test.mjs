// node --test e2e-android/driver.test.mjs — the parser and matcher, without a device.
import assert from "node:assert/strict";
import test from "node:test";

import { adb, dismissSystemDialog, matches, notes, parse, systemDialog, textWithin, waitFor } from "./driver.mjs";

const XML = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
<node index="0" text="" resource-id="" class="android.widget.FrameLayout" content-desc="" bounds="[0,0][1080,2400]">
<node index="1" text="" resource-id="suggestion" class="android.view.ViewGroup" content-desc="" bounds="[48,1500][1032,1900]">
<node index="0" text="ນະຄອນຫຼວງວຽງຈັນ › ໄຊເສດຖາ" resource-id="" class="android.widget.TextView" bounds="[64,1560][1016,1620]" />
<node index="1" text="ຍອມຮັບ &amp; ຢືນຢັນ" resource-id="accept" class="android.widget.Button" bounds="[64,1700][500,1800]" />
</node>
<node index="2" text="" resource-id="la.bst.proptech.dev:id/action_bar_root" content-desc="Switch language" bounds="[900,40][1060,120]" />
</node></hierarchy>
UI hierchary dumped to: /dev/tty`;

test("parses ids, text, entities and centre points", () => {
  const nodes = parse(XML);
  const accept = nodes.find((n) => n.id === "accept");
  assert.deepEqual([accept.text, accept.cx, accept.cy], ["ຍອມຮັບ & ຢືນຢັນ", 282, 1750]);
  assert.equal(nodes.length, 5);
});

test("matches by testID, by namespaced id, and by text or description", () => {
  const nodes = parse(XML);
  assert.ok(nodes.some((n) => matches(n, { id: "suggestion" })));
  assert.ok(nodes.some((n) => matches(n, { id: "action_bar_root" })));
  assert.ok(nodes.some((n) => matches(n, { text: /Switch language/ })));
  assert.ok(!nodes.some((n) => matches(n, { id: "sugg" })));                          // no partial ids
});

test("collects the text drawn inside a view", () => {
  const nodes = parse(XML);
  const box = nodes.find((n) => n.id === "suggestion");
  assert.match(textWithin(nodes, box), /ນະຄອນຫຼວງວຽງຈັນ/);
  assert.doesNotMatch(textWithin(nodes, box), /Switch language/);
});

test("a device call that never answers is killed, not waited on", async () => {
  process.env.ADB_BIN = "sleep";                        // `sleep 30` stands in for a hung uiautomator dump
  process.env.ADB_TIMEOUT_MS = "300";
  const t0 = Date.now();
  try {
    await assert.rejects(adb("30"), /did not answer within 0.3s/);
    assert.ok(Date.now() - t0 < 5000);
  } finally {
    delete process.env.ADB_BIN;
    delete process.env.ADB_TIMEOUT_MS;
  }
});

// The dialog the CI emulator showed in run 42055639379 (structure and ids as dumped).
const ANR = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
<node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="android" content-desc="" bounds="[28,975][1052,1489]">
<node index="0" text="" resource-id="android:id/content" class="android.widget.FrameLayout" package="android" bounds="[28,975][1052,1489]">
<node index="0" text="System UI isn't responding" resource-id="android:id/alertTitle" class="android.widget.TextView" package="android" bounds="[94,1041][986,1110]" />
<node index="1" text="Close app" resource-id="android:id/aerr_close" class="android.widget.Button" package="android" bounds="[94,1176][986,1308]" />
<node index="2" text="Wait" resource-id="android:id/aerr_wait" class="android.widget.Button" package="android" bounds="[94,1308][986,1440]" />
</node></node></hierarchy>`;

test("recognises Android's not-responding dialog and its Wait button (never Close app)", () => {
  const dialog = systemDialog(parse(ANR));
  assert.equal(dialog.title, "System UI isn't responding");
  assert.equal(dialog.wait.text, "Wait");
  assert.deepEqual([dialog.wait.cx, dialog.wait.cy], [540, 1374]);
  assert.equal(systemDialog(parse(XML)), null);                                         // the app's own screen
});

test("waitFor taps Wait on the dialog, records it, and then finds the app", async () => {
  // A fake adb: the first dump shows the dialog, later dumps show the app; taps are recorded.
  const { writeFileSync, mkdtempSync, chmodSync, readFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const dir = mkdtempSync(`${tmpdir()}/fake-adb-`);
  writeFileSync(`${dir}/anr.xml`, ANR); writeFileSync(`${dir}/app.xml`, XML);
  writeFileSync(`${dir}/adb`, `#!/bin/sh
case "$*" in
  *"uiautomator dump"*) n=$(cat "${dir}/n" 2>/dev/null || echo 0); echo $((n+1)) > "${dir}/n";
                        if [ "$n" -eq 0 ]; then cat "${dir}/anr.xml"; else cat "${dir}/app.xml"; fi ;;
  *"input tap"*) echo "$*" >> "${dir}/taps" ;;
esac
`);
  chmodSync(`${dir}/adb`, 0o755);
  process.env.ADB_BIN = `${dir}/adb`;
  try {
    const { node } = await waitFor({ id: "accept" }, 10_000);
    assert.equal(node.text, "ຍອມຮັບ & ຢືນຢັນ");
    assert.equal(readFileSync(`${dir}/taps`, "utf8").trim(), "shell input tap 540 1374");   // Wait, not Close app
    assert.deepEqual(notes, [`waited out "System UI isn't responding" while looking for #accept`]);
  } finally {
    delete process.env.ADB_BIN;
    notes.length = 0;
  }
});

test("dismissSystemDialog: no dialog means no tap; a dialog is waited out and noted; the cap holds", async () => {
  process.env.ADB_BIN = "false";                                   // any adb call would fail loudly
  try {
    assert.equal(await dismissSystemDialog(parse(XML), "#suggestion"), false);
    assert.deepEqual(notes, []);
    process.env.ADB_BIN = "true";                                  // a tap that succeeds
    assert.equal(await dismissSystemDialog(parse(ANR), "#suggestion"), true);
    assert.deepEqual(notes, [`waited out "System UI isn't responding" while looking for #suggestion`]);
    while (notes.length < 12) notes.push("earlier");
    assert.equal(await dismissSystemDialog(parse(ANR), "#suggestion"), false);   // bounded: a real hang still fails
  } finally {
    delete process.env.ADB_BIN;
    notes.length = 0;
  }
});

test("reads a value uiautomator wrote in single quotes because it holds double quotes (CI run 42103714853)", () => {
  const xml = `<node index="0" text="" resource-id="confirmed" bounds="[42,2032][1038,2358]">`
    + `<node index="0" text="✓ ຢືນຢັນທີ່ຕັ້ງແລ້ວ" resource-id="" bounds="[68,2058][1012,2109]" />`
    + `<node index="1" text='{"village_id":null,"point_source":"GPS"}' resource-id="" content-desc="" bounds="[68,2119][1012,2331]" /></node>`;
  const nodes = parse(xml);
  assert.equal(nodes[2].text, '{"village_id":null,"point_source":"GPS"}');
  const box = nodes.find((n) => n.id === "confirmed");
  assert.match(textWithin(nodes, box), /"point_source":"GPS"/);
  assert.equal(parse(`<node text="a" content-desc="b" bounds="[0,0][1,1]" />`)[0].desc, "b");   // no cross-attribute match
});
