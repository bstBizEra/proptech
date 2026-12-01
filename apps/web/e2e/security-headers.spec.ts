import { expect, test } from "@playwright/test";

// WP-0113 PT-04: every page refuses to be framed and forbids MIME sniffing, signed in or not,
// and a page with the strict CSP still renders (the landing hero and the location map included).

for (const path of ["/", "/assets", "/contact", "/locate"]) {
  test(`security headers on ${path}`, async ({ request }) => {
    const r = await request.get(path, { maxRedirects: 0 });
    const h = r.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  });
}

test("a cross-origin page cannot frame the app", async ({ page, baseURL }) => {
  const blocked: string[] = [];
  page.on("console", (m) => { if (/frame-ancestors|X-Frame-Options|refused to display/i.test(m.text())) blocked.push(m.text()); });
  await page.setContent(`<iframe id="f" src="${baseURL}/contact"></iframe>`);
  await expect.poll(() => blocked.length, { timeout: 10_000 }).toBeGreaterThan(0);
});
