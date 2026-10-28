import { expect, test, type Page } from "@playwright/test";

const THAT_LUANG = { latitude: 17.9757, longitude: 102.6331 };

async function mapReady(page: Page) {
  await page.waitForFunction(() => {
    const map = (window as unknown as { __proptechMap?: { loaded(): boolean } }).__proptechMap;
    return Boolean(map?.loaded());
  });
}

async function clickMapAt(page: Page, lat: number, lon: number) {
  // Fire the same click MapLibre would emit for a tap at this coordinate.
  await page.evaluate(([la, lo]) => {
    const map = (window as unknown as { __proptechMap: { project(p: [number, number]): { x: number; y: number }; getCanvas(): HTMLCanvasElement; jumpTo(o: object): void } }).__proptechMap;
    map.jumpTo({ center: [lo, la], zoom: 9 });
    const p = map.project([lo, la]);
    const rect = map.getCanvas().getBoundingClientRect();
    const opts = { bubbles: true, clientX: rect.left + p.x, clientY: rect.top + p.y, button: 0 };
    const canvas = map.getCanvas();
    canvas.dispatchEvent(new MouseEvent("mousedown", opts));
    canvas.dispatchEvent(new MouseEvent("mouseup", opts));
    canvas.dispatchEvent(new MouseEvent("click", opts));
  }, [lat, lon] as const);
}

test("cascading selection in Lao, then confirm without village data", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "ເລືອກທີ່ຕັ້ງຊັບສິນ" })).toBeVisible();
  await page.getByLabel("ແຂວງ").selectOption({ label: "ຈຳປາສັກ" });
  await expect(page.getByLabel("ເມືອງ").locator("option")).toHaveCount(11); // placeholder + 10 districts
  await page.getByLabel("ເມືອງ").selectOption({ label: "Khong (EN)" });
  await expect(page.getByTestId("no-villages")).toBeVisible();
  await page.getByRole("button", { name: "ຢືນຢັນທີ່ຕັ້ງ" }).click();
  await expect(page.getByTestId("confirmed")).toContainText('"village_missing_reason": "NO_VILLAGE_DATA"');
});

test("map pick suggests, user accepts, then confirms", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Switch language" }).click();
  await mapReady(page);
  await clickMapAt(page, 17.9757, 102.6331);
  const suggestion = page.getByTestId("suggestion");
  await expect(suggestion).toContainText("Vientiane Capital › Xaysetha");
  // Selection is untouched until the user accepts.
  await expect(page.getByLabel("Province")).toHaveValue("");
  await suggestion.getByRole("button", { name: "Use this location" }).click();
  await expect(page.getByLabel("District").locator("option:checked")).toHaveText("Xaysetha");
  await page.getByRole("button", { name: "Confirm location" }).click();
  await expect(page.getByTestId("confirmed")).toContainText('"point_source": "MAP"');
});

test("GPS position outside Laos is rejected with a message", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 51.5, longitude: -0.12 });
  await page.goto("/");
  await page.getByRole("button", { name: "ໃຊ້ທີ່ຕັ້ງຂອງຂ້ອຍ" }).click();
  await expect(page.getByTestId("locate-error")).toHaveText("ຈຸດນີ້ຢູ່ນອກ ສປປ ລາວ.");
});

test("GPS inside Laos produces a suggestion and the confirm stays locked until accepted", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(THAT_LUANG);
  await page.goto("/");
  await page.getByRole("button", { name: "ໃຊ້ທີ່ຕັ້ງຂອງຂ້ອຍ" }).click();
  await expect(page.getByTestId("suggestion")).toBeVisible();
  await expect(page.getByRole("button", { name: "ຢືນຢັນທີ່ຕັ້ງ" })).toBeDisabled();
});
