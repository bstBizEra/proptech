import { expect, test, type Page } from "@playwright/test";

// WP-0163: an administrator offers a plan, its service closes to people without one, a customer asks and pays outside
// BizProp+, the administrator finds the payment by its code, and the service opens for that customer. A new customer
// starts the free trial alone (WP-0165).
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.setTimeout(90_000);

const RUN = String(Date.now() % 1_000_000);
const PLAN = `ແພັກເກດລາຄາ ${RUN}`;
const PAY = `ໂອນໃສ່ບັນຊີທົດສອບ ${RUN}`;

async function signIn(page: Page, username: string, returnTo: string) {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`http://localhost:3000${returnTo}`);
}

test("a plan opens its service, first as a free trial and then paid", async ({ browser }) => {
  const as = async (user: string, returnTo: string) => {
    const page = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
    await signIn(page, user, returnTo);
    return page;
  };
  const customer = await as("noy.test", "/profile"), admin = await as("admin.test", "/admin/subscriptions");
  for (const doc of ["TERMS", "PRIVACY"]) {
    const box = customer.getByTestId(`consent-${doc}`);
    await expect(box).toBeVisible();
    if (!(await box.isChecked())) await box.check();
    await expect(box).toBeChecked();
  }

  // With no plan, every service is open.
  await customer.goto("/subscriptions");
  await expect(customer.getByTestId("plans")).toContainText("ໂດຍບໍ່ຕ້ອງສະໝັກ");
  await customer.goto("/prices");
  await expect(customer.getByTestId("price-form")).toBeVisible();
  await expect(customer.getByTestId("prices-load-error")).toHaveCount(0);

  const form = admin.getByTestId("plan-form");
  await form.getByLabel("ຊື່ພາສາລາວ *").fill(PLAN);
  await form.getByLabel("ຊື່ພາສາອັງກິດ *").fill(`Prices ${RUN}`);
  await form.getByRole("checkbox", { name: "ແຜນທີ່ລາຄາທີ່ດິນ" }).check();
  await form.getByLabel("ລາຄາ *").fill("50000");
  await form.getByLabel("ທົດລອງໃຊ້ຟຣີ").selectOption("7");
  await form.getByLabel("ວິທີຊຳລະ *").fill(PAY);
  await form.getByRole("button", { name: "ເປີດແພັກເກດນີ້" }).click();
  const offered = admin.getByTestId("admin-plan").filter({ hasText: PLAN });
  await expect(offered).toContainText("50,000 LAK");

  // The price map now asks for a subscription and leads to the plans.
  await customer.reload();
  await customer.getByTestId("prices-load-error").getByRole("link").click();
  await customer.waitForURL("**/subscriptions");
  const plan = customer.getByTestId("plan").filter({ hasText: PLAN });
  await expect(plan.getByTestId("plan-trial")).toHaveText("ໃຊ້ຟຣີ 7 ມື້ທຳອິດ");
  await plan.getByRole("button", { name: "ເລີ່ມທົດລອງໃຊ້ຟຣີ" }).click();
  const all = customer.getByTestId("my-subscription").filter({ hasText: PLAN });
  await expect(all.getByTestId("subscription-status")).toHaveText("ທົດລອງໃຊ້ຟຣີ");
  await expect(plan.getByRole("button", { name: "ເລີ່ມທົດລອງໃຊ້ຟຣີ" })).toHaveCount(0);
  await customer.goto("/prices");
  await expect(customer.getByTestId("price-form")).toBeVisible();
  await expect(customer.getByTestId("prices-load-error")).toHaveCount(0);

  // Paying during the trial: the paid period follows the free days.
  await customer.goto("/subscriptions");
  await plan.getByRole("button", { name: "ເລືອກແພັກເກດນີ້" }).click();
  const waiting = all.filter({ hasText: PAY });
  await expect(waiting.getByTestId("subscription-status")).toHaveText("ລໍຖ້າການຊຳລະ");
  const code = (await waiting.getByTestId("subscription-code").textContent())!;

  await admin.goto("/notifications");
  await expect(admin.getByText("ມີຜູ້ຂໍສະໝັກແພັກເກດ").first()).toBeVisible();
  await admin.goto("/admin/subscriptions");
  await admin.getByTestId("admin-subscription").filter({ hasText: code }).getByRole("button", { name: "ເງິນມາຮອດແລ້ວ, ເປີດໃຊ້" }).click();
  await expect(admin.getByTestId("admin-subscription").filter({ hasText: code })).toHaveCount(0);

  await customer.reload();
  await expect(all.filter({ hasText: code }).getByTestId("subscription-status")).toHaveText("ຊຳລະແລ້ວ, ເລີ່ມພາຍຫຼັງ");

  // Closed again, so the service is open to everyone after the run.
  await offered.getByTestId("plan-close").click();
  await offered.getByRole("button", { name: "ແມ່ນ, ປິດ" }).click();
  await expect(offered).toHaveCount(0);
});
