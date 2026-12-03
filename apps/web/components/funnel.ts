/** WP-0132 (experience map fix H): add one to an anonymous daily count. The request has no body, no cookie
 *  and no identifier; it is skipped when the browser asks not to be tracked. Failures are ignored. */
export type FunnelStep = "LANDING_VIEW" | "REGISTER_START";

export function countStep(step: FunnelStep): void {
  if (typeof navigator === "undefined") return;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl || nav.doNotTrack === "1") return;
  try { nav.sendBeacon?.(`/api/v1/funnel/${step}`); } catch { /* counting never blocks the page */ }
}
