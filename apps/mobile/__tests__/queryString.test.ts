/* WP-0110: expo-router reads deep links through query-string, patched to load the fixed decode-uri-component. */
/* eslint-disable-next-line @typescript-eslint/no-require-imports -- query-string ships CommonJS without types here. */
const { parse } = require("query-string") as { parse: (query: string) => Record<string, string> };

test("a deep link's query still decodes, Lao text included", () => {
  expect(parse(`returnTo=%2Fassets%2F1&name=${encodeURIComponent("ວຽງຈັນ")}`)).toEqual({ returnTo: "/assets/1", name: "ວຽງຈັນ" });
});

test("a malformed escape is left as it is instead of throwing", () => {
  expect(parse("q=100%&ok=%E0%BA%A7")).toEqual({ q: "100%", ok: "ວ" });
});

test("a long run of broken escapes decodes at once (CVE-2026-118664)", () => {
  const started = Date.now();
  parse(`q=${"%ff".repeat(20000)}`);
  expect(Date.now() - started).toBeLessThan(1000);
});
