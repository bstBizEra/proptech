import { expect, test, type Page } from "@playwright/test";

// WP-0166: a person types a detail once. A post and a price opened from a property start from its record, contact
// details start from the profile, and a saved place opens in the picker as it was saved. Real Keycloak, BFF and API.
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

test("a property's details are not typed again to sell it, price it or move it", async ({ page }) => {
  await page.goto("/auth/login?returnTo=%2Fassets");
  await page.locator("#username").fill("somchai.test");
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL("http://localhost:3000/assets");

  for (const c of await api<{ document: string; version: string; accepted: boolean }[]>(page, "consents"))
    if (!c.accepted) await api(page, "consents", { document: c.document, version: c.version });
  const me = await api<{ party_id: string }>(page, "profile", { name_lo: "ທ້າວ ສົມໃຈ ທົດສອບ", phone: "020 5555 0166" }, "PUT");
  type Unit = { id: string; name_lo: string };
  const province = (await api<Unit[]>(page, "/api/v1/reference/provinces")).find((u) => u.name_lo === "ຈຳປາສັກ")!;
  const district = (await api<Unit[]>(page, `/api/v1/reference/provinces/${province.id}/districts`)).find((u) => u.name_lo === "ໂຂງ")!;
  const asset = await api<{ id: string; asset_code: string }>(page, "assets", {
    holder_party_id: me.party_id, my_role: "OWNER", asset_type: "LAND", asking_price: "500000000", asking_currency: "LAK",
    location: { province_id: province.id, district_id: district.id, village_missing_reason: "NO_VILLAGE_DATA",
      point: { lat: 14.12, lon: 105.85 }, point_source: "MAP" },
    title: { ltd_number: `${String(Date.now()).slice(-6)} 17 003 0166`, titleholder: { name_lo: "ທ້າວ ສົມໃຈ ທົດສອບ", is_registrant: true },
      right_type: "SOLE", deed_area_sqm: "500" } });

  // Sell it: everything the record and the profile hold is there; the consent to publish the contact is not.
  await page.goto(`/assets/${asset.id}`);
  await page.getByRole("link", { name: "ຂາຍ ຫຼື ໃຫ້ເຊົ່າ" }).click();
  const post = page.getByTestId("post-form");
  await expect(post.getByTestId("filled-from")).toContainText(asset.asset_code);
  await expect(post.getByLabel("ແຂວງ *")).toHaveValue(province.id);
  await expect(post.getByLabel("ເມືອງ *")).toHaveValue(district.id);
  await expect(post.getByLabel("ເນື້ອທີ່ (ມ²)")).toHaveValue("500");
  await expect(post.getByLabel("ລາຄາ", { exact: true })).toHaveValue("500000000");
  await expect(post.getByLabel("ຊື່ຜູ້ຕິດຕໍ່ *")).toHaveValue("ທ້າວ ສົມໃຈ ທົດສອບ");
  await expect(post.getByLabel("ເບີໂທຕິດຕໍ່ *")).toHaveValue(/5555 ?0166$/);
  await expect(post.getByRole("checkbox")).not.toBeChecked();

  // Price it: the same place, and the asking price per m².
  await page.goto(`/assets/${asset.id}`);
  await page.getByRole("link", { name: "ເພີ່ມລາຄາ" }).click();
  const price = page.getByTestId("price-form");
  await expect(price.locator("#pc-district")).toHaveValue(district.id);
  await expect(price.locator("#pc-unit_price")).toHaveValue("1000000");
  await expect(price.locator("#pc-price_basis")).toHaveValue("ASKING");

  // Correct the place: it opens as saved, and confirming it unchanged keeps the point.
  await page.goto(`/assets/${asset.id}`);
  await page.getByTestId("edit-location").click();
  const place = page.getByTestId("location-editor");
  await expect(place.locator("#province")).toHaveValue(province.id);
  await expect(place.locator("#district")).toHaveValue(district.id);
  await place.getByRole("button", { name: "ຢືນຢັນທີ່ຕັ້ງ" }).click();
  await expect(place).toHaveCount(0);
  await expect(page.getByTestId("asset-point")).toContainText("14.120000, 105.850000");
});
