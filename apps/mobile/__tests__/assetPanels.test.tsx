/**
 * Mobile asset details, site facts and buildings (WP-0084, rest of gap G7): the same rules as the web
 * panels — empty means unknown and goes as null, every save names the version it read (If-Match),
 * and an archived asset shows the panels read-only. Real shared client, form rules and i18n; mocked:
 * session, router and the API (in-memory, contract shapes).
 */
import { t } from "@proptech/i18n";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Linking } from "react-native";

import { AssetScreen } from "../src/property/AssetScreen";

// AssetScreen opens the map picker to correct the place (WP-0142); the map itself is covered by LocationPickerScreen.test.
jest.mock("../src/LocationPickerScreen", () => ({ LocationPickerScreen: () => null }));
jest.mock("../src/auth/AuthProvider", () => ({ useAuth: () => ({ status: "signedIn", getAccessToken: mockGetToken }) }));
const mockGetToken = async () => "tok-1";
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));

const lo = (k: Parameters<typeof t>[1]) => t("lo", k);
const part = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const ASSET = "aaaaaaaa-0000-0000-0000-000000000002";
type Call = { method: string; path: string; body: Record<string, unknown> | null; ifMatch: string | null };
let calls: Call[];
let state: { type: string; archived: boolean; buildings: Record<string, unknown>[]; conflict: boolean };

const json = (status: number, body: unknown) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const unit = (id: string, name_lo: string) => ({ id, code: id, name_lo, name_en: null, level: "x" });
const NO_FACTS = { frontage_m: null, depth_m: null, road_access: null, road_width_m: null, utility_electricity: null,
  utility_water: null, utility_drainage: null, utility_internet: null, land_use: null };
const asset = (extra: Record<string, unknown> = {}) => ({
  id: ASSET, asset_code: "PT-000002", asset_type: state.type, nickname: null, onboarding_source: "MANUAL", ltd_display: null,
  deed_area_sqm: null, province: unit("pv", "ຈຳປາສັກ"), district: unit("ds", "ໂຂງ"), village: null,
  my_relationships: [{ id: "r1", party_id: "p1", party_name_lo: "ນາງ ນ້ອຍ", role: "OWNER", status: "CLAIMED" }],
  created_at: "2026-10-28T12:00:00Z", point: null, location_source: "MANUAL", village_missing_reason: "NO_VILLAGE_DATA",
  status: state.archived ? "ARCHIVED" : "ACTIVE", record_version: 3, source_url: "https://www.facebook.com/p/1", source_note: null,
  site_facts: NO_FACTS, relationships: [], title: null, ...extra,
});
const building = (id: string, extra: Record<string, unknown> = {}) => ({
  id, building_type: "HOUSE", name: "Main", condition: "GOOD", construction_year: 2015, renovation_year: null, floor_count: 2,
  gross_floor_area_sqm: "180.00", usable_area_sqm: null, footprint_area_sqm: null, completion_percent: null, record_version: 7, ...extra,
});

beforeEach(() => {
  calls = [];
  state = { type: "LAND_AND_BUILDING", archived: false, buildings: [building("b1")], conflict: false };
  globalThis.fetch = jest.fn(async (req: Request) => {
    const url = new URL(req.url);
    const path = url.pathname.replace("/api/v1", "");
    const text = await req.text();
    const body = text ? JSON.parse(text) : null;
    calls.push({ method: req.method, path, body, ifMatch: req.headers.get("If-Match") });
    const route = `${req.method} ${path}`;
    if (route === "GET /me") return json(200, { account_id: "a", status: "ACTIVE", preferred_language: "lo", roles: [], contact_verified: true });
    if (route === `GET /assets/${ASSET}`) return json(200, asset());
    if (route === `PATCH /assets/${ASSET}`) return json(200, asset(body));
    if (route === `PUT /assets/${ASSET}/site-facts`) return json(200, asset({ site_facts: body }));
    if (route === `GET /assets/${ASSET}/buildings`) return json(200, state.buildings);
    if (route === `POST /assets/${ASSET}/buildings`) {
      state.buildings = [...state.buildings, building("b2", body)]; return json(201, state.buildings.at(-1));
    }
    if (route === `PUT /assets/${ASSET}/buildings/b1`) {
      if (state.conflict) { state.buildings = [building("b1", { name: "Changed elsewhere", record_version: 8 })]; return json(412, { detail: { code: "ASSET_VERSION_CONFLICT" } }); }
      state.buildings = [building("b1", body)]; return json(200, state.buildings[0]);
    }
    if (route === `POST /assets/${ASSET}/buildings/b1/remove`) { state.buildings = []; return json(200, building("b1")); }
    if (route === "GET /documents") return json(200, []);
    return json(500, { detail: `unexpected ${route}` });
  }) as unknown as typeof fetch;
});

const callTo = (method: string, path: string) => calls.find((c) => c.method === method && c.path === path);

