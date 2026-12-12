/**
 * Screen-level test: shared reducer + client + i18n wired through the real RN screen.
 * Native-only pieces (MapLibre view, native picker, GPS) are replaced by thin stubs;
 * the API is served by a fake fetch with the same JSON shapes as the OpenAPI contract.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { t } from "@proptech/i18n";

import { LocationPickerScreen } from "../src/LocationPickerScreen";

jest.mock("@maplibre/maplibre-react-native", () => {
  const { View } = jest.requireActual("react-native");
  return {
    Map: ({ children, testID, onPress }: { children: React.ReactNode; testID: string; onPress: unknown }) =>
      <View testID={testID} onPress={onPress}>{children}</View>,
    Camera: () => null,
    GeoJSONSource: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    Layer: () => null,
  };
});

jest.mock("@react-native-picker/picker", () => {
  const { Text, View } = jest.requireActual("react-native");
  const Picker = ({ children, testID, onValueChange, enabled }: {
    children: React.ReactNode; testID: string; onValueChange: unknown; enabled?: boolean;
  }) => <View testID={testID} onValueChange={onValueChange} accessibilityState={{ disabled: enabled === false }}>{children}</View>;
  Picker.Item = ({ label }: { label: string }) => <Text>{label}</Text>;
  return { Picker };
});

jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3, High: 4 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: "granted" })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: 51.5, longitude: -0.12 } })),
}));

const VT = { id: "p-vt", code: "01", name_lo: "ນະຄອນຫຼວງວຽງຈັນ", name_en: "Vientiane Capital", verification_status: "UNVERIFIED" };
const CH = { id: "p-ch", code: "16", name_lo: "ຈຳປາສັກ", name_en: "Champasak", verification_status: "UNVERIFIED" };
const XS = { id: "d-xs", code: null, name_lo: null, name_en: "Xaysetha", verification_status: "UNVERIFIED" };
const V1 = { id: "v-1", code: "0001", name_lo: "ບ້ານທົດສອບ ໜຶ່ງ", name_en: "Test Village One", verification_status: "UNVERIFIED", subdistrict_id: null, has_boundary: false };
const EMPTY_FC = { type: "FeatureCollection", features: [] };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const p = url.pathname;
    if (p.endsWith("/reference/provinces")) return json([VT, CH]);
    if (p.endsWith("/reference/boundaries")) return json(EMPTY_FC);
    if (p.endsWith(`/provinces/${VT.id}/districts`)) return json([XS]);
    if (p.endsWith(`/districts/${XS.id}/villages`)) return json([V1]);
    if (p.endsWith("/reference/locate")) {
      if (Number(url.searchParams.get("lat")) > 30) return json({ detail: "point is outside the Lao PDR" }, 422);
      return json({ province: VT, district: XS, village: V1, village_match: "NEAREST_POINT", village_distance_m: 120.5 });
    }
    return json({ detail: "not found" }, 404);
  }) as unknown as typeof fetch;
});

test("renders Lao-first and loads provinces", async () => {
  await render(<LocationPickerScreen />);
  expect(screen.getByText("ເລືອກທີ່ຕັ້ງຊັບສິນ")).toBeOnTheScreen();
  expect(await screen.findByText("ຈຳປາສັກ")).toBeOnTheScreen();
});

test("map tap → suggestion → accept → choose village → confirm", async () => {
  await render(<LocationPickerScreen />);
  await screen.findByText("ຈຳປາສັກ");
  await fireEvent(screen.getByTestId("location-map"), "press", { nativeEvent: { lngLat: [102.6331, 17.9757] } });
  expect(await screen.findByTestId("suggestion")).toBeOnTheScreen();
  expect(screen.getByTestId("confirm")).toBeDisabled();

  await fireEvent.press(screen.getByTestId("accept"));
  await waitFor(() => expect(screen.queryByTestId("suggestion")).toBeNull());
  // Accepting applied the suggested village; confirm unlocks once villages are known.
  await screen.findByText("ບ້ານທົດສອບ ໜຶ່ງ");
  await waitFor(() => expect(screen.getByTestId("confirm")).toBeEnabled());
  await fireEvent.press(screen.getByTestId("confirm"));
  await screen.findByTestId("confirmed");
  // WP-0142: names and the point with its source, not the raw record.
  expect(screen.getByTestId("confirmed-place")).toHaveTextContent(/^ບ້ານທົດສອບ ໜຶ່ງ, .+, ນະຄອນຫຼວງວຽງຈັນ$/);
  expect(screen.getByTestId("confirmed-point")).toHaveTextContent(`17.975700, 102.633100 · ${t("lo", "ptsrc_MAP")}`);
});

test("GPS outside Laos shows the Lao error message", async () => {
  await render(<LocationPickerScreen />);
  await screen.findByText("ຈຳປາສັກ");
  await fireEvent.press(screen.getByText("ໃຊ້ທີ່ຕັ້ງຂອງຂ້ອຍ"));
  expect(await screen.findByTestId("locate-error")).toHaveTextContent("ຈຸດນີ້ຢູ່ນອກ ສປປ ລາວ.");
});

test("location switched off shows a message instead of waiting (WP-0038)", async () => {
  const Location = jest.requireMock("expo-location");
  Location.getCurrentPositionAsync.mockImplementationOnce(async () => { throw new Error("Location services are disabled"); });
  await render(<LocationPickerScreen />);
  await screen.findByText("ຈຳປາສັກ");
  await fireEvent.press(screen.getByText("ໃຊ້ທີ່ຕັ້ງຂອງຂ້ອຍ"));
  expect(await screen.findByTestId("locate-error")).toHaveTextContent(/^ບໍ່ສາມາດຫາທີ່ຕັ້ງຂອງທ່ານໄດ້/);
});

test("a refused location permission is explained (WP-0038)", async () => {
  const Location = jest.requireMock("expo-location");
  Location.requestForegroundPermissionsAsync.mockImplementationOnce(async () => ({ status: "denied" }));
  await render(<LocationPickerScreen />);
  await screen.findByText("ຈຳປາສັກ");
  await fireEvent.press(screen.getByText("ໃຊ້ທີ່ຕັ້ງຂອງຂ້ອຍ"));
  expect(await screen.findByTestId("locate-error")).toHaveTextContent(/^BizProp\+ ບໍ່ໄດ້ຮັບອະນຸຍາດ/);
});

test("changing province clears the district (cascade)", async () => {
  await render(<LocationPickerScreen />);
  await screen.findByText("ຈຳປາສັກ");
  await fireEvent(screen.getByTestId("province"), "valueChange", VT.id);
  await screen.findByText("Xaysetha (EN)");
  await fireEvent(screen.getByTestId("district"), "valueChange", XS.id);
  await fireEvent(screen.getByTestId("province"), "valueChange", CH.id);
  await waitFor(() => expect(screen.queryByText("Xaysetha (EN)")).toBeNull());
});

// WP-0051: a typed "lat, long" or a pasted Google Maps link becomes a point, like a map tap.
test("typed coordinates are located like a map tap", async () => {
  await render(<LocationPickerScreen />);
  await fireEvent.changeText(screen.getByTestId("maps-link"), "17.975706, 102.633103");
  await fireEvent.press(screen.getByTestId("maps-link-use"));
  expect(await screen.findByTestId("suggestion")).toBeOnTheScreen();
  const calls = (globalThis.fetch as jest.Mock).mock.calls.map(([u]) => (typeof u === "string" ? u : (u as Request).url ?? String(u))).filter((u) => u.includes("/reference/locate"));
  expect(calls.at(-1)).toContain("lat=17.975706");
});

test("a Google Maps link is read by the signed-in reader; other text gets a hint", async () => {
  const resolve = jest.fn(async () => ({ lat: 17.97, lon: 102.63 }));
  await render(<LocationPickerScreen resolveMapsLink={resolve} />);
  await fireEvent.changeText(screen.getByTestId("maps-link"), "Vientiane");
  await fireEvent.press(screen.getByTestId("maps-link-use"));
  expect(await screen.findByTestId("maps-link-error")).toHaveTextContent(/Google Maps/);
  await fireEvent.changeText(screen.getByTestId("maps-link"), "https://maps.app.goo.gl/AbC123");
  await fireEvent.press(screen.getByTestId("maps-link-use"));
  expect(await screen.findByTestId("suggestion")).toBeOnTheScreen();
  expect(resolve).toHaveBeenCalledWith("https://maps.app.goo.gl/AbC123");
});
