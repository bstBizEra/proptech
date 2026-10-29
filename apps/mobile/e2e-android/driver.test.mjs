// node --test e2e-android/driver.test.mjs — the parser and matcher, without a device.
import assert from "node:assert/strict";
import test from "node:test";

import { adb, matches, parse, textWithin } from "./driver.mjs";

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
