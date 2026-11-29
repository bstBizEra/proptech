import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// WP-0039: the BFF route must reach the API only through the bounded fetchUpstream, never a bare fetch().
const route = readFileSync(join(__dirname, "../../app/bff/[...path]/route.ts"), "utf8");

describe("BFF route", () => {
  it("calls the API through fetchUpstream and returns its 504/502 as is", () => {
    expect(route).toMatch(/await fetchUpstream\(target,/);
    expect(route.replace(/fetchUpstream\(/g, "")).not.toMatch(/\bfetch\(/);
    expect(route).toMatch(/if \(upstream instanceof NextResponse\) return upstream;/);
  });
});
