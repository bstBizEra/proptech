/**
 * CI evidence for the intermittent web stall (WP-0043): one line when a BFF request starts and one when it ends,
 * in the API request log's format, so .github/scripts/unfinished_requests.py can list BFF requests that never
 * finished or were slow. The end line adds how long the session/token step took (auth=, a Keycloak refresh happens
 * there). Path only - never the query, cookies, token or body. Off unless PROPTECH_REQUEST_LOG=1 (CI turns it on).
 */
export const requestLogOn = () => process.env.PROPTECH_REQUEST_LOG === "1";

let next = 0;

export interface BffTiming { authMs?: number }

export async function logged<T extends { status: number }>(
  method: string, path: string, handle: (timing: BffTiming) => Promise<T>, log: (line: string) => void = console.log,
): Promise<T> {
  if (!requestLogOn()) return handle({});
  const id = ++next;
  const t0 = Date.now();
  const timing: BffTiming = {};
  log(`bff req ${id} start ${method} ${path} at=${t0}`);   // at=: epoch ms, to line up with the browser timeline (WP-0134)
  let status = "ERR";
  try {
    const res = await handle(timing);
    status = String(res.status);
    return res;
  } finally {
    log(`bff req ${id} end ${status} ${method} ${path} ${Date.now() - t0}ms auth=${timing.authMs ?? "-"}ms at=${Date.now()}`);
  }
}
