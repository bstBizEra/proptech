import { afterEach, describe, expect, it } from "vitest";

import { logged } from "./requestLog";

// WP-0043: BFF request lines in the API log's format, so unfinished_requests.py can read both logs.
afterEach(() => { delete process.env.PROPTECH_REQUEST_LOG; });

describe("BFF request log", () => {
  it("writes nothing unless PROPTECH_REQUEST_LOG=1", async () => {
    const lines: string[] = [];
    await logged("GET", "/bff/me", async () => ({ status: 200 }), (l) => lines.push(l));
    expect(lines).toEqual([]);
  });

  it("writes a start and an end line with status, total and the token step's time", async () => {
    process.env.PROPTECH_REQUEST_LOG = "1";
    const lines: string[] = [];
    await logged("GET", "/bff/admin/titles/t1", async (timing) => { timing.authMs = 7; return { status: 200 }; },
      (l) => lines.push(l));
    expect(lines[0]).toMatch(/^bff req (\d+) start GET \/bff\/admin\/titles\/t1 at=\d+$/);
    expect(lines[1]).toMatch(/^bff req (\d+) end 200 GET \/bff\/admin\/titles\/t1 \d+ms auth=7ms at=\d+$/);
    expect(lines[0].split(" ")[2]).toBe(lines[1].split(" ")[2]);                   // same request id
  });

  it("still writes the end line, as ERR, when the handler throws", async () => {
    process.env.PROPTECH_REQUEST_LOG = "1";
    const lines: string[] = [];
    await expect(logged("POST", "/bff/x", async () => { throw new Error("boom"); }, (l) => lines.push(l))).rejects.toThrow("boom");
    expect(lines[1]).toMatch(/^bff req \d+ end ERR POST \/bff\/x \d+ms auth=-ms at=\d+$/);
  });
});
