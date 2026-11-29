import { expect, test } from "@playwright/test";

// WP-0055: the public pages, the header tabs a signed-out visitor sees, the step journey on the home page,
// and the contact form (WP-0056).

test("signed-out header links to every public page, in Lao", async ({ page }) => {
  await page.goto("/");
  for (const [name, path, heading] of [["ໂຄງການ", "/projects", "ໂຄງການ"], ["ບໍລິການ", "/services", "ບໍລິການ"],
    ["ກ່ຽວກັບພວກເຮົາ", "/about", "ກ່ຽວກັບ BizProp+"], ["ຕິດຕໍ່ພວກເຮົາ", "/contact", "ຕິດຕໍ່ພວກເຮົາ"]] as const) {
    await page.getByRole("banner").getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.getByRole("banner").getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");
  }
});

test("projects are labelled examples", async ({ page }) => {
  await page.goto("/projects");
  await expect(page.getByRole("note")).toContainText("ຕົວຢ່າງ");
});

// WP-0056: the contact channel is live. A message needs consent, reaches the admin inbox, and closes once.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;

test("a visitor sends a message with consent; an admin reads it and marks it handled", async ({ page, browser }) => {
  test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
  const tag = `E2E-${Date.now()}`;
  await page.goto("/contact");
  await page.getByLabel("ຊື່ຂອງທ່ານ").fill(`ທົດສອບ ${tag}`);
  await page.getByLabel("ອີເມວ ຫຼື ເບີໂທ").fill(`${tag.toLowerCase()}@example.test`);
  await page.getByLabel("ທ່ານແມ່ນ").selectOption("developer");
  await page.getByLabel("ຂໍ້ຄວາມ", { exact: true }).fill(`Planning a subdivision, reference ${tag}.`);
  await page.getByRole("button", { name: "ສົ່ງ" }).click();
  await expect(page.getByTestId("contact-result")).toHaveText("");                 // consent is required first
  await page.getByLabel(/ຂ້ອຍຍອມຮັບ/).check();
  await page.getByRole("button", { name: "ສົ່ງ" }).click();
  await expect(page.getByTestId("contact-result")).toContainText("ສົ່ງຂໍ້ຄວາມຂອງທ່ານແລ້ວ");
  await expect(page.getByLabel("ຊື່ຂອງທ່ານ")).toHaveValue("");

  const admin = await (await browser.newContext()).newPage();
  await admin.goto("/auth/login?returnTo=%2Fadmin");
  await admin.locator("#username").fill("admin.test");
  await admin.locator("#password").fill(PASSWORD!);
  await admin.locator("#kc-login").click();
  await admin.waitForURL("http://localhost:3000/admin");
  const item = admin.getByTestId("contact-item").filter({ hasText: tag });
  await expect(item).toContainText(`${tag.toLowerCase()}@example.test`);
  await item.getByRole("button", { name: "ໝາຍວ່າຕອບແລ້ວ" }).click();
  await expect(item).toHaveCount(0);
  await admin.getByTestId("admin-contact").getByRole("button", { name: "ຕອບແລ້ວ", exact: true }).click();
  await expect(admin.getByTestId("contact-item").filter({ hasText: tag })).toHaveCount(1);
});

test("the step journey links to each step and marks the one in view", async ({ page }) => {
  await page.goto("/");
  const journey = page.getByRole("navigation", { name: "ຂັ້ນຕອນຂອງບັນທຶກ" });
  await expect(journey.getByRole("link")).toHaveCount(4);
  await journey.getByRole("link", { name: /^3/ }).click();
  await expect(page).toHaveURL(/#step-3$/);
  await expect(page.locator("#step-3")).toBeInViewport();
  await expect(journey.locator('[aria-current="step"]')).toHaveCount(1);
});
