import { expect, test, type Page } from "@playwright/test";

// WP-0017: asset registration with a Lao land title deed (FR-AST-01..04, FR-TTL-01..07), end to end
// against real Keycloak, BFF, API, PostGIS, S3 storage and ClamAV. Desktop only; run in order.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.describe.configure({ mode: "serial" });

// Unique per run (deed numbers are globally unique). Province digits 16 = Champasak.
const RECORD = String(Date.now()).slice(-6);
const LTD = `${RECORD} 16 001 0001`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
let assetUrl = "";

async function signIn(page: Page, username: string, returnTo = "/") {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`http://localhost:3000${returnTo}`);
}

async function onboard(page: Page, nameLo: string) {
  await page.goto("/profile");
  for (const doc of ["TERMS", "PRIVACY"]) {
    const box = page.getByTestId(`consent-${doc}`);
    await expect(box).toBeVisible();
    if (!(await box.isChecked())) await box.check();
    await expect(box).toBeChecked();
  }
  await page.getByLabel("ຊື່ ແລະ ນາມສະກຸນ (ລາວ) *").fill(nameLo);
  await page.getByRole("button", { name: "ບັນທຶກ" }).click();
  await expect(page.getByTestId("profile-message")).toHaveText("ບັນທຶກແລ້ວ");
}

async function pickChampasakKhong(page: Page) {
  await page.getByTestId("to-where").click();                                // WP-0155: step 1 → step 2
  await page.getByLabel("ແຂວງ").selectOption({ label: "ຈຳປາສັກ" });
  await page.getByLabel("ເມືອງ").selectOption({ label: "ໂຂງ" });            // COD-AB Lao name (WP-0041), was "Khong (EN)"
  await expect(page.getByTestId("no-villages")).toBeVisible();
  await page.getByRole("button", { name: "ຢືນຢັນທີ່ຕັ້ງ" }).click();
  await expect(page.getByTestId("location-summary")).toBeVisible();          // confirming opens step 3
}

async function fillDeed(page: Page, ltd: string, holder: string) {
  await page.getByLabel("ເລກທີໃບຕາດິນ *").fill(ltd);
  await page.getByLabel("ບາໂຄດ").fill(`LA-E2E-${RECORD}`);
  await page.getByLabel("ເລກທີອອກ").fill(`${RECORD}/2015`);
  await page.getByLabel("ວັນທີອອກ").fill("01/03/2015");
  await page.getByTestId("person-0").getByLabel("ຊື່ຕາມທີ່ພິມໃນໃບຕາດິນ *").fill(holder);
  await page.getByRole("button", { name: "ເພີ່ມຄູ່ສົມລົດ ຫຼື ເຈົ້າຂອງຮ່ວມ" }).click();
  await page.getByTestId("person-1").getByLabel("ຊື່ຕາມທີ່ພິມໃນໃບຕາດິນ").fill("ທ້າວ ສາມີ ທົດສອບ");
  await expect(page.getByTestId("person-1").getByLabel("ສ່ວນແບ່ງ (%)")).toHaveCount(0);   // a spouse has no share field
  await page.getByLabel("ໄດ້ມາໂດຍ").selectOption({ label: "ຊື້" });
  await page.getByLabel("ເລກຕອນດິນ").fill("45");
  await page.getByLabel("ເນື້ອທີ່ຕາມໃບຕາດິນ (ມ²) *").fill("600.5");
}

