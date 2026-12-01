# Professional review

When an indicative valuation cannot publish a figure (for example, no price evidence in the zone), the case goes to the valuers' desk. One valuation officer proposes a figure on a cited worksheet. A second one approves or declines it, never the proposer. The customer then sees a reviewed figure, still not a certified appraisal, or the reason for the decline.

## Sub-features

- `rev-queue`: land with no price evidence becomes `REVIEW_REQUIRED`, and the case appears in `queue-valuations` on `/valuer`.
- `rev-propose`: the first reviewer fills `proposal-form` and cites evidence. `proposal-preview` shows the figure, and the proposer sees `waiting-other`, not `decide-proposal`.
- `rev-approve`: a second reviewer approves. The customer's `valuation-review` and `indicative-value` show the reviewed figure with the `disclaimer`.
- `rev-decline`: with the roles swapped, the decline gives the customer the reason and no figure.

## How to get to it (user POV)

- The customer: the asset page, then `valuation-history`, then the valuation page.
- Valuers: header `valuer-link`, then `/valuer`, then the case at `/valuer/cases/<id>` (`review-desk`).

## Driving it with verify.ps1

Preconditions:

- Doctor is READY.
- `valuer.test` and `analyst.test` are valuation officers.

- **Whole feature.** Run `verify.ps1 drive -Spec valuation-review`. Pass: 4 tests pass; the approval screenshot shows the customer's reviewed figure; and `db-rows.txt` lists the `REVIEW_REQUIRED` valuation rows.

## Gotchas

- Maker-checker is enforced by the API. A test that lets one user both propose and approve would be a bug, not a shortcut.
- The spec uses Phouvong (Attapeu), where no price evidence is ever recorded. Recording a market price there by hand would change the outcome. Check the first test's screenshot first.
