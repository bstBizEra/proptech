import { expect, test, type Page } from "@playwright/test";

import { actionLink, latestMail } from "./mailpit";

// Runs only where a real IdP + API are wired (local dev stack, CI web-e2e job).
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.describe.configure({ mode: "serial" }); // shared IdP state (lockout) — keep ordering deterministic

async function signIn(page: Page, username: string, password = PASSWORD!) {
  await page.getByRole("navigation").getByRole("link", { name: "ເຂົ້າສູ່ລະບົບ" }).click();
  await page.waitForURL(/localhost:8080\/realms\/proptech/);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.locator("#kc-login").click();
}

test("signed out: header offers sign-in, account and BFF refuse", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("navigation").getByRole("link", { name: "ເຂົ້າສູ່ລະບົບ" })).toBeVisible();
  expect((await request.get("/bff/me")).status()).toBe(401);
  await page.goto("/account");
  await expect(page.getByTestId("signed-out")).toBeVisible();
});

test("verified user signs in via Keycloak (PKCE), sees ACTIVE account, changes language, signs out", async ({ page, context }) => {
  await page.goto("/account");
  await signIn(page, "noy.test");
  await page.waitForURL("http://localhost:3000/account");
  await expect(page.getByTestId("account-status")).toHaveAttribute("data-status", "ACTIVE");

  // Tokens never reach the browser: only sealed, httpOnly cookies.
  const cookies = await context.cookies("http://localhost:3000");
  for (const c of cookies.filter((c) => c.name.startsWith("pt_"))) {
    expect(c.httpOnly).toBe(true);
    expect(c.value).not.toMatch(/^eyJ[\w-]+\.eyJ/); // not a readable JWT
  }
  expect(await page.evaluate(() => document.cookie)).not.toContain("pt_");

  // Authenticated write through the BFF (same-origin), audited server-side.
  await page.getByRole("main").getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("main").getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("main").getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");

  await page.getByTestId("account-link").click(); // sign-out sits in the person's menu (WP-0148)
  await page.getByRole("button", { name: "ອອກຈາກລະບົບ" }).click();
  await page.waitForURL("http://localhost:3000/");
  await expect(page.getByRole("navigation").getByRole("link", { name: "ເຂົ້າສູ່ລະບົບ" })).toBeVisible();
  expect((await page.request.get("/bff/me")).status()).toBe(401);
});

test("unverified user is held at Keycloak's verify-email page and a link is mailed", async ({ page, request }) => {
  // WP-0127: the realm requires a verified email, so an unverified account never reaches the app.
  // The link is not followed here: other specs rely on this account staying unverified.
  await page.goto("/account");
  await signIn(page, "unverified.test");
  await expect(page.getByText("unverified.test@example.invalid")).toBeVisible();
  expect(page.url()).toMatch(/localhost:8080\/realms\/proptech/);
  await expect.poll(async () => actionLink(await latestMail(request, "unverified.test@example.invalid")), { timeout: 30_000 }).not.toBe("");
});

test("open redirect is neutralised: external returnTo lands on the home page", async ({ page }) => {
  await page.goto("/auth/login?returnTo=https://evil.example/steal");
  await page.locator("#username").fill("noy.test");
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL("http://localhost:3000/");                       // the guard: the external target is ignored
  // The landing page renders its hero before the header asks /bff/me; on CI that takes 4-5 s, past the 5 s
  // default, though the BFF answers fast (WP-0103: failed on PRs #50, #56, #64 with the link in the snapshot).
  await expect(page.getByTestId("account-link")).toBeVisible({ timeout: 15_000 });
});

test("cross-origin writes and tampered sessions are rejected", async ({ page }) => {
  await page.goto("/account");
  await signIn(page, "noy.test");
  await page.waitForURL("http://localhost:3000/account");
  const forged = await page.request.patch("/bff/me", {
    headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
    data: { preferred_language: "lo" },
  });
  expect(forged.status()).toBe(403);
  const ok = await page.request.patch("/bff/me", {
    headers: { Origin: "http://localhost:3000", "Content-Type": "application/json" },
    data: { preferred_language: "lo" },
  });
  expect(ok.status()).toBe(200);

  const cookies = await page.context().cookies("http://localhost:3000");
  await page.context().clearCookies();
  await page.context().addCookies(cookies.filter((c) => c.name.startsWith("pt_"))
    .map((c) => ({ ...c, value: c.value.slice(0, -4) + "AAAA" })));
  expect((await page.request.get("/bff/me")).status()).toBe(401);
});

test("callback without a login transaction is refused", async ({ page }) => {
  await page.goto("/auth/callback?code=forged&state=forged");
  await expect(page).toHaveURL(/auth_error=expired/);
  await expect(page.getByTestId("auth-error")).toBeVisible();
});

test("five wrong passwords lock the account (FR-REG-04)", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/");
  await page.getByRole("navigation").getByRole("link", { name: "ເຂົ້າສູ່ລະບົບ" }).click();
  for (let i = 0; i < 5; i++) {
    // Pace attempts beyond Keycloak's 1 s quick-login check, so the lock comes from the 5-failure rule.
    await page.waitForTimeout(1200);
    await page.locator("#username").fill("lockout.test");
    await page.locator("#password").fill(`wrong-${i}-password`);
    await page.locator("#kc-login").click();
    await expect(page.locator("#input-error, .pf-v5-c-alert, [id*='error']").first()).toBeVisible();
  }
  // Correct password is now refused while the lock lasts.
  await page.locator("#username").fill("lockout.test");
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await expect(page).toHaveURL(/localhost:8080/);
  await expect(page.getByTestId("account-link")).toHaveCount(0);
});