test("an owner registers land with its deed and attaches the deed image", async ({ page }) => {
  await signIn(page, "noy.test");
  await onboard(page, "ນາງ ນ້ອຍ ທົດສອບ");
  await page.getByTestId("assets-link").click();
  await page.getByTestId("register-asset").click();
  await page.waitForURL("**/assets/new");

  await page.getByLabel("ຊື່ເອີ້ນຊັບສິນນີ້ (ບໍ່ບັງຄັບ)").fill(`ດິນສວນ ${RECORD}`);
  const submit = page.getByTestId("submit-asset");
  await expect(page.getByTestId("register-steps").locator("[aria-current=step]")).toContainText("1.");
  await expect(submit).toBeHidden();                                  // WP-0155: step 1 asks only who and what
  await pickChampasakKhong(page);
  await expect(page.getByTestId("register-steps").locator("[aria-current=step]")).toContainText("3.");
  await expect(submit).toBeDisabled();                                // no deed yet
  await page.getByTestId("back-to-where").click();                    // going back keeps what was entered
  await expect(page.getByTestId("location-ready")).toBeVisible();
  await page.getByTestId("to-deed").click();
  await fillDeed(page, LTD, "ນາງ ນ້ອຍ ທົດສອບ");
  await expect(submit).toBeEnabled();
  await submit.click();

  await page.waitForURL(/\/assets\/[0-9a-f-]{36}$/);
  assetUrl = page.url();
  await expect(page.getByTestId("deed-ltd")).toHaveText(LTD);
  await expect(page.getByTestId("deed-area")).toHaveText("600.5 m²");
  await expect(page.getByTestId("deed-parties")).toContainText("ຜູ້ຖືໃບຕາດິນ: ນາງ ນ້ອຍ ທົດສອບ");
  await expect(page.getByTestId("deed-parties")).toContainText("ຄູ່ສົມລົດ: ທ້າວ ສາມີ ທົດສອບ");
  await expect(page.getByTestId("relationships")).toContainText("ເຈົ້າຂອງ, ແຈ້ງດ້ວຍຕົນເອງ — ຍັງບໍ່ໄດ້ກວດສອບ");   // FR-AST-03
  await expect(page.getByTestId("verification-none")).toContainText("ຍັງບໍ່ມີໃຜກວດ");                     // FR-TTL-07, WP-0131
  await expect(page.getByTestId("deed-warning")).toHaveCount(0);
  // WP-0062 slice 1: the location card; Khong has no village data and the location came from the lists only.
  await expect(page.getByTestId("asset-address")).toHaveText("ບ້ານບໍ່ມີໃນລາຍການ, ໂຂງ, ຈຳປາສັກ");
  await expect(page.getByTestId("asset-no-point")).toBeVisible();
  await expect(page.getByTestId("asset-point")).toHaveCount(0);

  // WP-0151: the checklist says what is left; the deed is in, no file, no map point, no site facts, no valuation.
  await expect(page.getByTestId("asset-next")).toContainText("1 / 5");
  await expect(page.getByTestId("next-deed")).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("next-deedPhoto")).toHaveAttribute("data-done", "false");
  const docs = page.getByTestId("deed-docs");
  await docs.getByLabel("ໄຟລ໌ (PDF, JPEG ຫຼື PNG, ບໍ່ເກີນ 10 MB)").setInputFiles({ name: "deed-front.png", mimeType: "image/png", buffer: PNG });
  await docs.getByRole("button", { name: "ອັບໂຫຼດ" }).click();
  await expect(docs.getByTestId("doc-deed-front.png").getByTestId("scan-status")).toHaveText("ກວດແລ້ວ — ປອດໄພ");
  await expect(page.getByTestId("next-deedPhoto")).toHaveAttribute("data-done", "true");   // ticked without a reload

  await page.goto("/assets");
  await expect(page.getByTestId("asset-list")).toContainText(`ດິນສວນ ${RECORD}`);
});

test("a correction is saved while nothing is verified yet", async ({ page }) => {
  await signIn(page, "noy.test", new URL(assetUrl).pathname);
  await page.getByRole("button", { name: "ແກ້ໄຂໃບຕາດິນ" }).click();
  await page.getByLabel("ເນື້ອທີ່ຕາມໃບຕາດິນ (ມ²) *").fill("612");
  await page.getByTestId("save-deed").click();
  await expect(page.getByTestId("asset-message")).toHaveText("ບັນທຶກແລ້ວ");
  await expect(page.getByTestId("deed-area")).toHaveText("612 m²");
});

