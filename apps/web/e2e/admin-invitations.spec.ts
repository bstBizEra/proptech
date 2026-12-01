import { expect, test, type Page } from "@playwright/test";

// WP-0014: admin review console (S-E2-04) and representative invitations (S-E2-05), end to end
// against the real Keycloak realm, BFF and API. Desktop only; one journey, run in order.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.describe.configure({ mode: "serial" });

const REG = `INV-${Date.now()}`;
const ORG = "ບໍລິສັດ ເຊີນ ທົດສອບ ຈຳກັດ";
let orgUrl = "";
let code = "";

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

async function decide(page: Page, item: ReturnType<Page["locator"]>, button: string) {
  await item.getByRole("button", { name: "ກວດສອບ" }).click();
  const act = item.getByRole("button", { name: button });
  await expect(act).toBeDisabled();                                 // evidence and reason are mandatory
  await item.getByLabel("ເອກະສານອ້າງອີງຫຼັກຖານ *").fill("ERC scan E2E-77");
  await item.getByLabel("ເຫດຜົນ *").fill("ERC and ID card match");
  await act.click();
  await expect(page.getByTestId("admin-message")).toHaveText("ບັນທຶກການຕັດສິນແລ້ວ.");
}

test("a claimant registers a company and cannot invite yet", async ({ page }) => {
  await signIn(page, "noy.test");
  await onboard(page, "ນາງ ນ້ອຍ ທົດສອບ");
  await expect(page.getByTestId("admin-link")).toHaveCount(0);       // not an admin
  await page.goto("/organizations");
  await page.getByLabel("ຊື່ທາງການ (ລາວ) *").fill(ORG);
  await page.getByLabel("ເລກທີທະບຽນວິສາຫະກິດ *").fill(REG);
  await page.getByRole("button", { name: "ລົງທະບຽນບໍລິສັດ" }).click();
  await page.waitForURL(/\/organizations\/[0-9a-f-]{36}$/);
  orgUrl = page.url();
  await expect(page.getByTestId("invite-locked")).toBeVisible();
  await expect(page.getByRole("button", { name: "ສ້າງລະຫັດເຊີນ" })).toHaveCount(0);

  await page.goto("/admin");                                         // the console is role-gated
  await expect(page.getByTestId("admin-only")).toBeVisible();
  expect((await page.request.get("/bff/admin/mandates")).status()).toBe(403);
});

test("an admin verifies the claim with evidence", async ({ page }) => {
  await signIn(page, "admin.test");
  await page.getByTestId("admin-link").click();
  await page.waitForURL("**/admin");                                  // the dashboard (WP-0118)
  await page.getByTestId("staff-nav").getByRole("link", { name: "ການກວດສອບບໍລິສັດ" }).click();
  await page.waitForURL("**/admin/verification");
  const item = page.getByTestId("queue-mandates").locator("li", { hasText: REG });
  await expect(item).toContainText("ນາງ ນ້ອຍ ທົດສອບ");
  await expect(item).toContainText("ແຈ້ງດ້ວຍຕົນເອງ");                   // self-claimed, not invited
  await decide(page, item, "ຢືນຢັນ");
  await expect(item).toHaveCount(0);                                 // left the queue
});

