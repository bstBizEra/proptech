import { expect, test, type Locator, type Page } from "@playwright/test";

// WP-0055: the public pages, the header tabs a signed-out visitor sees, the step journey on the home page,
// and the contact form (WP-0056).

// The header buttons are server-rendered, so a click can land before React hydrates and do nothing: click
// until the state changes (WP-0112).
async function clickUntil(button: Locator, attribute: string, value: string) {
  await expect(async () => {
    if ((await button.getAttribute(attribute)) !== value) await button.click();
    await expect(button).toHaveAttribute(attribute, value, { timeout: 1_000 });
  }).toPass();
}

// Below 1280 px the header links sit behind the menu button (WP-0112); open it when it is there.
async function headerLink(page: Page, name: string) {
  const menu = page.getByRole("banner").getByRole("button", { name: "ເມນູ" });
  await page.getByRole("banner").getByRole("link", { name: "ເຂົ້າສູ່ລະບົບ" }).or(menu).first().waitFor();
  if (await menu.isVisible()) await clickUntil(menu, "aria-expanded", "true");
  return page.getByRole("banner").getByRole("link", { name, exact: true });
}

test("signed-out header links to every public page, in Lao", async ({ page }) => {
  await page.goto("/");
  for (const [name, path, heading] of [["ປະກາດຊັບສິນ", "/posts", "ປະກາດຊັບສິນ"], ["ໂຄງການ", "/projects", "ໂຄງການ"], ["ບໍລິການ", "/services", "ບໍລິການ"],
    ["ກ່ຽວກັບພວກເຮົາ", "/about", "ກ່ຽວກັບ BizProp+"], ["ຕິດຕໍ່ພວກເຮົາ", "/contact", "ຕິດຕໍ່ພວກເຮົາ"]] as const) {
    await (await headerLink(page, name)).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(await headerLink(page, name)).toHaveAttribute("aria-current", "page");
  }
});

test("the phone menu opens, closes on Escape and hands focus back (WP-0112)", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the menu button exists below 1280 px only");
  await page.goto("/services");
  const menu = page.getByRole("banner").getByRole("button", { name: "ເມນູ" });
  await expect(page.getByRole("banner").getByRole("link", { name: "ໂຄງການ", exact: true })).toBeHidden();
  await clickUntil(menu, "aria-expanded", "true");
  await expect(page.getByRole("banner").getByRole("link", { name: "ໂຄງການ", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeFocused();
});

test("the language switch shows the current language and sets the page language (WP-0112)", async ({ page }) => {
  await page.goto("/");
  const lao = page.getByRole("banner").getByRole("button", { name: "ລາວ" });
  const en = page.getByRole("banner").getByRole("button", { name: "English" });
  await expect(lao).toHaveAttribute("aria-pressed", "true");
  await clickUntil(en, "aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("banner").getByRole("button", { name: "Menu" }).or(page.getByRole("banner").getByRole("link", { name: "Sign in" })).first()).toBeVisible();
});

test("a signed-out visitor on a private page gets a way to sign in and come back (WP-0140)", async ({ page }) => {
  for (const path of ["/assets", "/organizations", "/profile"]) {
    await page.goto(path);
    const link = page.getByTestId("sign-in-required").getByRole("link");
    await expect(link).toHaveAttribute("href", `/auth/login?returnTo=${encodeURIComponent(path)}&lang=lo`);
  }
});

test("the projects page says what BizProp+ has not checked", async ({ page }) => {
  await page.goto("/projects");
  await expect(page.getByRole("note")).toContainText("BizProp+ ບໍ່ໄດ້ກວດສອບ");
  await expect(page.getByTestId("projects-none").or(page.getByTestId("posts"))).not.toHaveCount(0);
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
  await admin.goto("/auth/login?returnTo=%2Fadmin%2Fplatform");
  await admin.locator("#username").fill("admin.test");
  await admin.locator("#password").fill(PASSWORD!);
  await admin.locator("#kc-login").click();
  await admin.waitForURL("http://localhost:3000/admin/platform");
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

// WP-0132 (experience map fix H): a home-page visit is an anonymous count, and admins read the route and KPIs.
test("a home page visit is counted without identity; an admin sees the route and both KPIs", async ({ page, browser }) => {
  test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
  const beacon = page.waitForRequest((r) => r.url().endsWith("/api/v1/funnel/LANDING_VIEW"));
  await page.goto("/");
  const sent = await beacon;
  expect(sent.method()).toBe("POST");
  expect(sent.postData() ?? "").toBe("");                                             // no body, nothing about the visitor
  expect((await sent.response())?.status()).toBe(204);

  const admin = await (await browser.newContext()).newPage();
  await admin.goto("/auth/login?returnTo=%2Fadmin%2Fplatform");
  await admin.locator("#username").fill("admin.test");
  await admin.locator("#password").fill(PASSWORD!);
  await admin.locator("#kc-login").click();
  await admin.waitForURL("http://localhost:3000/admin/platform");
  const funnel = admin.getByTestId("admin-funnel");
  await expect(funnel.getByTestId("kpi-SI-1")).toContainText("ເປົ້າໝາຍ 60%");
  await expect(funnel.getByTestId("kpi-SI-3")).toContainText("ເປົ້າໝາຍ 70%");
  expect(Number(await funnel.getByTestId("funnel-landing_view").textContent())).toBeGreaterThan(0);
});