test("an edit made on an outdated page is refused, not saved over a newer one", async ({ page }) => {
  // WP-0062 slice 2: the form sends the version it was opened on (If-Match).
  await signIn(page, "noy.test", new URL(assetUrl).pathname);
  await page.getByTestId("edit-details").click();
  await page.getByLabel("ຊື່ເອີ້ນຊັບສິນນີ້").fill(`ຊື່ເກົ່າ ${RECORD}`);
  const newer = await page.evaluate(async (id) => {            // someone else saves first
    const a = await (await fetch(`/bff/assets/${id}`)).json();
    const r = await fetch(`/bff/assets/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json", "If-Match": `"${a.record_version}"` },
      body: JSON.stringify({ asset_type: a.asset_type, nickname: "ຊື່ໃໝ່ກວ່າ", source_url: a.source_url, source_note: a.source_note }) });
    return r.status;
  }, new URL(assetUrl).pathname.split("/").pop());
  expect(newer).toBe(200);
  await page.getByTestId("save-details").click();
  await expect(page.getByTestId("details-error")).toContainText("ມີຄົນບັນທຶກການປ່ຽນແປງ");
  await page.getByTestId("load-latest").click();
  await expect(page.getByTestId("asset-name")).toHaveText("ຊື່ໃໝ່ກວ່າ");      // the newer edit survived
});

test("someone else cannot see the asset or register the same deed again", async ({ page }) => {
  await signIn(page, "somchai.test");
  await onboard(page, "ທ້າວ ສົມໃຈ ທົດສອບ");
  await page.goto(new URL(assetUrl).pathname);
  await expect(page.getByTestId("asset-not-found")).toBeVisible();   // knowing the id grants nothing (FR-AST-04)

  await page.goto("/assets/new");
  await pickChampasakKhong(page);
  await fillDeed(page, LTD.replaceAll(" ", ""), "ທ້າວ ສົມໃຈ ທົດສອບ");   // same number, typed without spaces
  await page.getByTestId("submit-asset").click();
  await expect(page.getByTestId("asset-error")).toContainText("ເລກທີໃບຕາດິນນີ້ໄດ້ລົງທະບຽນໃນ BizProp+ ແລ້ວ");
  await expect(page.getByTestId("asset-error")).not.toContainText("ນ້ອຍ");                 // nothing about the first owner
});

test("a number whose province digits disagree with the location is kept and flagged", async ({ page }) => {
  await signIn(page, "noy.test", "/assets/new");
  await pickChampasakKhong(page);
  await fillDeed(page, `${RECORD} 01 001 0002`, "ນາງ ນ້ອຍ ທົດສອບ");                      // 01 = Vientiane Capital
  await page.getByTestId("submit-asset").click();
  await page.waitForURL(/\/assets\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("deed-warning")).toContainText("ລະຫັດແຂວງໃນເລກທີໃບຕາດິນບໍ່ກົງກັບແຂວງທີ່ເລືອກ");
  await expect(page.getByTestId("vs-TITLE_IDENTITY")).toContainText("ຕ້ອງກວດຄືນ");
});

test("an owner archives an asset, finds it under archived, and restores it", async ({ page }) => {
  // WP-0062 slice 3: archived assets keep their records, leave the list and take no changes.
  await signIn(page, "noy.test", new URL(assetUrl).pathname);
  const name = await page.getByTestId("asset-name").innerText();      // the name was changed by the test above
  await page.getByTestId("archive-asset").click();
  await page.getByLabel("ເປັນຫຍັງຈຶ່ງເກັບເຂົ້າແຟ້ມ?").fill("ຂາຍແລ້ວ");
  await page.getByTestId("confirm-lifecycle").click();
  await expect(page.getByTestId("lifecycle-hint")).toContainText("ຖືກເກັບເຂົ້າແຟ້ມແລ້ວ");
  await expect(page.getByTestId("edit-details")).toHaveCount(0);
  await expect(page.getByTestId("request-valuation")).toHaveCount(0);
  await expect(page.getByTestId("asset-docs").getByRole("button", { name: "ອັບໂຫຼດ" })).toHaveCount(0);
  await expect(page.getByTestId("deed-ltd")).toHaveText(LTD);                       // records still readable

  await page.goto("/assets");
  await expect(page.getByTestId("asset-list")).not.toContainText(name);
  await page.getByTestId("toggle-archived").click();
  await expect(page.getByTestId("asset-list")).toContainText(name);
  await expect(page.getByTestId("asset-list")).toContainText("ເກັບເຂົ້າແຟ້ມແລ້ວ");

  await page.goto(new URL(assetUrl).pathname);
  await page.getByTestId("restore-asset").click();
  await page.getByLabel("ເປັນຫຍັງຈຶ່ງກູ້ຄືນ?").fill("ການຂາຍຖືກຍົກເລີກ");
  await page.getByTestId("confirm-lifecycle").click();
  await expect(page.getByTestId("edit-details")).toBeVisible();
  await expect(page.getByTestId("archive-asset")).toBeVisible();
});

test("an owner records site facts and leaves the unknown ones empty", async ({ page }) => {
  // WP-0062 slice 4: empty is "not known", never zero or "no".
  await signIn(page, "noy.test", new URL(assetUrl).pathname);
  const facts = page.getByTestId("site-facts");
  await expect(facts.getByTestId("sf-frontage")).toHaveText("ບໍ່ຮູ້");
  await page.getByTestId("edit-site-facts").click();
  await facts.getByLabel("ໜ້າກວ້າງ (ມ)").fill("20.5");
  await facts.getByLabel("ນ້ຳປະປາ").selectOption({ label: "ບໍ່ມີ" });
  await facts.getByLabel("ການນຳໃຊ້ດິນ").selectOption({ label: "ທີ່ຢູ່ອາໄສ" });
  await facts.locator("#sf-road_access").selectOption("UNPAVED");
  await facts.getByLabel("ດິນມຸມ").selectOption("YES");                              // WP-0154: a valuation question
  await page.getByTestId("save-site-facts").click();
  await expect(page.getByTestId("asset-message")).toHaveText("ບັນທຶກແລ້ວ");
  await expect(facts.getByTestId("sf-frontage")).toHaveText("20.5 m");
  await expect(facts.getByTestId("sf-utility_water")).toHaveText("ບໍ່ມີ");
  await expect(facts.getByTestId("sf-utility_electricity")).toHaveText("ບໍ່ຮູ້");
  await expect(facts.getByTestId("sf-land-use")).toHaveText("ທີ່ຢູ່ອາໄສ");
  // WP-0128: the valuation asks again only what the facts do not answer; utilities need electricity known too.
  await expect(page.locator("#crit-ROAD_ACCESS")).toHaveValue("UNPAVED");
  await expect(page.getByTestId("crit-ROAD_ACCESS-from-facts")).toBeVisible();
  await expect(facts.getByTestId("sf-corner_plot")).toHaveText("ແມ່ນ");
  await expect(page.locator("#crit-CORNER_PLOT")).toHaveValue("YES");
  await expect(page.locator("#crit-UTILITIES")).toHaveValue("");
});

test("an owner records the buildings on land with buildings and removes one", async ({ page }) => {
  // WP-0062 slice 5: any number of buildings; unknown stays unknown; a removed building keeps its history.
  await signIn(page, "noy.test", new URL(assetUrl).pathname);
  await expect(page.getByTestId("buildings")).toHaveCount(0);                      // plain land has no buildings
  await page.getByTestId("edit-details").click();
  await page.getByLabel("ປະເພດຊັບສິນ").selectOption("LAND_AND_BUILDING");
  await page.getByTestId("save-details").click();
  const panel = page.getByTestId("buildings");
  await expect(panel.getByTestId("no-buildings")).toBeVisible();

  await page.getByTestId("add-building").click();
  await panel.getByLabel("ຈຳນວນຊັ້ນ").fill("2");
  await panel.getByLabel("ເນື້ອທີ່ພື້ນ (ມ²)").fill("180");
  await page.getByTestId("save-building").click();
  await page.getByTestId("add-building").click();
  await panel.getByLabel("ປະເພດສິ່ງປຸກສ້າງ *").selectOption("OUTBUILDING");
  await page.getByTestId("save-building").click();
  await expect(panel.getByTestId("building")).toHaveCount(2);
  await expect(panel.getByTestId("building").first()).toContainText("ເຮືອນ");
  await expect(panel.getByTestId("building").first()).toContainText("ເນື້ອທີ່ພື້ນ (ມ²): 180");
  await expect(panel.getByTestId("building").nth(1)).toContainText("ຈຳນວນຊັ້ນ: ບໍ່ຮູ້");

  await panel.getByTestId("building").nth(1).getByRole("button", { name: "ລຶບອອກ" }).click();
  await panel.getByLabel(/ເປັນຫຍັງຈຶ່ງລຶບສິ່ງປຸກສ້າງນີ້ອອກ/).fill("ບັນທຶກຜິດ");
  await page.getByTestId("confirm-remove-building").click();
  await expect(panel.getByTestId("building")).toHaveCount(1);
});
