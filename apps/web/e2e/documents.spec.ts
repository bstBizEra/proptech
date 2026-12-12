import { expect, test, type Page } from "@playwright/test";

// WP-0016: evidence upload (FR-DOC-01..03) end to end — real Keycloak, BFF, API, PostgreSQL,
// S3-compatible storage and ClamAV. Desktop only; one journey, run in order.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.describe.configure({ mode: "serial" });

const REG = `DOC-${Date.now()}`;
let orgUrl = "";
let orgId = "";
let ercId = "";

// A real 1×1 PNG and a minimal PDF; the EICAR test string is assembled at runtime.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const PDF = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n");
const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$" + "EICAR-STANDARD-ANTIVIRUS-" + "TEST-FILE!$H+H*";
// Inside a PDF stream so it passes the type check and reaches the scanner (ClamAV parses PDFs).
const INFECTED_PDF = Buffer.from(`%PDF-1.4\n1 0 obj << /Length 68 >>\nstream\n${EICAR}\nendstream\nendobj\n%%EOF\n`);

async function signIn(page: Page, username: string, returnTo = "/") {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`http://localhost:3000${returnTo}`);
}

async function uploadTo(page: Page, panel: string, type: string, file: { name: string; mimeType: string; buffer: Buffer }) {
  const box = page.getByTestId(panel);
  await box.getByLabel("ປະເພດເອກະສານ").selectOption({ label: type });
  await box.getByLabel("ໄຟລ໌ (PDF, JPEG ຫຼື PNG, ບໍ່ເກີນ 10 MB)").setInputFiles(file);
  await box.getByRole("button", { name: "ອັບໂຫຼດ" }).click();
  return box.getByTestId(`${panel}-message`);
}

