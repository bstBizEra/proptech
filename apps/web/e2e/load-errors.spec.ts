import { expect, test, type Page, type Route } from "@playwright/test";

// WP-0040: a failed BFF load is shown with Try again - never "Loading…" forever, never an empty list. Real Keycloak,
// BFF, API and PostGIS; the browser fails chosen BFF calls once (as the BFF answers after its WP-0039 deadline),
// then lets them through, so Try again recovers against the real API. Desktop only.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");

const TIMEOUT = { status: 504, contentType: "application/json", body: JSON.stringify({ detail: "upstream timeout" }) };
const DOWN = { status: 502, contentType: "application/json", body: JSON.stringify({ detail: "upstream unavailable" }) };

async function signIn(page: Page, username: string, returnTo: string) {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`http://localhost:3000${returnTo}`);
}

/** Fail the matching GET once with `answer`, then pass every later call through to the real BFF. */
async function failOnce(page: Page, url: RegExp, answer: typeof TIMEOUT) {
  let failed = false;
  await page.route(url, (route: Route) => {
    if (!failed && route.request().method() === "GET") { failed = true; return route.fulfill(answer); }
    return route.continue();
  });
}

test("a timed-out claims queue says so and recovers on Try again, instead of looking empty", async ({ page }) => {
  await failOnce(page, /\/bff\/admin\/asset-claims\?status=CLAIMED$/, TIMEOUT);
  await signIn(page, "admin.test", "/admin/assets");
  const error = page.getByTestId("claims-load-error");
  await expect(error).toContainText("ບໍ່ສາມາດໂຫຼດຂໍ້ມູນນີ້ໄດ້.");          // loadFailed
  await expect(error).toContainText("ເຊີບເວີໃຊ້ເວລາຕອບດົນເກີນໄປ");          // errTimeout (BFF 504)
  const queue = page.getByRole("heading", { name: /ການແຈ້ງສິດໃນຊັບສິນທີ່ລໍຖ້າການກວດສອບ/ });
  await expect(queue).not.toContainText("(");                              // no count: nothing claimed as loaded
  await expect(queue.locator("xpath=..").getByText("ບໍ່ມີລາຍການລໍຖ້າ.")).toHaveCount(0);   // not "queue empty"
  await error.getByTestId("claims-load-error-retry").click();
  await expect(error).toHaveCount(0);
  await expect(queue).toContainText(/\(\d+\)/);                           // the real queue, loaded
});

test("a customer's asset list that cannot be reached is not shown as 'no assets'", async ({ page }) => {
  await failOnce(page, /\/bff\/assets$/, DOWN);
  await signIn(page, "noy.test", "/assets");
  const error = page.getByTestId("assets-load-error");
  await expect(error).toContainText("ບໍ່ສາມາດເຊື່ອມຕໍ່ເຊີບເວີໄດ້");           // networkError (BFF 502)
  await expect(page.getByTestId("no-assets")).toHaveCount(0);
  await error.getByRole("button", { name: "ລອງໃໝ່" }).click();
  await expect(error).toHaveCount(0);
});

test("a company list that cannot be reached says so and recovers, instead of breaking the page (WP-0103)", async ({ page }) => {
  await failOnce(page, /\/bff\/organizations$/, DOWN);
  await signIn(page, "noy.test", "/organizations");
  const error = page.getByTestId("orgs-load-error");
  await expect(error).toContainText("ບໍ່ສາມາດເຊື່ອມຕໍ່ເຊີບເວີໄດ້");           // networkError (BFF 502)
  await expect(page.getByTestId("no-orgs")).toHaveCount(0);                // not "no companies"
  await expect(page.locator("#legal_name_lo")).toBeVisible();              // the register form still works
  await error.getByTestId("orgs-load-error-retry").click();
  await expect(error).toHaveCount(0);
});

test("the profile form cannot be saved over a profile that failed to load", async ({ page }) => {
  await failOnce(page, /\/bff\/profile$/, TIMEOUT);
  await signIn(page, "noy.test", "/profile");
  const error = page.getByTestId("profile-load-error");
  await expect(error).toBeVisible();
  const save = page.getByRole("button", { name: "ບັນທຶກ", exact: true });
  await expect(save).toBeDisabled();                                       // an empty form would erase the profile
  await error.getByTestId("profile-load-error-retry").click();
  await expect(error).toHaveCount(0);
  await expect(page.locator("#name_lo")).not.toHaveValue("");              // the real profile, loaded
});

// WP-0094: a failed write is said out loud, not dropped (BPP-UI-001 UI-D20).
test("a language change that is not saved says so and keeps the previous language", async ({ page }) => {
  let failed = false;
  await page.route(/\/bff\/me$/, (route: Route) => {
    if (!failed && route.request().method() === "PATCH") { failed = true; return route.fulfill(TIMEOUT); }
    return route.continue();
  });
  await signIn(page, "noy.test", "/account");
  // The header has its own language switch (WP-0112); the account preference is the one in the page.
  const lo = page.getByRole("main").getByRole("button", { name: "ລາວ" });
  const en = page.getByRole("main").getByRole("button", { name: "English" });
  await expect(page.getByTestId("account")).toBeVisible();
  const before = (await lo.getAttribute("aria-pressed")) === "true" ? lo : en;
  const other = before === lo ? en : lo;
  await other.click();
  const error = page.getByTestId("language-save-error");
  await expect(error).toContainText("ການປ່ຽນແປງຂອງທ່ານຍັງບໍ່ໄດ້ບັນທຶກ.");   // notSaved
  await expect(error).toContainText("ເຊີບເວີໃຊ້ເວລາຕອບດົນເກີນໄປ");          // errTimeout (BFF 504)
  await expect(before).toHaveAttribute("aria-pressed", "true");            // the old value stays selected
  await expect(other).toBeEnabled();
});

test("'mark all as read' that is not saved says so and keeps the list unread", async ({ page }) => {
  const inbox = { unread: 1, items: [{ id: "00000000-0000-4000-8000-000000000001", kind: "ASSET_CLAIM_DECIDED",
    outcome: "VERIFIED", link_type: null, link_id: null, read: false, created_at: "2026-12-01T00:00:00Z" }] };
  await page.route(/\/bff\/notifications$/, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(inbox) }));
  await page.route(/\/bff\/notifications\/read-all$/, (route: Route) => route.fulfill(DOWN));
  await signIn(page, "noy.test", "/notifications");
  await page.getByTestId("mark-all-read").click();
  const error = page.getByTestId("mark-read-error");
  await expect(error).toContainText("ການປ່ຽນແປງຂອງທ່ານຍັງບໍ່ໄດ້ບັນທຶກ.");   // notSaved
  await expect(page.getByTestId("notification-ASSET_CLAIM_DECIDED-VERIFIED")).toHaveAttribute("data-read", "false");
  await expect(page.getByTestId("mark-all-read")).toBeVisible();
});
