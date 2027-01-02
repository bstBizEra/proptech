# ADR-0005 — Subscriptions: plans are data, payment stays outside BizProp+

**Status:** PROPOSED. The operator asked for subscriptions to different services on 2027-01-02; plans, prices and the
way to pay are still theirs. Their merge of the pull request accepts this record.
**Date:** 2027-01-02 · **WP:** WP-0163, WP-0165 · **Deviates from:** ADR-0002 decision 1 ("no … entitlements … are built now")
for one thing: a person's own subscription to a service. Workspaces, memberships and `tenant_id` stay deferred.

## Context

The operator wants users to subscribe to different services. Nothing decides yet what a service costs, who pays, or how
(charter EF-07, PRODUCT.md open decisions). There is no payment provider contract.

## Decision

1. **A plan is a record, not code.** An administrator writes its name, the services it opens, its price, its length in
   months and how to pay. Four services can be sold: valuations, property posts, land projects, land prices.
2. **A service needs a subscription only while an open plan sells it.** With no open plan, everything works as today.
   Closing the last plan that sells a service opens that service to everyone again.
3. **A plan is never edited.** A new price is a new plan; people who subscribed keep what they agreed to until it ends.
4. **BizProp+ takes no money.** A person asks for a plan, gets a payment code, and pays the way the plan says. An
   administrator finds the payment and starts the subscription, never their own.
5. **Nothing a person already has is taken away.** The check stands before a new valuation, a new or changed post, new
   plots and the price map. Assets, finished valuations and published posts stay readable when a subscription ends.
6. **A plan may begin with 7 or 14 free days** (WP-0165; the operator on 2027-01-02: "Free for trial as 07 or 14 days,
   then paid account subscription"). The person starts the trial alone, once, and only if they never had any of the
   plan's services. Nothing is charged when it ends: the services close until they pay. Paying early keeps the free days.

## Alternatives

- **An online payment provider now.** Needs a contract, an account and the operator's choice. It can later start a
  subscription in the administrator's place.
- **Fixed plans in code.** Would decide prices for the operator, and every change would need a release.
- **Recurring payments.** Nothing renews by itself: a person asks again, and the new period follows the running one.

## Consequences

- A subscription belongs to one person's account, not to a company.
- Selling indicative valuations waits for the same legal check as offering them (charter EF-02).
- A refund, a tax invoice and a reminder before the end are not built.
- Mobile app stores have their own rules on paid services. They need a check before a paid app release.