/** Accepts the terms and saves a name, so this file does not rely on another spec onboarding noy.test first (WP-0136). */
async function onboardViaBff(page: Page, name: string) {
  await page.evaluate(async (n) => {
    const post = (path: string, body: unknown, method = "POST") =>
      fetch(`/bff/${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    for (const c of await (await fetch("/bff/consents")).json()) if (!c.accepted) await post("consents", { document: c.document, version: c.version });
    await post("profile", { name_lo: n }, "PUT");
  }, name);
}

/** Same-origin fetch from inside the page (the BFF refuses cross-origin writes). */
const bffPost = (page: Page, path: string) =>
  page.evaluate(async (p) => (await fetch(`/bff/${p}`, { method: "POST" })).status, path);

test("a claimant uploads company and role evidence; unsafe files are refused", async ({ page, context }) => {
  await signIn(page, "noy.test", "/organizations");
  await onboardViaBff(page, "ນາງ ນ້ອຍ ທົດສອບ");
  await page.reload();
  await page.getByLabel("ຊື່ທາງການ (ລາວ) *").fill("ບໍລິສັດ ເອກະສານ ທົດສອບ ຈຳກັດ");
  await page.getByLabel("ເລກທີທະບຽນວິສາຫະກິດ *").fill(REG);
  await page.getByRole("button", { name: "ລົງທະບຽນບໍລິສັດ" }).click();
  await page.waitForURL(/\/organizations\/[0-9a-f-]{36}$/);
  orgUrl = page.url();
  orgId = orgUrl.split("/").pop()!;

  await expect(await uploadTo(page, "org-docs", "ໃບທະບຽນວິສາຫະກິດ", { name: "erc-scan.png", mimeType: "image/png", buffer: PNG }))
    .toHaveText("ອັບໂຫຼດແລ້ວ");
  const erc = page.getByTestId("org-docs").getByTestId("doc-erc-scan.png");
  await expect(erc.getByTestId("scan-status")).toHaveText("ກວດແລ້ວ — ປອດໄພ");          // scanned by ClamAV at upload

  await expect(await uploadTo(page, "role-docs", "ໜັງສືມອບສິດ / ມະຕິກອງປະຊຸມ",
    { name: "authorization.pdf", mimeType: "application/pdf", buffer: PDF })).toHaveText("ອັບໂຫຼດແລ້ວ");

  // A web page renamed to .pdf, and a PDF carrying the EICAR test file: both refused.
  await expect(await uploadTo(page, "org-docs", "ເອກະສານປະກອບອື່ນ",
    { name: "invoice.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html><script>alert(1)</script></html>") }))
    .toContainText("ຮັບສະເພາະໄຟລ໌ PDF, JPEG ຫຼື PNG");
  await expect(await uploadTo(page, "org-docs", "ເອກະສານປະກອບອື່ນ",
    { name: "eicar.pdf", mimeType: "application/pdf", buffer: INFECTED_PDF })).toContainText("ໄຟລ໌ບໍ່ຜ່ານການກວດຄວາມປອດໄພ");
  // The web page never became a record; the infected file is listed as rejected, with no way to open it.
  await expect(page.getByTestId("org-docs").getByRole("listitem")).toHaveCount(2);
  const rejected = page.getByTestId("org-docs").getByTestId("doc-eicar.pdf");
  await expect(rejected.getByTestId("scan-status")).toHaveText("ຖືກປະຕິເສດໂດຍການກວດຄວາມປອດໄພ");
  await expect(rejected.getByRole("button", { name: "ເປີດ" })).toHaveCount(0);

  // Open: a new tab on a 60-second signed URL to the private bucket.
  const [tab] = await Promise.all([context.waitForEvent("page"), erc.getByRole("button", { name: "ເປີດ" }).click()]);
  await tab.waitForURL(/X-Amz-Expires=60/);
  const signed = tab.url();
  expect(new URL(signed).pathname).toMatch(/^\/proptech-evidence\/t01\/enterprise_registration_certificate\/[0-9a-f-]{36}$/);
  const got = await page.request.get(signed);
  expect(got.status()).toBe(200);
  expect(got.headers()["content-type"]).toBe("image/png");
  expect(Buffer.from(await got.body()).equals(PNG)).toBe(true);
  expect((await page.request.get(signed.split("?")[0]!)).status()).toBe(403);   // no signature, no access

  const docs = await page.request.get(`/bff/documents?subject_type=PARTY&subject_id=${orgId}`);
  ercId = (await docs.json()).find((d: { original_filename: string }) => d.original_filename === "erc-scan.png").id;
});

test("someone outside the company cannot open its documents", async ({ page }) => {
  expect(ercId).not.toBe("");
  await signIn(page, "somchai.test");
  expect(await bffPost(page, `documents/${ercId}/url`)).toBe(404);
  expect((await page.request.get(`/bff/documents?subject_type=PARTY&subject_id=${orgId}`)).status()).toBe(404);
});

test("an admin reviews the case file and decides by citing stored documents", async ({ page, context }) => {
  await signIn(page, "admin.test", "/admin/verification");
  const item = page.getByTestId("queue-mandates").locator("li", { hasText: REG });
  await item.getByRole("button", { name: "ກວດສອບ" }).click();
  const erc = item.getByTestId("case-doc-erc-scan.png");
  const letter = item.getByTestId("case-doc-authorization.pdf");
  await expect(erc).toContainText("ກວດແລ້ວ — ປອດໄພ");
  await expect(letter).toContainText("ນາງ ນ້ອຍ ທົດສອບ");

  const [tab] = await Promise.all([context.waitForEvent("page"), erc.getByRole("button", { name: "ເປີດ" }).click()]);
  await tab.waitForURL(/X-Amz-Signature=/);
  await tab.close();

  const verify = item.getByRole("button", { name: "ຢືນຢັນ" });
  await item.getByLabel("ເຫດຜົນ *").fill("Authorization letter matches the ERC");
  await expect(verify).toBeDisabled();                                // no evidence yet
  await erc.getByRole("checkbox").check();
  await letter.getByRole("checkbox").check();
  await expect(verify).toBeEnabled();                                 // citing replaces the free-text reference
  await verify.click();
  await expect(page.getByTestId("admin-message")).toHaveText("ບັນທຶກການຕັດສິນແລ້ວ.");
  await expect(item).toHaveCount(0);

  const org = page.getByTestId("queue-organizations").locator("li", { hasText: REG });
  await org.getByRole("button", { name: "ກວດສອບ" }).click();
  await org.getByTestId("case-doc-erc-scan.png").getByRole("checkbox").check();
  await expect(org.getByTestId("case-doc-authorization.pdf")).toBeVisible();   // mandate evidence is in the company's case
  await org.getByLabel("ການກວດສອບ", { exact: true }).selectOption({ label: "ກວດສອບຕົວຕົນແລ້ວ" });
  await org.getByLabel("ເຫດຜົນ *").fill("ERC matches the enterprise register");
  await org.getByRole("button", { name: "ກຳນົດລະດັບ" }).click();
  await org.getByRole("button", { name: "ແມ່ນ, ບັນທຶກ" }).click(); // WP-0116 confirm step
  await expect(page.getByTestId("admin-message")).toHaveText("ບັນທຶກການຕັດສິນແລ້ວ.");
});

test("the owner sees the outcome", async ({ page }) => {
  await signIn(page, "noy.test", new URL(orgUrl).pathname);
  await expect(page.getByTestId("org-level")).toHaveText("ກວດສອບຕົວຕົນແລ້ວ");
  await expect(page.getByTestId("org-mandate")).toContainText("ກວດສອບແລ້ວ");
});
