import { describe, expect, it } from "vitest";

import { isAdminArea, notificationHref, notificationKey } from "./notifications";

const n = (kind: string, outcome: string, link_type: string | null = null, link_id: string | null = null) =>
  ({ kind, outcome, link_type, link_id }) as never;

describe("notifications", () => {
  it("links only to what the person can open, and refusals to the list they still see", () => {
    expect(notificationHref(n("ASSET_REQUEST_DECIDED", "VERIFIED", "ASSET", "a1"))).toBe("/assets/a1");
    expect(notificationHref(n("ASSET_REQUEST_DECIDED", "REJECTED"))).toBe("/assets/requests");
    expect(notificationHref(n("ASSET_CLAIM_DECIDED", "REJECTED"))).toBe("/assets");
    expect(notificationHref(n("VALUATION_REVIEWED", "DECLINED", "EVALUATION", "e1"))).toBe("/valuations/e1");
    expect(notificationHref(n("MANDATE_DECIDED", "VERIFIED", "ORGANIZATION", "o1"))).toBe("/organizations/o1");
    expect(notificationHref(n("MANDATE_DECIDED", "REVOKED"))).toBe("/organizations");
    expect(notificationHref(n("STAFF_ROLE_DECIDED", "VERIFIED"))).toBe("/account");
    expect(notificationHref(n("STAFF_ROLE_DECIDED", "REVOKED"))).toBe("/account");
    expect(notificationHref(n("CONTACT_RECEIVED", "RECEIVED"))).toBe("/admin/platform#q-contact");
    expect(notificationHref(n("STAFF_ROLE_EXPIRING", "EXPIRING"))).toBe("/account");            // WP-0106: the officer
    expect(notificationHref(n("STAFF_ROLE_EXPIRING", "RENEWAL_DUE"))).toBe("/admin/platform#q-staff");   // administrators renew it
    expect(notificationHref(n("VALUATION_REVIEW_NEEDED", "RECEIVED"))).toBe("/valuer");          // WP-0129: the review desk
    expect(notificationHref(n("VALUATION_PROPOSED", "RECEIVED"))).toBe("/valuer");               // WP-0139: second officer
    expect(notificationHref(n("STAFF_ROLE_PROPOSED", "RECEIVED"))).toBe("/admin/platform#q-staff"); // WP-0139: second admin
    expect(notificationHref(n("POST_RECEIVED", "RECEIVED"))).toBe("/admin/posts");                  // WP-0159
    expect(notificationHref(n("POST_DECIDED", "REJECTED"))).toBe("/my-posts");
    expect(notificationHref(n("PLOT_REQUESTED", "RECEIVED"))).toBe("/my-posts");                    // WP-0161: the owner
    expect(notificationHref(n("PLOT_REQUEST_DECIDED", "VERIFIED"))).toBe("/my-plots");             // the customer
    expect(notificationHref(n("SUBSCRIPTION_REQUESTED", "RECEIVED"))).toBe("/admin/subscriptions"); // WP-0163
    expect(notificationHref(n("SUBSCRIPTION_DECIDED", "VERIFIED"))).toBe("/subscriptions");
  });

  it("maps kind × outcome to a catalog key, unknown pairs to a generic one", () => {
    expect(notificationKey(n("VALUATION_REVIEWED", "ISSUED"))).toBe("ntf_VALUATION_REVIEWED_ISSUED");
    expect(notificationKey(n("ASSET_REQUEST_DECIDED", "ENDED"))).toBe("ntf_OTHER");
    expect(notificationKey(n("STAFF_ROLE_DECIDED", "VERIFIED"))).toBe("ntf_STAFF_ROLE_DECIDED_VERIFIED");
    expect(notificationKey(n("STAFF_ROLE_DECIDED", "REJECTED"))).toBe("ntf_OTHER");
    expect(notificationKey(n("CONTACT_RECEIVED", "RECEIVED"))).toBe("ntf_CONTACT_RECEIVED_RECEIVED");
    expect(notificationKey(n("STAFF_ROLE_EXPIRING", "EXPIRING"))).toBe("ntf_STAFF_ROLE_EXPIRING_EXPIRING");
    expect(notificationKey(n("STAFF_ROLE_EXPIRING", "RENEWAL_DUE"))).toBe("ntf_STAFF_ROLE_EXPIRING_RENEWAL_DUE");
    expect(notificationKey(n("VALUATION_REVIEW_NEEDED", "RECEIVED"))).toBe("ntf_VALUATION_REVIEW_NEEDED_RECEIVED");
  });

  it("tells which links lead into the website-only admin area", () => {
    expect(isAdminArea("/admin/platform#q-contact") && isAdminArea("/admin/platform#q-staff")).toBe(true);
    expect(isAdminArea("/valuer")).toBe(true);                                                  // the mobile app has no desk
    expect(isAdminArea("/my-plots") && isAdminArea("/subscriptions")).toBe(true);
    expect(isAdminArea("/my-posts")).toBe(true);                                                // posts are website-only
    expect(isAdminArea("/account") || isAdminArea("/assets/a1")).toBe(false);
  });
});
