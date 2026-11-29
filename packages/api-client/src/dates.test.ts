import { describe, expect, test } from "vitest";

import { asciiDigits, dateBoxValue, formatDate, formatDateTime, isoToDmy, maskDmy, parseDmy } from "./dates";
import { looksLikeMapsLink, parseLatLon } from "./geo";

describe("dd/mm/yyyy (WP-0051)", () => {
  test("date-only ISO values print as dd/mm/yyyy without a time-zone shift", () => {
    expect(formatDate("2026-03-07")).toBe("07/03/2026");
    expect(formatDate("2026-01-01")).toBe("01/01/2026");
    expect(formatDate(null)).toBe("—");
    expect(formatDate("")).toBe("—");
  });

  test("timestamps print as dd/mm/yyyy HH:mm in local time", () => {
    const local = new Date(2026, 2, 7, 14, 5).toISOString();
    expect(formatDateTime(local)).toBe("07/03/2026 14:05");
    expect(formatDate(local)).toBe("07/03/2026");
    expect(formatDateTime(undefined)).toBe("—");
  });

  test("typed dates parse to ISO, with any separator and Lao digits", () => {
    expect(parseDmy("07/03/2026")).toBe("2026-03-07");
    expect(parseDmy("7/3/2026")).toBe("2026-03-07");
    expect(parseDmy("07-03-2026")).toBe("2026-03-07");
    expect(parseDmy("07.03.2026")).toBe("2026-03-07");
    expect(parseDmy("໐໗/໐໓/໒໐໒໖")).toBe("2026-03-07");
  });

  test("impossible or partial dates are refused", () => {
    expect(parseDmy("31/02/2026")).toBeNull();
    expect(parseDmy("29/02/2025")).toBeNull();
    expect(parseDmy("29/02/2024")).toBe("2024-02-29");
    expect(parseDmy("00/01/2026")).toBeNull();
    expect(parseDmy("12/13/2026")).toBeNull();
    expect(parseDmy("07/03")).toBeNull();
    expect(parseDmy("2026-03-07")).toBeNull();
    expect(parseDmy("")).toBeNull();
  });

  test("ISO round-trips into an input box", () => {
    expect(isoToDmy("2026-03-07")).toBe("07/03/2026");
    expect(isoToDmy("")).toBe("");
    expect(parseDmy(isoToDmy("1999-12-31"))).toBe("1999-12-31");
  });

  test("typing help adds the slashes", () => {
    expect(maskDmy("07")).toBe("07");
    expect(maskDmy("0703")).toBe("07/03");
    expect(maskDmy("07032026")).toBe("07/03/2026");
    expect(maskDmy("070320269")).toBe("07/03/2026");
    expect(maskDmy("7/3/2026")).toBe("7/3/2026");
    expect(maskDmy("07/3/2026")).toBe("07/3/2026");
    // key by key, as an input box sees it: each step feeds the previous masked value plus one digit
    let box = "";
    for (const key of "31022019") box = maskDmy(box + key);
    expect(box).toBe("31/02/2019");
    expect(asciiDigits("໑໒")).toBe("12");
  });
});

describe("what a date box hands its form (WP-0058)", () => {
  test("a real date becomes ISO, an empty box stays empty", () => {
    expect(dateBoxValue("07/03/2026")).toBe("2026-03-07");
    expect(dateBoxValue("  ")).toBe("");
  });
  test("an impossible or unfinished date is passed on as typed, never as blank", () => {
    expect(dateBoxValue("31/02/2019")).toBe("31/02/2019");
    expect(dateBoxValue("07/03")).toBe("07/03");
  });
});

describe("typed coordinates (WP-0051)", () => {
  test("a pasted lat, long pair is read latitude first and rounded to 6 places", () => {
    expect(parseLatLon("17.9757061, 102.6331034")).toEqual({ lat: 17.975706, lon: 102.633103 });
    expect(parseLatLon("17.975706 102.633103")).toEqual({ lat: 17.975706, lon: 102.633103 });
    expect(parseLatLon("(17.97, 102.63)")).toEqual({ lat: 17.97, lon: 102.63 });
    expect(parseLatLon("໑໗.໙໗, ໑໐໒.໖໓")).toEqual({ lat: 17.97, lon: 102.63 });
  });

  test("anything else is refused", () => {
    expect(parseLatLon("102.63")).toBeNull();
    expect(parseLatLon("95, 102")).toBeNull();
    expect(parseLatLon("17.9, 200")).toBeNull();
    expect(parseLatLon("Vientiane")).toBeNull();
  });

  test("Google Maps links are recognised, other links are not", () => {
    expect(looksLikeMapsLink("https://maps.app.goo.gl/AbCdEf")).toBe(true);
    expect(looksLikeMapsLink("https://www.google.com/maps/@17.97,102.63,15z")).toBe(true);
    expect(looksLikeMapsLink("https://maps.google.com/?q=17.97,102.63")).toBe(true);
    expect(looksLikeMapsLink("https://goo.gl/maps/xyz")).toBe(true);
    expect(looksLikeMapsLink("https://example.com/maps/@17,102")).toBe(false);
    expect(looksLikeMapsLink("17.97, 102.63")).toBe(false);
  });
});
