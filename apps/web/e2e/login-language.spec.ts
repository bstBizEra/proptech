import { expect, test } from "@playwright/test";

// WP-0032 (NFR-I18-01): the identity provider's sign-in pages speak Lao by default and English on request,
// with the Lao font served by the theme. A username that does not exist is used for the failed attempt, so no
// real dev account moves towards the brute-force lockout.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");

test("sign-in opens in Lao, with the Lao font, and refuses wrong credentials in Lao", async ({ page }) => {
  const fonts: string[] = [];
  page.on("response", (r) => { if (/noto-sans-lao-lao-\d+-normal\.woff2$/.test(r.url()) && r.ok()) fonts.push(r.url()); });
  await page.goto("/auth/login?returnTo=%2F");
  await expect(page.locator("html")).toHaveAttribute("lang", "lo");
  await expect(page.locator("#kc-page-title")).toHaveText("ເຂົ້າສູ່ລະບົບບັນຊີຂອງທ່ານ");
  await expect(page.locator("#kc-login")).toHaveText("ເຂົ້າສູ່ລະບົບ");
  await expect.poll(() => fonts.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.fonts.check('16px "Noto Sans Lao"', "ລາວ"))).toBe(true);

  await page.locator("#username").fill("nobody-here.test");
  await page.locator("#password").fill("not-a-real-password");
  await page.locator("#kc-login").click();
  await expect(page.getByText("ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ.")).toBeVisible();
  await expect(page.getByText("Invalid username or password.")).toHaveCount(0);
});

test("sign-in opens in English when the person chose English", async ({ page }) => {
  await page.goto("/auth/login?returnTo=%2F&lang=en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#kc-page-title")).toHaveText("Sign in to your account");
  await expect(page.locator("#kc-login")).toHaveText("Sign In");
});

test("the language switcher on the sign-in page moves from Lao to English (the mobile app's path)", async ({ page }) => {
  await page.goto("/auth/login?returnTo=%2F");
  const languages = page.getByLabel("languages");
  await expect(languages.locator("option")).toHaveText(["English", "ລາວ"]);
  await languages.selectOption({ label: "English" });
  await expect(page.locator("#kc-page-title")).toHaveText("Sign in to your account");
});

test("signing in from the Lao page lands back in PropTech", async ({ page }) => {
  await page.goto("/auth/login?returnTo=%2Faccount");
  await page.locator("#username").fill("noy.test");
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL("http://localhost:3000/account");
  await expect(page.getByTestId("account")).toBeVisible();
});
