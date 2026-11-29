import { asciiDigits } from "./dates";
import type { Point } from "./picker";

/**
 * Coordinates a person typed or pasted (WP-0051): "17.975706, 102.633103", "17.975706 102.633103",
 * Lao digits allowed. Latitude first, as Google Maps copies them. Returns null when it is not a pair
 * of decimal degrees in range; whether the point is in Laos is the API's call (/reference/locate).
 */
export function parseLatLon(text: string): Point | null {
  const m = /^\s*\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?\s*$/.exec(asciiDigits(text));
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) };
}

/** True when the text looks like a Google Maps link (full or short); the API reads the coordinates. */
export function looksLikeMapsLink(text: string): boolean {
  return /^\s*https?:\/\/(?:www\.|maps\.)?(?:google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(text);
}
