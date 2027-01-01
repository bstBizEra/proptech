import { expect, test, type Page } from "@playwright/test";

// WP-0019: requests to be linked to an already-registered asset (FR-AST-02 claim path), end to end —
// real Keycloak, BFF, API, PostGIS, S3 and ClamAV. Desktop only; run in order.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.describe.configure({ mode: "serial" });

const RUN = String(Date.now()).slice(-6);
const LTD = `${RUN} 16 001 0021`;
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PNG = Buffer.from(PNG_B64, "base64");
let asset = { id: "", code: "" };

async function signIn(page: Page, username: string, returnTo = "/") {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`http://localhost:3000${returnTo}`);
}

async function onboardViaBff(page: Page, name: string) {
  await page.evaluate(async (n) => {
    const post = (path: string, body: unknown, method = "POST") =>
      fetch(`/bff/${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    for (const c of await (await fetch("/bff/consents")).json()) if (!c.accepted) await post("consents", { document: c.document, version: c.version });
    await post("profile", { name_lo: n }, "PUT");
  }, name);
}

test("an owner registers a deed that names a co-owner", async ({ page }) => {
  await signIn(page, "noy.test");
  await onboardViaBff(page, "ນາງ ນ້ອຍ ທົດສອບ");
  asset = await page.evaluate(async ({ ltd, png }) => {
    const j = async (r: Response) => { if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); return r.json(); };
    const me = await j(await fetch("/bff/profile"));
    const prov = (await j(await fetch("/api/v1/reference/provinces"))).find((p: { name_en: string }) => p.name_en === "Champasak");
    const dist = (await j(await fetch(`/api/v1/reference/provinces/${prov.id}/districts`))).find((d: { name_en: string }) => d.name_en === "Khong");
    const a = await j(await fetch("/bff/assets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      holder_party_id: me.party_id, my_role: "OWNER", asset_type: "LAND",
      location: { province_id: prov.id, district_id: dist.id, village_missing_reason: "NO_VILLAGE_DATA" },
      title: { ltd_number: ltd, titleholder: { name_lo: "ນາງ ນ້ອຍ ທົດສອບ", share_pct: "50", is_registrant: true },
        others: [{ role: "CO_OWNER", name_lo: "ທ້າວ ສົມໃຈ ທົດສອບ", share_pct: "50" }],
        right_type: "CO_OWNERSHIP", plot_no: "21", deed_area_sqm: "900" } }) }));
    const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
    await j(await fetch(`/bff/documents?subject_type=TITLE&subject_id=${a.title.id}&document_type=LAND_TITLE_DEED&filename=owner-deed.png`,
      { method: "POST", headers: { "Content-Type": "image/png" }, body: bytes }));
    return { id: a.id as string, code: a.asset_code as string };
  }, { ltd: LTD, png: PNG_B64 });
  expect(asset.code).toMatch(/^PT-/);
});

test("the co-owner finds the deed already registered and asks to be linked instead", async ({ page }) => {
  await signIn(page, "somchai.test", "/assets/new");
  await onboardViaBff(page, "ທ້າວ ສົມໃຈ ທົດສອບ");
  await page.reload();
  await page.getByLabel("ບົດບາດຂອງຂ້ອຍ").selectOption({ label: "ເຈົ້າຂອງຮ່ວມ" });
  await page.getByTestId("to-where").click();
  await page.getByLabel("ແຂວງ").selectOption({ label: "ຈຳປາສັກ" });
  await page.getByLabel("ເມືອງ").selectOption({ label: "ໂຂງ" });            // COD-AB Lao name (WP-0041), was "Khong (EN)"
  await expect(page.getByTestId("no-villages")).toBeVisible();
  await page.getByRole("button", { name: "ຢືນຢັນທີ່ຕັ້ງ" }).click();
  await page.getByLabel("ເລກທີໃບຕາດິນ *").fill(LTD);
  await page.getByTestId("person-0").getByLabel("ຊື່ຕາມທີ່ພິມໃນໃບຕາດິນ *").fill("ນາງ ນ້ອຍ ທົດສອບ");
  await page.getByLabel("ເນື້ອທີ່ຕາມໃບຕາດິນ (ມ²) *").fill("900");
  await page.getByTestId("submit-asset").click();
  await expect(page.getByTestId("asset-error")).toContainText("ເລກທີໃບຕາດິນນີ້ໄດ້ລົງທະບຽນໃນ BizProp+ ແລ້ວ");

  await expect(page.getByTestId("request-link")).toHaveCount(0);   // no admin step offered any more (WP-0125)
  // The link-request API stays for requests already open; this suite keeps covering it through the API.
  expect(await page.evaluate(async (ltd) => {
    const me = await (await fetch("/bff/profile")).json();
    return (await fetch("/bff/asset-claims", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ltd_number: ltd, holder_party_id: me.party_id, my_role: "CO_OWNER" }) })).status;
  }, LTD)).toBe(201);
  await page.goto("/assets/requests");
  const item = page.getByTestId(`request-${LTD.replaceAll(" ", "")}`);
  await expect(item.getByTestId("request-status")).toHaveText("ສົ່ງຄຳຂໍແລ້ວ — ລໍຖ້າການກວດສອບ");
  await expect(item).toContainText("ທ້າວ ສົມໃຈ ທົດສອບ — ເຈົ້າຂອງຮ່ວມ");
  await expect(item).not.toContainText(asset.code);                                      // nothing about the asset leaks

  const docs = item.getByTestId(`req-docs-${LTD.replaceAll(" ", "")}`);
  await docs.getByLabel("ປະເພດເອກະສານ").selectOption({ label: "ບັດປະຈຳຕົວ, ໜັງສືຜ່ານແດນ ຫຼື ສຳມະໂນຄົວ" });
  await docs.getByLabel("ໄຟລ໌ (PDF, JPEG ຫຼື PNG, ບໍ່ເກີນ 10 MB)").setInputFiles({ name: "somchai-id.png", mimeType: "image/png", buffer: PNG });
  await docs.getByRole("button", { name: "ອັບໂຫຼດ" }).click();
  await expect(docs.getByTestId("doc-somchai-id.png").getByTestId("scan-status")).toHaveText("ກວດແລ້ວ — ປອດໄພ");

  await page.goto(`/assets/${asset.id}`);
  await expect(page.getByTestId("asset-not-found")).toBeVisible();                     // REQUESTED grants no access
});

test("the owner does not see the pending request", async ({ page }) => {
  await signIn(page, "noy.test", `/assets/${asset.id}`);
  await expect(page.getByTestId("relationships")).toContainText("ນາງ ນ້ອຍ ທົດສອບ");
  await expect(page.getByTestId("relationships")).not.toContainText("ສົມໃຈ");
});

test("the reviewer compares both parties' documents and links the co-owner", async ({ page }) => {
  await signIn(page, "admin.test", "/admin/assets");
  const item = page.getByTestId(`request-${asset.code}`);
  await expect(item.getByTestId("claim-origin")).toHaveText("ຄຳຂໍຕໍ່ຊັບສິນທີ່ມີຢູ່ແລ້ວ");
  await expect(item).toContainText("ທ້າວ ສົມໃຈ ທົດສອບ — ເຈົ້າຂອງຮ່ວມ");
  await item.getByRole("button", { name: "ກວດສອບ" }).click();
  await expect(item.locator('[data-testid^="deed-review-"]')).toContainText("ເຈົ້າຂອງຮ່ວມ: ທ້າວ ສົມໃຈ ທົດສອບ (50%)");  // named on the deed

  const decision = item.getByTestId(`claim-decision-${asset.code}`);
  const verify = decision.getByRole("button", { name: "ຢືນຢັນ" });
  await decision.getByLabel("ເຫດຜົນ *").fill("Requester's ID matches the co-owner printed on the owner's deed");
  await expect(verify).toBeDisabled();
  await decision.getByTestId("case-doc-somchai-id.png").getByRole("checkbox").check();
  await decision.getByTestId("case-doc-owner-deed.png").getByRole("checkbox").check();
  await verify.click();
  await expect(page.getByTestId("admin-message")).toHaveText("ບັນທຶກການຕັດສິນແລ້ວ.");
  await expect(item).toHaveCount(0);
});

test("the co-owner is told in the inbox, and the notice opens the asset (WP-0025)", async ({ page }) => {
  await signIn(page, "somchai.test", "/notifications");
  // Other specs decide for the same accounts in parallel: find this run's notice by where it leads, not by position.
  const notice = page.locator(`[data-href="/assets/${asset.id}"]`);
  await expect(notice).toHaveAttribute("data-testid", "notification-ASSET_REQUEST_DECIDED-VERIFIED");
  await expect(notice).toHaveAttribute("data-read", "false");
  await expect(notice).toContainText("ຄຳຂໍເຊື່ອມໂຍງກັບໃບຕາດິນຂອງທ່ານໄດ້ຮັບການຍອມຮັບແລ້ວ.");
  await expect(page.getByTestId("unread-count")).toBeVisible();
  await notice.click();
  await page.waitForURL(`**/assets/${asset.id}`);                                      // a granted request opens its asset
  await page.goto("/notifications");
  await expect(notice).toHaveAttribute("data-read", "true");
});

test("the owner is told someone was linked to their asset, never about the request itself", async ({ page }) => {
  await signIn(page, "noy.test", "/notifications");
  const notice = page.locator(`[data-href="/assets/${asset.id}"]`);
  await expect(notice).toHaveAttribute("data-testid", "notification-ASSET_PARTY_ADDED-VERIFIED");
  await expect(notice).toContainText("ມີຜູ້ກ່ຽວຂ້ອງໃໝ່ໄດ້ຮັບການກວດສອບໃນຊັບສິນໜຶ່ງຂອງທ່ານ.");
  await expect(page.getByTestId("notifications")).not.toContainText("ຄຳຂໍເຊື່ອມໂຍງ");
  await notice.click();
  await page.waitForURL(`**/assets/${asset.id}`);
});

test("the co-owner is now linked and both parties see each other", async ({ browser }) => {
  const som = await (await browser.newContext()).newPage();
  await signIn(som, "somchai.test", "/assets/requests");
  const item = som.getByTestId(`request-${LTD.replaceAll(" ", "")}`);
  await expect(item.getByTestId("request-status")).toHaveText("ເຊື່ອມໂຍງແລ້ວ");
  await item.getByTestId("open-asset").click();
  await som.waitForURL(`**/assets/${asset.id}`);
  await expect(som.getByTestId("relationships")).toContainText("ທ້າວ ສົມໃຈ ທົດສອບ — ເຈົ້າຂອງຮ່ວມ, ກວດສອບແລ້ວ");
  await expect(som.getByTestId("relationships")).toContainText("ນາງ ນ້ອຍ ທົດສອບ — ເຈົ້າຂອງ");
});