test("details: shows the type and source, and saves type, name and source with the record version", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
  await render(<AssetScreen id={ASSET} />);
  const details = await screen.findByTestId("asset-details");
  expect(within(details).getByTestId("details-type-value")).toHaveTextContent(lo("atype_LAND_AND_BUILDING"));
  await fireEvent.press(within(details).getByTestId("source-url"));
  expect(open).toHaveBeenCalledWith("https://www.facebook.com/p/1");

  await fireEvent.press(within(details).getByTestId("edit-details"));
  await fireEvent.press(screen.getByTestId("details-type-CONDO"));
  await fireEvent.changeText(screen.getByTestId("details-nickname"), "  Riverside  ");
  await fireEvent.changeText(screen.getByTestId("details-source-url"), "facebook.com/p/2");
  expect(screen.getByTestId("details-source-url-error")).toHaveTextContent(lo("errSourceUrl"));
  expect(screen.getByTestId("save-details")).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId("details-source-url"), "https://www.facebook.com/p/2");
  await fireEvent.changeText(screen.getByTestId("details-asking-price"), "0");                  // WP-0150
  expect(screen.getByTestId("details-asking-price-error")).toHaveTextContent(lo("errAskingPrice"));
  expect(screen.getByTestId("save-details")).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId("details-asking-price"), "25,000");
  await fireEvent.press(screen.getByTestId("details-asking-currency-USD"));
  await fireEvent.press(screen.getByTestId("save-details"));
  expect(await screen.findByTestId("asset-message")).toHaveTextContent(part(lo("saved")));
  expect(callTo("PATCH", `/assets/${ASSET}`)).toMatchObject({ ifMatch: '"3"',
    body: { asset_type: "CONDO", nickname: "Riverside", source_url: "https://www.facebook.com/p/2", source_note: null,
      asking_price: "25000", asking_currency: "USD" } });
});

test("site facts: unknown stays null, a zero length is refused, answers save with the record version", async () => {
  await render(<AssetScreen id={ASSET} />);
  const facts = await screen.findByTestId("site-facts");
  expect(within(facts).getByTestId("sf-frontage")).toHaveTextContent(lo("notKnown"));
  await fireEvent.press(within(facts).getByTestId("edit-site-facts"));
  await fireEvent.changeText(screen.getByTestId("sf-frontage_m"), "0");
  expect(screen.getByTestId("save-site-facts")).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId("sf-frontage_m"), "12.5");
  await fireEvent.press(screen.getByTestId("sf-road_access-PAVED_SECONDARY"));
  await fireEvent.press(screen.getByTestId("sf-utility_electricity-YES"));
  await fireEvent.press(screen.getByTestId("save-site-facts"));
  await waitFor(() => expect(screen.getByTestId("sf-frontage")).toHaveTextContent(/12\.5 m/));
  expect(callTo("PUT", `/assets/${ASSET}/site-facts`)).toMatchObject({ ifMatch: '"3"', body: { ...NO_FACTS,
    frontage_m: 12.5, road_access: "PAVED_SECONDARY", utility_electricity: "YES" } });
  expect(screen.getByTestId("sf-view-utility_electricity")).toHaveTextContent(lo("sfYes"));
});

test("buildings: add, edit with the building's version, and remove with a reason", async () => {
  await render(<AssetScreen id={ASSET} />);
  expect(await screen.findByTestId("building-b1")).toHaveTextContent(part(lo("btype_HOUSE")));
  await fireEvent.press(screen.getByTestId("add-building"));
  await fireEvent.press(screen.getByTestId("bld-type-SHOPHOUSE"));
  await fireEvent.changeText(screen.getByTestId("bld-floor_count"), "3");
  await fireEvent.press(screen.getByTestId("save-building"));
  expect(await screen.findByTestId("building-b2")).toHaveTextContent(part(lo("btype_SHOPHOUSE")));
  expect(callTo("POST", `/assets/${ASSET}/buildings`)!.body).toMatchObject({ building_type: "SHOPHOUSE", floor_count: 3,
    name: null, condition: null, construction_year: null });

  await fireEvent.press(screen.getByTestId("edit-building-b1"));
  await fireEvent.changeText(screen.getByTestId("bld-name"), "Annex");
  await fireEvent.press(screen.getByTestId("save-building"));
  await waitFor(() => expect(screen.getByTestId("building-b1")).toHaveTextContent(/Annex/));
  expect(callTo("PUT", `/assets/${ASSET}/buildings/b1`)).toMatchObject({ ifMatch: '"7"', body: { name: "Annex", floor_count: 2 } });

  await fireEvent.press(screen.getByTestId("remove-building-b1"));
  expect(screen.getByTestId("confirm-remove-building")).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId("building-remove-reason"), "Demolished");
  await fireEvent.press(screen.getByTestId("confirm-remove-building"));
  expect(await screen.findByTestId("no-buildings")).toBeOnTheScreen();
  expect(callTo("POST", `/assets/${ASSET}/buildings/b1/remove`)).toMatchObject({ ifMatch: '"7"', body: { reason: "Demolished" } });
});

test("buildings: a stale edit closes the form, says so, and reloads the list", async () => {
  state.conflict = true;
  await render(<AssetScreen id={ASSET} />);
  await fireEvent.press(await screen.findByTestId("edit-building-b1"));
  await fireEvent.changeText(screen.getByTestId("bld-name"), "Mine");
  await fireEvent.press(screen.getByTestId("save-building"));
  expect(await screen.findByTestId("buildings-notice")).toHaveTextContent(part(lo("errVersionConflict")));
  await waitFor(() => expect(screen.getByTestId("building-b1")).toHaveTextContent(/Changed elsewhere/));
  expect(screen.queryByTestId("save-building")).toBeNull();
});

test("a plain land asset has no buildings panel", async () => {
  state.type = "LAND";
  await render(<AssetScreen id={ASSET} />);
  expect(await screen.findByTestId("site-facts")).toBeOnTheScreen();
  expect(screen.queryByTestId("buildings")).toBeNull();
});

test("an archived asset shows details, site facts and buildings read-only", async () => {
  state.archived = true;
  await render(<AssetScreen id={ASSET} />);
  expect(await screen.findByTestId("building-b1")).toBeOnTheScreen();
  expect(screen.getByTestId("asset-details")).toBeOnTheScreen();
  for (const id of ["edit-details", "edit-site-facts", "add-building", "edit-building-b1", "remove-building-b1"]) {
    expect(screen.queryByTestId(id)).toBeNull();
  }
});
