import { expect, test, type Page } from "@playwright/test";

const THAT_LUANG = { latitude: 17.9757, longitude: 102.6331 };

async function mapReady(page: Page) {
  await page.waitForFunction(() => {
    const map = (window as unknown as { __proptechMap?: { loaded(): boolean } }).__proptechMap;
    return Boolean(map?.loaded());
  });
}

/**
 * The browser's own record of reference-API traffic (WP-0037 evidence): CI run 42060469359 showed "Finding
 * location…" with no /reference/locate request reaching the API, and the server logs cannot say whether the
 * browser sent it, the proxy dropped it, or it was still pending. On failure this record goes into the error.
 */
function recordReferenceTraffic(page: Page) {
  const t0 = Date.now();
  const log: string[] = [];
  const at = () => `+${((Date.now() - t0) / 1000).toFixed(2)}s`;
  const mine = (url: string) => url.includes("/api/v1/reference/");
  page.on("request", (r) => { if (mine(r.url())) log.push(`${at()} → ${r.method()} ${new URL(r.url()).pathname}${new URL(r.url()).search}`); });
  page.on("requestfinished", async (r) => {
    if (mine(r.url())) log.push(`${at()} ← ${(await r.response())?.status() ?? "?"} ${new URL(r.url()).pathname}`);
  });
  page.on("requestfailed", (r) => { if (mine(r.url())) log.push(`${at()} ✗ ${r.failure()?.errorText ?? "failed"} ${new URL(r.url()).pathname}`); });
  return async <T>(check: () => Promise<T>): Promise<T> => {
    try {
      return await check();
    } catch (e) {
      throw new Error(`${(e as Error).message}\n\nReference API traffic seen by the browser:\n${log.join("\n") || "(none)"}`);
    }
  };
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
  await page.goto("/locate");
  await expect(page.getByRole("heading", { name: "ເລືອກທີ່ຕັ້ງຊັບສິນ" })).toBeVisible();
  await page.getByLabel("ແຂວງ").selectOption({ label: "ຈຳປາສັກ" });
  await expect(page.getByLabel("ເມືອງ").locator("option")).toHaveCount(11); // placeholder + 10 districts
  await page.getByLabel("ເມືອງ").selectOption({ label: "ໂຂງ" });            // COD-AB Lao name (WP-0041), was "Khong (EN)"
  await expect(page.getByTestId("no-villages")).toBeVisible();
  await page.getByRole("button", { name: "ຢືນຢັນທີ່ຕັ້ງ" }).click();
  await expect(page.getByTestId("confirmed-place")).toHaveText("ໂຂງ, ຈຳປາສັກ · ຍັງບໍ່ມີຂໍ້ມູນບ້ານສຳລັບເມືອງນີ້");   // WP-0140: words, not JSON
});

test("map pick suggests, user accepts, then confirms", async ({ page }) => {
  const traced = recordReferenceTraffic(page);
  await page.goto("/locate");
  await page.getByRole("banner").getByRole("button", { name: "English" }).click();
  await mapReady(page);
  await clickMapAt(page, 17.9757, 102.6331);
  const suggestion = page.getByTestId("suggestion");
  await traced(() => expect(suggestion).toContainText("Vientiane Capital › Xaysetha"));
  // Selection is untouched until the user accepts.
  await expect(page.getByLabel("Province")).toHaveValue("");
  await suggestion.getByRole("button", { name: "Use this location" }).click();
  await expect(page.getByLabel("District").locator("option:checked")).toHaveText("Xaysetha");
  await page.getByRole("button", { name: "Confirm location" }).click();
  await expect(page.getByTestId("confirmed-point")).toContainText("picked on the map");
});

test("a refused location permission is explained instead of doing nothing (WP-0038)", async ({ page }) => {
  // No geolocation permission granted: the browser refuses, and the picker says so.
  await page.goto("/locate");
  await page.getByRole("button", { name: "ໃຊ້ທີ່ຕັ້ງຂອງຂ້ອຍ" }).click();
  await expect(page.getByTestId("locate-error")).toHaveText(/^BizProp\+ ບໍ່ໄດ້ຮັບອະນຸຍາດໃຫ້ໃຊ້ທີ່ຕັ້ງຂອງທ່ານ/);
});

test("GPS position outside Laos is rejected with a message", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 51.5, longitude: -0.12 });
  await page.goto("/locate");
  await page.getByRole("button", { name: "ໃຊ້ທີ່ຕັ້ງຂອງຂ້ອຍ" }).click();
  await expect(page.getByTestId("locate-error")).toHaveText("ຈຸດນີ້ຢູ່ນອກ ສປປ ລາວ.");
});

test("GPS inside Laos produces a suggestion and the confirm stays locked until accepted", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(THAT_LUANG);
  await page.goto("/locate");
  await page.getByRole("button", { name: "ໃຊ້ທີ່ຕັ້ງຂອງຂ້ອຍ" }).click();
  await expect(page.getByTestId("suggestion")).toBeVisible();
  await expect(page.getByRole("button", { name: "ຢືນຢັນທີ່ຕັ້ງ" })).toBeDisabled();
});
