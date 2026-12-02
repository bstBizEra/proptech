import { expect, test, type Page } from "@playwright/test";

// WP-0118 (slice S2 of docs/design/backoffice/plan.md): the staff workspace. A platform admin lands on a dashboard of
// waiting queues and moves between desks from one sidebar; a valuer sees only the valuation desks; a customer sees
// neither. Real Keycloak, BFF and API.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");

async function signIn(page: Page, username: string, returnTo = "/") {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`http://localhost:3000${returnTo}`);
}

test("a platform admin sees what is waiting and moves between desks from the sidebar", async ({ page }) => {
  await signIn(page, "admin.test", "/admin");
  const nav = page.getByTestId("staff-nav");
  await expect(nav.getByRole("link", { name: "ພາບລວມ" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link")).toHaveCount(5);                       // no valuation desks for an admin
  const waiting = page.getByTestId("waiting");
  await expect(waiting.locator("tbody tr")).toHaveCount(4);
  await expect(page.getByTestId("waiting-queueMandates").locator("td").first()).toHaveText(/^\d+\+?$/);

  await page.getByTestId("waiting-queueAssetClaims").getByRole("link").click();
  await page.waitForURL("**/admin/assets");
  await expect(nav.getByRole("link", { name: "ການແຈ້ງສິດຊັບສິນ" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("queue-asset-claims")).toBeAttached();

  await nav.getByRole("link", { name: "ລະບົບ" }).click();
  await page.waitForURL("**/admin/platform");
  await expect(page.getByTestId("reference-data")).toBeAttached();
});

test("a desk page loads once when the sidebar appears after it (WP-0123)", async ({ page }) => {
  // /bff/me is asked by the site header, then the page's access check, then the sidebar (effects run in tree order,
  // children first). Let the first two answer and hold the sidebar's: the page must not remount and fetch again.
  let me = 0;
  await page.route(/\/bff\/me$/, async (route) => {
    if (me++ > 1) await new Promise((done) => setTimeout(done, 1500));
    return route.continue();
  });
  const loads: string[] = [];
  page.on("request", (r) => { if (/\/bff\/admin\/asset-claims\?status=CLAIMED$/.test(r.url())) loads.push(r.url()); });
  await signIn(page, "admin.test", "/admin/assets");
  await expect(page.getByTestId("staff-nav")).toBeVisible();
  await expect(page.getByTestId("queue-asset-claims")).toBeAttached();
  await page.waitForLoadState("networkidle");
  expect(loads).toHaveLength(1);
});

test("the asset register filters in the URL and opens an audited record", async ({ page }) => {
  await signIn(page, "admin.test", "/admin/register");               // WP-0122
  await expect(page.getByTestId("register").or(page.getByTestId("register-empty"))).toBeVisible();
  await page.getByTestId("filter-asset_type").selectOption("LAND");
  await page.waitForURL("**/admin/register?asset_type=LAND");
  const first = page.getByTestId("register").locator("tbody tr").first().getByRole("link");
  if (await first.count()) {
    await first.click();
    await page.waitForURL(/\/admin\/register\/[0-9a-f-]{36}$/);
    await expect(page.getByTestId("record-parties")).toBeVisible();
    await page.goBack();
    await page.waitForURL("**/admin/register?asset_type=LAND");        // Back keeps the filter
  }
});

test("a valuer's sidebar holds only the valuation desks", async ({ page }) => {
  await signIn(page, "valuer.test", "/valuer");
  const nav = page.getByTestId("staff-nav");
  await expect(nav.getByRole("link")).toHaveCount(2);
  await nav.getByRole("link", { name: "ຫຼັກຖານລາຄາຕະຫຼາດ" }).click();
  await page.waitForURL("**/valuer/market");
  await expect(nav.getByRole("link", { name: "ຫຼັກຖານລາຄາຕະຫຼາດ" })).toHaveAttribute("aria-current", "page");
});

test("a customer gets no staff sidebar and every admin route stays closed", async ({ page }) => {
  await signIn(page, "noy.test", "/admin/platform");
  await expect(page.getByTestId("admin-only")).toBeVisible();
  await expect(page.getByTestId("staff-nav")).toHaveCount(0);
  await page.goto("/admin/verification");
  await expect(page.getByTestId("admin-only")).toBeVisible();
});
