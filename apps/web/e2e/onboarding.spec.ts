import { expect, test, type Page } from "@playwright/test";

import { actionLink, latestMail } from "./mailpit";

// WP-0127 (experience map fix A): a new owner is guided from the landing page through registration, email
// verification and the profile to the new-asset form. A fresh Keycloak account per run keeps it independent
// of the shared dev users.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");

const step = (page: Page, id: string) => page.getByTestId(`start-step-${id}`);

test("a new owner follows the guide: register, verify the email, accept the terms and save a name", async ({ page, request }) => {
  const user = `e2e-${Date.now()}`;
  const email = `${user}@example.invalid`;

  await page.goto("/");
  await page.getByTestId("land-register").click();
  await page.waitForURL("http://localhost:3000/start");
  await expect(page.getByTestId("start-progress")).toHaveAttribute("data-done", "0");

  // Step 1: Keycloak's registration page, reached from its sign-in page.
  await page.getByTestId("start-next").click();
  await page.waitForURL(/localhost:8080\/realms\/proptech/);
  await page.locator('a[href*="/login-actions/registration"]').click();
  await page.locator("#username").fill(user);
  await page.locator("#email").fill(email);
  for (const id of ["firstName", "lastName"]) {
    const field = page.locator(`#${id}`);
    if (await field.count()) await field.fill("E2E");
  }
  // With email verification on, Keycloak asks for the password only after the link is followed (26.8
  // RegistrationPassword), so nobody can claim an address they cannot read.
  await page.locator('#kc-register-form [type="submit"]').click();

  // Step 2: the realm requires a verified email, so Keycloak holds the new account and mails a link.
  await expect(page.getByText(email)).toBeVisible();
  let link = "";
  await expect.poll(async () => (link = actionLink(await latestMail(request, email))), { timeout: 30_000 }).not.toBe("");
  await page.goto(link);
  // Opened outside the sign-up session, Keycloak first asks to confirm the link ("proceed").
  const proceed = page.locator('a[href*="action-token"], a[href*="login-actions"]').filter({ hasNotText: /^$/ });
  const newPassword = page.locator("#password-new");
  await expect(newPassword.or(proceed).first()).toBeVisible();
  if (!(await newPassword.isVisible())) await proceed.first().click();
  await newPassword.fill(PASSWORD!);                                   // the password is chosen here
  await page.locator("#password-confirm").fill(PASSWORD!);
  await page.locator('#kc-passwd-update-form [type="submit"]').click();
  await expect(page.locator("#kc-passwd-update-form")).toHaveCount(0);

  // Back in the app, signed in (or one sign-in away when Keycloak ends the flow on its own page).
  await page.goto("/start");
  if ((await step(page, "account").getAttribute("data-done")) !== "true") {
    await page.getByTestId("start-next").click();
    await page.waitForURL(/localhost:(8080|3000)/);
    if (page.url().includes(":8080")) {
      await page.locator("#username").fill(user);
      await page.locator("#password").fill(PASSWORD!);
      await page.locator("#kc-login").click();
    }
    await page.waitForURL("http://localhost:3000/start");
  }
  await expect(step(page, "verify")).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("start-progress")).toHaveAttribute("data-done", "2");

  // Step 3: terms and name, then the profile points back to the guide.
  await page.getByTestId("start-next").click();
  await page.waitForURL("http://localhost:3000/profile");
  for (const doc of ["TERMS", "PRIVACY"]) {
    await page.getByTestId(`consent-${doc}`).check();
    await expect(page.getByTestId(`consent-${doc}`)).toBeChecked();
  }
  await page.locator("#name_lo").fill("ທ້າວ ເຈົ້າຂອງໃໝ່ ທົດສອບ");
  await page.getByRole("button", { name: "ບັນທຶກ", exact: true }).click();     // the header has a sign-out form too
  await expect(page.getByTestId("profile-message")).toHaveText("ບັນທຶກແລ້ວ");
  await page.getByTestId("profile-next").click();

  // Step 4: the guide now offers the new-asset form.
  await page.waitForURL("http://localhost:3000/start");
  await expect(page.getByTestId("start-progress")).toHaveAttribute("data-done", "3");
  await expect(step(page, "property")).toHaveAttribute("aria-current", "step");
  await expect(page.getByTestId("start-next")).toHaveAttribute("href", "/assets/new");
});
