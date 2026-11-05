// WP-0038: "Use my location" always ends — a point, or why there is none — and never waits on network location.
import { devicePosition, type LocationApi } from "../src/devicePosition";

const at = (latitude: number, longitude: number) => ({ coords: { latitude, longitude } });
function fake(over: Partial<LocationApi> = {}): LocationApi & { asked: number[] } {
  const asked: number[] = [];
  return {
    asked,
    Accuracy: { High: 4 },
    requestForegroundPermissionsAsync: async () => ({ status: "granted" }),
    getLastKnownPositionAsync: async () => null,
    getCurrentPositionAsync: async ({ accuracy }) => { asked.push(accuracy); return at(17.97571234, 102.63311119); },
    ...over,
  };
}

test("asks for a fresh high-accuracy fix when the phone has none cached", async () => {
  const L = fake();
  expect(await devicePosition(L)).toEqual({ lat: 17.975712, lon: 102.633111 });
  expect(L.asked).toEqual([4]);                                         // High, never Balanced
});

test("uses a recent cached fix at once, without waiting for satellites", async () => {
  const L = fake({ getLastKnownPositionAsync: async () => at(15.1, 105.8) });
  expect(await devicePosition(L)).toEqual({ lat: 15.1, lon: 105.8 });
  expect(L.asked).toEqual([]);
});

test("reports a refused permission", async () => {
  expect(await devicePosition(fake({ requestForegroundPermissionsAsync: async () => ({ status: "denied" }) }))).toBe("LOCATION_DENIED");
});

test("reports no position when location is off", async () => {
  expect(await devicePosition(fake({ getCurrentPositionAsync: async () => { throw new Error("Location services are disabled"); } })))
    .toBe("NO_POSITION");
});

test("stops waiting after the time limit instead of hanging (CI run 42063588416)", async () => {
  const never = fake({ getCurrentPositionAsync: () => new Promise(() => undefined) });
  const t0 = Date.now();
  expect(await devicePosition(never, 150)).toBe("NO_POSITION");
  expect(Date.now() - t0).toBeLessThan(2000);
});

test("a failing cache lookup falls through to a fresh fix", async () => {
  const L = fake({ getLastKnownPositionAsync: async () => { throw new Error("unavailable"); } });
  expect(await devicePosition(L)).toEqual({ lat: 17.975712, lon: 102.633111 });
});
