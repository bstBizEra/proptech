import { expect, test, type Page } from "@playwright/test";

// WP-0167: Home answers "what do I do now?" with one next step per property, and the menu has five parts.
// Real Keycloak, BFF and API.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");

async function api<T>(page: Page, path: string, body?: unknown, method = "POST"): Promise<T> {
  return page.evaluate(async ({ path, body, method }) => {
    const r = await fetch(path.startsWith("/") ? path : `/bff/${path}`, body === undefined ? undefined : {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
    return r.status === 204 ? null : r.json();
  }, { path, body, method }) as Promise<T>;
}

test("home shows each property's next step and opens it", async ({ page }) => {
  // The front page's visit counter takes 30 an hour from one address, and the other tests use nearly all of them.
  await page.route("**/api/v1/funnel/*", (route) => route.abort());
  await page.goto("/");
  await page.getByRole("navigation").getByRole("link", { name: "ເຂົ້າສູ່ລະບົບ" }).click();
  await page.locator("#username").fill("somchai.test");
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL("http://localhost:3000/home");

  // After the logo, the five parts in order; each opens its page and is marked there.
  const tabs = page.locator("header nav").first().getByRole("link");
  await expect.poll(async () => (await tabs.allTextContents()).slice(1, 6)).toEqual(
    ["ໜ້າຫຼັກ", "ຊັບສິນຂອງຂ້ອຍ", "ຂາຍ ແລະ ໃຫ້ເຊົ່າ", "ລາຄາທີ່ດິນ", "ບໍລິສັດ"]);
  await expect(page.getByTestId("home-link")).toHaveAttribute("aria-current", "page");
  await page.getByTestId("sell-link").click();
  await page.waitForURL("**/my-posts");
  await expect(page.getByTestId("sell-link")).toHaveAttribute("aria-current", "page");

  for (const c of await api<{ document: string; version: string; accepted: boolean }[]>(page, "consents"))
    if (!c.accepted) await api(page, "consents", { document: c.document, version: c.version });
  const me = await api<{ party_id: string }>(page, "profile", { name_lo: "ທ້າວ ສົມໃຈ ທົດສອບ", phone: "020 5555 0167" }, "PUT");
  type Unit = { id: string; name_lo: string };
  const province = (await api<Unit[]>(page, "/api/v1/reference/provinces")).find((u) => u.name_lo === "ຈຳປາສັກ")!;
  const district = (await api<Unit[]>(page, `/api/v1/reference/provinces/${province.id}/districts`)).find((u) => u.name_lo === "ໂຂງ")!;
  // No point on the map: after the deed and its photo, that is what this record still needs.
  const asset = await api<{ id: string; asset_code: string }>(page, "assets", {
    holder_party_id: me.party_id, my_role: "OWNER", asset_type: "LAND",
    location: { province_id: province.id, district_id: district.id, village_missing_reason: "NO_VILLAGE_DATA" }, title: null });

  await page.goto("/home");
  const row = page.getByTestId("home-property").filter({ hasText: asset.asset_code });
  await expect(row).toContainText("0 / 5");
  await row.getByRole("link", { name: "ເພີ່ມຂໍ້ມູນໃບຕາດິນ" }).click();
  await page.waitForURL(`**/assets/${asset.id}#deed`);
  await expect(page.locator("#deed")).toBeInViewport();
});
