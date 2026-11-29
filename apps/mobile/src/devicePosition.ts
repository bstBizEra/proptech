import type { Point, PositionFailure } from "@proptech/api-client";

/** The part of expo-location this needs; injected so it can be tested without a device. */
export interface LocationApi {
  requestForegroundPermissionsAsync(): Promise<{ status: string }>;
  getLastKnownPositionAsync(options?: { maxAge?: number; requiredAccuracy?: number }): Promise<{ coords: { latitude: number; longitude: number } } | null>;
  getCurrentPositionAsync(options: { accuracy: number }): Promise<{ coords: { latitude: number; longitude: number } }>;
  Accuracy: { High: number };
}

const point = (c: { latitude: number; longitude: number }): Point =>
  ({ lat: Number(c.latitude.toFixed(6)), lon: Number(c.longitude.toFixed(6)) });

/**
 * The phone's position for "Use my location" (WP-0038). It always ends: a point, or why there is none.
 * - Permission refused → LOCATION_DENIED.
 * - A recent fix the phone already has (≤ 2 min, ≤ 200 m) is used at once.
 * - Otherwise a fresh high-accuracy fix, at most `timeoutMs`. "Balanced" accuracy asks for network
 *   location, which on a phone with weak mobile data in rural Laos (or an emulator with only GPS)
 *   may never answer; satellites work anywhere outdoors. No fix in time, or location off → NO_POSITION.
 */
export async function devicePosition(L: LocationApi, timeoutMs = 20_000): Promise<Point | PositionFailure> {
  try {
    if ((await L.requestForegroundPermissionsAsync()).status !== "granted") return "LOCATION_DENIED";
  } catch {
    return "LOCATION_DENIED";
  }
  try {
    const last = await L.getLastKnownPositionAsync({ maxAge: 120_000, requiredAccuracy: 200 });
    if (last) return point(last.coords);
  } catch { /* no cached fix: ask for a fresh one */ }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const fresh = await Promise.race([
      L.getCurrentPositionAsync({ accuracy: L.Accuracy.High }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), timeoutMs); }),
    ]);
    return point(fresh.coords);
  } catch {
    return "NO_POSITION";
  } finally {
    if (timer) clearTimeout(timer);
  }
}
