# Round 15 — Admin Review UI for Asset Claims (2026-10-28)

**Verdict: ADVANCED** · WP-0018 · S-E4-03 and S-E5-05 complete (API + reviewer surface)

## Delivered

| Part | What |
| --- | --- |
| Queue | `/admin` → **Asset claims awaiting verification**. Each claim shows: the asset code and type, the claimant and role, the deed number and titleholder, a ⚠ badge with the **worst duplicate class**, and the number of location warnings |
| Deed review | The deed as captured (number, barcode, issue, authority, right, plot, area, named parties), consistency warnings, and **duplicates**: class, the other deed's number and asset code, and the matched fields in Lao. Also shown: the **state of each of the nine sections**, the case file (deed images, open via a 60 s URL), and a **per-section decision** (section + new status + cited document or reference + reason). The state and history update in place, so sections can be reviewed one after another |
| Claim decision | Verify / Reject on the claim's case file. **For ownership roles, Verify stays disabled until a stored document is cited.** The API enforces the same rule (WP-0017) |
| Refactor | `ReviewPanel` now lives in its own component. Mandate, company, deed-section and claim reviews share it. It reports how many documents are cited, and clears itself and reloads history after a recorded decision |

## Verification evidence

| Check | Result |
| --- | --- |
| Playwright (real Keycloak + API + PostGIS + S3 + ClamAV) | **37/37**, including 5 new: two customers register deeds sharing a barcode → the reviewer sees EXACT_MATCH with the other asset code and "barcode", opens the deed image, verifies TITLEHOLDER citing it (history `TITLEHOLDER:UNVERIFIED → TITLEHOLDER:VERIFIED`), finds Verify **disabled with only a typed reference** and enabled after citing the image, verifies → the claim leaves the queue; the second claim is rejected on a written reason; the owner sees VERIFIED and **no correct-deed button** (locked); the rejected claimant gets 404; a non-admin sees the admin-only notice and the API returns 403 |
| Existing admin journeys (mandates, companies, invitations, documents) | Pass, after the ReviewPanel refactor |
| Typecheck; unit tests | Pass; api-client 46 (+1 error mapping), i18n 3, web 14, mobile 21 |
| Live check (dev data) | The review screen flagged two **PROBABLE_DUPLICATE** matches against earlier deeds with the same plot and a near-identical area in Khong. The fingerprint works on real accumulated data, not only fixtures |

No new authorization rule was added. The UI gate is a convenience; the API rules were mutation-tested in Round 14 and are not repeated here.

## Next action

1. **Claim-an-existing-asset path:** co-owners and lenders whose deed is already registered request linking, and a reviewer approves it from this queue.
2. **Mobile asset screens.**
3. **VS-2 valuation** on verified assets.