test("the verified representative creates a one-time invitation code", async ({ page }) => {
  await signIn(page, "noy.test", new URL(orgUrl).pathname);
  await expect(page.getByTestId("org-mandate")).toContainText("ກວດສອບແລ້ວ");
  await page.getByLabel("ບົດບາດ", { exact: true }).selectOption({ label: "ຜູ້ອຳນວຍການ" });
  await page.getByLabel("ໃຊ້ໄດ້ພາຍໃນ").selectOption({ label: "24 ຊົ່ວໂມງ" });
  await page.getByRole("button", { name: "ສ້າງລະຫັດເຊີນ" }).click();
  const shown = page.getByTestId("invite-code");
  await expect(shown).toHaveText(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  code = (await shown.textContent())!;
  await expect(page.getByTestId(`invite-${code.slice(-4)}`)).toContainText("ເປີດຢູ່");

  await page.reload();                                               // shown once: gone after reload
  await expect(page.getByTestId("invite-code")).toHaveCount(0);
  await expect(page.getByTestId(`invite-${code.slice(-4)}`)).toContainText("ເປີດຢູ່");
});

test("an invitee redeems the code and gets a claimed mandate", async ({ page }) => {
  expect(code).not.toBe("");
  await signIn(page, "somchai.test");
  await onboard(page, "ທ້າວ ສົມໃຈ ທົດສອບ");
  await page.goto("/organizations");
  await page.getByTestId("have-code").click();
  await page.waitForURL("**/invitations/accept");
  await page.getByLabel("ລະຫັດເຊີນ").fill("ZZZZ-ZZZZ-ZZZZ");
  await page.getByRole("button", { name: "ເຂົ້າຮ່ວມບໍລິສັດ" }).click();
  await expect(page.getByTestId("accept-error")).toContainText("ລະຫັດນີ້ບໍ່ຖືກຕ້ອງ");

  await page.getByLabel("ລະຫັດເຊີນ").fill(code.toLowerCase().replaceAll("-", " "));  // forgiving input
  await page.getByRole("button", { name: "ເຂົ້າຮ່ວມບໍລິສັດ" }).click();
  await page.waitForURL(orgUrl);
  await expect(page.getByTestId("org-mandate")).toContainText("ຜູ້ອຳນວຍການ · ແຈ້ງແລ້ວ — ລໍຖ້າການກວດສອບ");
  await expect(page.getByTestId("reps")).toContainText("ນາງ ນ້ອຍ ທົດສອບ");
  await expect(page.getByTestId("invite-locked")).toBeVisible();     // a claimant cannot invite in turn

  await page.goto("/invitations/accept");                           // single use
  await page.getByLabel("ລະຫັດເຊີນ").fill(code);
  await page.getByRole("button", { name: "ເຂົ້າຮ່ວມບໍລິສັດ" }).click();
  await expect(page.getByTestId("accept-error")).toBeVisible();
});

test("the admin sees who invited them, verifies, and raises the company level", async ({ page }) => {
  await signIn(page, "admin.test", "/admin/verification");
  const item = page.getByTestId("queue-mandates").locator("li", { hasText: REG });
  await expect(item).toContainText("ທ້າວ ສົມໃຈ ທົດສອບ");
  await expect(item).toContainText("ເຊີນໂດຍ ນາງ ນ້ອຍ ທົດສອບ");
  await decide(page, item, "ຢືນຢັນ");

  const org = page.getByTestId("queue-organizations").locator("li", { hasText: REG });
  await expect(org).toContainText("2 / 2");                          // verified / live representatives
  await org.getByRole("button", { name: "ກວດສອບ" }).click();
  await org.getByLabel("ການກວດສອບ", { exact: true }).selectOption({ label: "ກວດສອບຕົວຕົນແລ້ວ" });
  await org.getByLabel("ເອກະສານອ້າງອີງຫຼັກຖານ *").fill("ERC registry lookup E2E");
  await org.getByLabel("ເຫດຜົນ *").fill("Registry record matches");
  await org.getByRole("button", { name: "ກຳນົດລະດັບ" }).click();
  await org.getByRole("button", { name: "ແມ່ນ, ບັນທຶກ" }).click(); // WP-0116 confirm step
  await expect(page.getByTestId("admin-message")).toHaveText("ບັນທຶກການຕັດສິນແລ້ວ.");
  await expect(org).toHaveCount(0);
});

test("the company now shows its new level and both representatives", async ({ page }) => {
  await signIn(page, "noy.test", new URL(orgUrl).pathname);
  await expect(page.getByTestId("org-level")).toHaveText("ກວດສອບຕົວຕົນແລ້ວ");
  await expect(page.getByTestId("reps")).toContainText("ທ້າວ ສົມໃຈ ທົດສອບ — ຜູ້ອຳນວຍການ, ກວດສອບແລ້ວ");
  await expect(page.getByTestId(`invite-${code.slice(-4)}`)).toContainText("ຮັບແລ້ວ");
});
