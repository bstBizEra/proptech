import { expect, test, type Page } from "@playwright/test";

const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.describe.configure({ mode: "serial" });

const REG = `E2E-${Date.now()}`; // unique per run: registration numbers are globally unique
let orgUrl = "";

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

test("owner onboards, registers a company, sets its registered address", async ({ page }) => {
  await signIn(page, "noy.test");
  await onboard(page, "ນາງ ນ້ອຍ ທົດສອບ");

  // WP-0072 (gap G6): the person's home address on the profile page, through the same picker.
  await page.getByTestId("home-address-set").click();
  await page.getByLabel("ເຮືອນເລກທີ, ຖະໜົນ").fill("ເຮືອນເລກທີ 7");
  await page.getByLabel("ແຂວງ").selectOption({ label: "ຈຳປາສັກ" });
  await page.getByLabel("ເມືອງ").selectOption({ label: "ໂຂງ" });
  await expect(page.getByTestId("no-villages")).toBeVisible();
  await page.getByRole("button", { name: "ຢືນຢັນທີ່ຕັ້ງ" }).click();
  await expect(page.getByTestId("home-address")).toHaveText("ເຮືອນເລກທີ 7, ໂຂງ, ຈຳປາສັກ");

  await page.goto("/organizations");
  await page.getByLabel("ຊື່ທາງການ (ລາວ) *").fill("ບໍລິສັດ ທົດສອບ ອີທູອີ ຈຳກັດ");
  await page.getByLabel("ຊື່ທາງການ (ອັງກິດ)").fill("E2E Test Co., Ltd.");
  await page.getByLabel("ຮູບແບບວິສາຫະກິດ *").selectOption({ label: "ບໍລິສັດຈຳກັດຜູ້ດຽວ" });
  await page.getByLabel("ເລກທີທະບຽນວິສາຫະກິດ *").fill(REG);
  await page.getByLabel(/TIN/).fill("1234-5678-9012");
  await page.getByLabel("ບົດບາດຂອງຂ້ອຍ").selectOption({ label: "ຜູ້ອຳນວຍການ" });
  await page.getByRole("button", { name: "ລົງທະບຽນບໍລິສັດ" }).click();

  await page.waitForURL(/\/organizations\/[0-9a-f-]{36}$/);
  orgUrl = page.url();
  await expect(page.getByTestId("org-name")).toHaveText("ບໍລິສັດ ທົດສອບ ອີທູອີ ຈຳກັດ");
  await expect(page.getByTestId("org-tin")).toHaveText("123456789012");          // normalised by the API
  await expect(page.getByTestId("org-level")).toHaveText("ພື້ນຖານ (ຍັງບໍ່ໄດ້ກວດສອບ)");
  await expect(page.getByTestId("org-mandate")).toContainText("ແຈ້ງດ້ວຍຕົນເອງ — ຍັງບໍ່ໄດ້ກວດສອບ");
  await expect(page.getByTestId("reps")).toContainText("ນາງ ນ້ອຍ ທົດສອບ (ທ່ານ)");

  // Registered address through the shared location picker (district without village data).
  await page.getByRole("button", { name: "ກຳນົດທີ່ຢູ່" }).click();
  await page.getByLabel("ເຮືອນເລກທີ, ຖະໜົນ").fill("ບ້ານ ທົດສອບ, ເຮືອນເລກທີ 12");
  await page.getByLabel("ແຂວງ").selectOption({ label: "ຈຳປາສັກ" });
  await page.getByLabel("ເມືອງ").selectOption({ label: "ໂຂງ" });            // COD-AB Lao name (WP-0041), was "Khong (EN)"
  await expect(page.getByTestId("no-villages")).toBeVisible();
  await page.getByRole("button", { name: "ຢືນຢັນທີ່ຕັ້ງ" }).click();
  await expect(page.getByTestId("org-message")).toHaveText("ບັນທຶກແລ້ວ");
  await expect(page.getByTestId("org-address")).toHaveText("ບ້ານ ທົດສອບ, ເຮືອນເລກທີ 12, ໂຂງ, ຈຳປາສັກ");

  // Edit: an unverified company's Lao name and registration date can be corrected without admin review.
  await page.getByRole("button", { name: "ແກ້ໄຂ" }).click();
  await expect(page.locator("#edit_reg")).toBeEnabled();                        // not locked before verification
  await page.locator("#edit_lo").fill("ບໍລິສັດ ທົດສອບ ອີທູອີ ຈຳກັດຜູ້ດຽວ");
  await page.locator("#edit_rdate").fill("04/08/2025");
  await page.getByRole("button", { name: "ບັນທຶກ" }).click();
  await expect(page.getByTestId("org-message")).toHaveText("ບັນທຶກແລ້ວ");
  await expect(page.getByTestId("org-name")).toHaveText("ບໍລິສັດ ທົດສອບ ອີທູອີ ຈຳກັດຜູ້ດຽວ");
  await expect(page.getByTestId("org-rdate")).toHaveText("04/08/2025");
  await expect(page.getByTestId("org-tin")).toHaveText("123456789012");          // unchanged field not resent

  await page.goto("/organizations");
  await expect(page.getByTestId("org-list")).toContainText("ບໍລິສັດ ທົດສອບ ອີທູອີ ຈຳກັດຜູ້ດຽວ");
});

test("the same registration number in another format is refused as a duplicate", async ({ page }) => {
  await signIn(page, "noy.test", "/organizations");
  await page.getByLabel("ຊື່ທາງການ (ລາວ) *").fill("ບໍລິສັດ ຊ້ຳ");
  await page.getByLabel("ເລກທີທະບຽນວິສາຫະກິດ *").fill(REG.toLowerCase().replace("-", " "));
  await page.getByRole("button", { name: "ລົງທະບຽນບໍລິສັດ" }).click();
  await expect(page.getByTestId("org-error")).toContainText("ເລກທີທະບຽນນີ້ໄດ້ລົງທະບຽນແລ້ວ");
});

test("an unverified user cannot reach company registration, and no one sees someone else's company", async ({ page, browser }) => {
  // WP-0127: Keycloak holds an unverified account at its verify-email page, before the app (the API's own
  // PENDING_VERIFICATION refusal stays covered by the API tests).
  const held = await browser.newPage();
  await held.goto("/auth/login?returnTo=%2Forganizations");
  await held.locator("#username").fill("unverified.test");
  await held.locator("#password").fill(PASSWORD!);
  await held.locator("#kc-login").click();
  await expect(held.getByText("unverified.test@example.invalid")).toBeVisible();
  expect(held.url()).toMatch(/localhost:8080\/realms\/proptech/);
  await held.close();

  await signIn(page, "somchai.test");
  await onboard(page, "ທ້າວ ສົມໃຈ ທົດສອບ");

  expect(orgUrl).not.toBe("");
  await page.goto(orgUrl);                                       // a real org id, not theirs
  await expect(page.getByTestId("org-not-found")).toBeVisible();
  const apiPath = orgUrl.replace("http://localhost:3000/organizations/", "/bff/organizations/");
  expect((await page.request.get(apiPath)).status()).toBe(404);
});
