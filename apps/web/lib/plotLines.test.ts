import { expect, test } from "vitest";

import { readPlotLines } from "./plotLines";

test("typed and pasted lines are read, whatever the thousands separator", () => {
  const { plots, unread } = readPlotLines("A-1 400 200000000\nA-2, 1,200, 350,000,000\n\nLot 3\t512.5\t350.000.000\t\r\nA-4 300");
  expect(unread).toEqual([]);
  expect(plots).toEqual([
    { number: "A-1", area_sqm: "400", price: "200000000" }, { number: "A-2", area_sqm: "1200", price: "350000000" },
    { number: "Lot 3", area_sqm: "512.5", price: "350000000" }, { number: "A-4", area_sqm: "300", price: null }]);
});

test("a line that could be misread is named, not guessed", () => {
  const { plots, unread } = readPlotLines("A-1 1.200 5\nA-2\nA-3 0 5\nA-4 400 call me\nA-5 400 cheap\nA-6 400 0");
  expect(plots).toEqual([]);
  expect(unread).toEqual([1, 2, 3, 4, 5, 6]);
});
