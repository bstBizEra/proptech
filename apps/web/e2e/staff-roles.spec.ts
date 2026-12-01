import { expect, test, type Page } from "@playwright/test";

// WP-0031: staff role management end to end — real Keycloak, BFF, API and PostGIS. admin.test proposes
// candidate.test as a valuation officer by their account reference, admin2.test approves, the candidate
// gets the valuation desk, and admin.test removes the role again. Desktop only; run in order.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.describe.configure({ mode: "serial" });

let ref = "";

async function signIn(page: Page, username: string, returnTo = "/") {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`http://localhost:3000${returnTo}`);
}

test("the candidate finds their account reference on their account page", async ({ page }) => {
  await signIn(page, "candidate.test");
  await page.evaluate(async () => {
    const json = (r: Response) => r.json();
    for (const c of await fetch("/bff/consents").then(json))
      if (!c.accepted) await fetch("/bff/consents", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document: c.document, version: c.version }) });
    if ((await fetch("/bff/profile")).status === 404)
      await fetch("/bff/profile", { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name_lo: "ທ້າວ ຜູ້ສະໝັກ ທົດສອບ" }) });
  });
  await page.goto("/account");
  ref = (await page.getByTestId("account-ref").textContent())!.trim();
  expect(ref).toMatch(/^[0-9a-f-]{36}$/);
  await expect(page.getByTestId("valuer-link")).toHaveCount(0);
});

test("one administrator proposes; they cannot approve their own proposal", async ({ page }) => {
  await signIn(page, "admin.test", "/admin/platform");
  const form = page.getByTestId("staff-propose");
  await form.getByLabel("ເລກອ້າງອີງບັນຊີ *").fill(ref);
  await form.getByLabel("ເຫດຜົນ *").fill("Appointed to the valuation desk");
  await form.getByRole("button", { name: "ສະເໜີເປັນເຈົ້າໜ້າທີ່ປະເມີນມູນຄ່າ" }).click();
  const item = page.getByTestId(`staff-${ref}`);
  await expect(item).toHaveAttribute("data-status", "PROPOSED");
  await expect(item).toContainText("ທ້າວ ຜູ້ສະໝັກ ທົດສອບ");
  await expect(item.getByTestId("staff-waiting")).toBeVisible();
  await expect(item.getByRole("button", { name: "ອະນຸມັດ" })).toHaveCount(0);
});

test("a second administrator approves and the candidate gets the valuation desk", async ({ browser }) => {
  const checker = await (await browser.newContext()).newPage();
  await signIn(checker, "admin2.test", "/admin/platform");
  const item = checker.getByTestId(`staff-${ref}`);
  await item.getByLabel("ເຫດຜົນ *").fill("Appointment letter seen");
  await item.getByRole("button", { name: "ອະນຸມັດ" }).click();
  await expect(checker.getByTestId("admin-message")).toHaveText("ບັນທຶກການຕັດສິນແລ້ວ.");
  await expect(checker.getByTestId(`staff-${ref}`)).toHaveAttribute("data-status", "ACTIVE");

  const candidate = await (await browser.newContext()).newPage();
  await signIn(candidate, "candidate.test", "/valuer");
  await expect(candidate.getByTestId("queue-valuations")).toBeAttached();
  await expect(candidate.getByTestId("valuer-link")).toBeVisible();

  // WP-0034: the person is told, in Lao, without the administrators' reasons; the notification leads to their account.
  await candidate.goto("/notifications");
  const granted = candidate.getByTestId("notification-STAFF_ROLE_DECIDED-VERIFIED");
  await expect(granted).toContainText("ທ່ານເປັນເຈົ້າໜ້າທີ່ປະເມີນມູນຄ່າແລ້ວ.");
  await expect(granted).not.toContainText("Appointment letter seen");
  await expect(granted).toHaveAttribute("data-href", "/account");
});

test("any administrator removes the role at once", async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "admin.test", "/admin/platform");
  const item = admin.getByTestId(`staff-${ref}`);
  await item.getByLabel("ເຫດຜົນ *").fill("Left the valuation team");
  await item.getByRole("button", { name: "ຖອນບົດບາດ" }).click();
  await item.getByRole("button", { name: "ແມ່ນ, ບັນທຶກ" }).click(); // WP-0116 confirm step
  await expect(admin.getByTestId(`staff-${ref}`)).toHaveCount(0);

  const candidate = await (await browser.newContext()).newPage();
  await signIn(candidate, "candidate.test", "/valuer");
  await expect(candidate.getByTestId("valuer-only")).toBeVisible();
  await expect(candidate.getByTestId("valuer-link")).toHaveCount(0);

  await candidate.goto("/notifications");
  await expect(candidate.getByTestId("notification-STAFF_ROLE_DECIDED-REVOKED"))
    .toContainText("ບົດບາດເຈົ້າໜ້າທີ່ປະເມີນມູນຄ່າຂອງທ່ານຖືກຖອນແລ້ວ.");
  await expect(candidate.getByTestId("notification-STAFF_ROLE_DECIDED-VERIFIED")).toHaveCount(1);
});
