/** In-app notifications (WP-0025): where each one leads and which catalog message it shows — shared by web and mobile. */
import type { components } from "./schema";

export type AppNotification = components["schemas"]["Notification"];
export type NotificationInbox = components["schemas"]["Inbox"];

/** Kinds × outcomes the API can produce; anything else falls back to a generic line. */
export const NOTIFICATION_MESSAGES = [
  "ASSET_CLAIM_DECIDED_VERIFIED", "ASSET_CLAIM_DECIDED_REJECTED", "ASSET_CLAIM_DECIDED_ENDED",
  "ASSET_REQUEST_DECIDED_VERIFIED", "ASSET_REQUEST_DECIDED_REJECTED", "ASSET_PARTY_ADDED_VERIFIED",
  "MANDATE_DECIDED_VERIFIED", "MANDATE_DECIDED_REJECTED", "MANDATE_DECIDED_REVOKED",
  "VALUATION_REVIEWED_ISSUED", "VALUATION_REVIEWED_DECLINED",
  "STAFF_ROLE_DECIDED_VERIFIED", "STAFF_ROLE_DECIDED_REVOKED", "CONTACT_RECEIVED_RECEIVED",
  "STAFF_ROLE_EXPIRING_EXPIRING", "STAFF_ROLE_EXPIRING_RENEWAL_DUE", "VALUATION_REVIEW_NEEDED_RECEIVED",
  "VALUATION_PROPOSED_RECEIVED", "STAFF_ROLE_PROPOSED_RECEIVED",
  "POST_RECEIVED_RECEIVED", "POST_DECIDED_VERIFIED", "POST_DECIDED_REJECTED",
  "PLOT_REQUESTED_RECEIVED", "PLOT_REQUESTED_ENDED", "PLOT_REQUEST_DECIDED_VERIFIED", "PLOT_REQUEST_DECIDED_REJECTED",
  "SUBSCRIPTION_REQUESTED_RECEIVED", "SUBSCRIPTION_DECIDED_VERIFIED", "SUBSCRIPTION_DECIDED_REJECTED",
] as const;
export type NotificationMessageKey = `ntf_${(typeof NOTIFICATION_MESSAGES)[number]}` | "ntf_OTHER";

export function notificationKey(n: Pick<AppNotification, "kind" | "outcome">): NotificationMessageKey {
  const code = `${n.kind}_${n.outcome}`;
  return (NOTIFICATION_MESSAGES as readonly string[]).includes(code) ? (`ntf_${code}` as NotificationMessageKey) : "ntf_OTHER";
}

/** The admin area's contact inbox. It exists on the web only; the mobile app stays on its notification list. */
export const ADMIN_INBOX = "/admin/platform#q-contact";
/** The admin area's staff roles section (WP-0106), also web only. */
export const ADMIN_STAFF = "/admin/platform#q-staff";

/** The valuation review desk (WP-0129), web only like the admin area. */
export const VALUER_CASES = "/valuer";

/** Property posts (WP-0159) are on the website only for now: the author's own list, and the approval desk. */
export const MY_POSTS = "/my-posts";
export const ADMIN_POSTS = "/admin/posts";
/** Plots a customer asked for in a land project (WP-0161). */
export const MY_PLOTS = "/my-plots";
/** Service plans (WP-0163): the person's own page, and the desk that starts a paid request. */
export const SUBSCRIPTIONS = "/subscriptions";
export const ADMIN_SUBSCRIPTIONS = "/admin/subscriptions";

/** Links into the website-only areas (admin, valuer desks, posts): the mobile app stays on its notification list. */
export function isAdminArea(href: string): boolean {
  return ["/admin", "/valuer", MY_POSTS, MY_PLOTS, SUBSCRIPTIONS].some((area) => href.startsWith(area));
}

/** Same paths on web and mobile. Without a link (a refusal), go to the list the person can still see. */
export function notificationHref(n: Pick<AppNotification, "kind" | "link_type" | "link_id"> & { outcome?: string }): string {
  if (n.link_id && n.link_type === "ASSET") return `/assets/${n.link_id}`;
  if (n.link_id && n.link_type === "EVALUATION") return `/valuations/${n.link_id}`;
  if (n.link_id && n.link_type === "ORGANIZATION") return `/organizations/${n.link_id}`;
  if (n.kind === "ASSET_REQUEST_DECIDED") return "/assets/requests";
  if (n.kind === "MANDATE_DECIDED") return "/organizations";
  if (n.kind === "STAFF_ROLE_DECIDED") return "/account";       // shows the desks the person can now open (web and mobile)
  if (n.kind === "CONTACT_RECEIVED") return ADMIN_INBOX;        // web only: the mobile app has no admin area (WP-0057)
  // WP-0106: the officer checks their role on the account page; administrators renew it in the admin area.
  if (n.kind === "STAFF_ROLE_EXPIRING") return n.outcome === "RENEWAL_DUE" ? ADMIN_STAFF : "/account";
  if (n.kind === "VALUATION_REVIEW_NEEDED") return VALUER_CASES;  // WP-0129: the case waits on the review desk
  if (n.kind === "VALUATION_PROPOSED") return VALUER_CASES;       // WP-0139: a second officer decides it there
  if (n.kind === "STAFF_ROLE_PROPOSED") return ADMIN_STAFF;       // WP-0139: a second administrator approves it there
  if (n.kind === "POST_RECEIVED") return ADMIN_POSTS;             // WP-0159
  if (n.kind === "POST_DECIDED" || n.kind === "PLOT_REQUESTED") return MY_POSTS;   // WP-0161: the project's owner answers there
  if (n.kind === "PLOT_REQUEST_DECIDED") return MY_PLOTS;
  if (n.kind === "SUBSCRIPTION_REQUESTED") return ADMIN_SUBSCRIPTIONS;   // WP-0163
  if (n.kind === "SUBSCRIPTION_DECIDED") return SUBSCRIPTIONS;
  return "/assets";
}
