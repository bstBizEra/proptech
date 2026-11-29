# Round 31 — Staff Role Notifications (2026-11-01)

**Verdict: ADVANCED** · WP-0034 · FR-NTF-01 extended (staff roles) · CI verification **BLOCKED_BY_DEPENDENCY** (GitHub Actions still not starting workflows)

Operator directive: "start the staff role notifications".

## Constraint

Staff role grants (WP-0031) took effect silently:
- a new valuation officer did not know the desk was open to them;
- a removed officer found out only when the desk refused them.

## Design decisions

| Decision | Why | Rejected alternative |
| --- | --- | --- |
| Notify on **approval** (VERIFIED) and **removal** (REVOKED) | These two change what the person can do | Notify on every transition |
| **No notice** on a proposal or a rejected proposal | The person was never told of the proposal; a refusal they did not ask for only discloses internal staffing deliberations | Tell them "not approved" |
| Codes only, **no link**; clients lead to `/account` | Same privacy rule as WP-0025 (no administrator reasons). `/account` exists on web and mobile; the valuer desk is web only | Link to `/valuer`: breaks on mobile |
| Written in the decision's own transaction | No role without its notice, and no notice without the role | Async event after commit |
| Downgrade **refuses** while such rows exist | Notifications are permanent (append-only trigger), so the old constraint cannot come back over them | Silently drop or invalidate the constraint |

## Delivered

| Piece | What it does |
| --- | --- |
| Migration **0015** | Adds `STAFF_ROLE_DECIDED` to the notification kinds. Downgrade guard checked on a scratch copy of the test database: it refuses with a message and the database stays at 0015 |
| API | `decide` (APPROVE) and `revoke` write the notification for the person granted. The inbox enum gains the kind (OpenAPI additive) |
| Clients | <ul><li>Shared message keys and `/account` destination (api-client).</li><li>Lao and English messages: "ທ່ານເປັນເຈົ້າໜ້າທີ່ປະເມີນມູນຄ່າແລ້ວ. ໂຕະປະເມີນມູນຄ່າຢູ່ໃນເວັບໄຊ PropTech." / "You are now a valuation officer. The valuation desk is on the PropTech website."</li><li>Removal: "ບົດບາດເຈົ້າໜ້າທີ່ປະເມີນມູນຄ່າຂອງທ່ານຖືກຖອນແລ້ວ…"</li></ul>Push (when activated) uses the generic "You have an update", unchanged |

## Verification evidence

| Check | Result |
| --- | --- |
| DB tests (`test_staff_grants_db.py` +4) | <ul><li>Grant and removal are told; administrators are not told; no reasons in the payload; subject is the grant.</li><li>A rejected proposal is not announced.</li><li>A maker-checker refusal notifies no one.</li><li>A notification failure rolls the grant back.</li></ul> |
| Mutants | **5/5** killed: approval notice removed, removal notice removed, rejection notified, wrong recipient (proposer), wrong subject |
| API suite | **515** pass |
| Clients | api-client 85 (new key and route cases), i18n 3, mobile 69, typecheck web/mobile |
| Web E2E (real Keycloak) | **70/70**. `staff-roles.spec.ts` now checks that the candidate's inbox shows the grant notice in Lao, without the reason, leading to `/account`, and then the removal notice |
| CI | Not run: Actions is still not starting workflows |

## Risks and open items

| Class | Item | Release condition |
| --- | --- | --- |
| Language | New Lao messages unreviewed | TCP-C3 |
| Platform | CI cannot run | Account owner clears the Actions block; then close WP-0027 to WP-0034 |
| External | Push delivery off | EAS credentials (WP-0026) |

## Reusable learning

- **A notification destination must exist on every client that renders it.** The shared `notificationHref` serves web and mobile, so a web-only route is a broken tap on the phone. Pick a route both have.
- **Decide the silence cases explicitly.** "Who is *not* told" (proposal, rejection, administrators) is a product rule. Tests pin it like any other.

## Next action

1. When Actions runs again: verify and close WP-0027 to WP-0034.
2. Next build candidates with no external dependency:
   - an admin view of rejected and retired villages;
   - a mobile notice for valuation officers that the desk is web-only.
