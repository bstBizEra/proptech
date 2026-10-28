# Round 12 — Mobile Profile, Company and Invitation Screens (2026-10-28)

**Verdict: ADVANCED** · WP-0015 · VS-3 on mobile · S-E2-06 DONE

## Delivered

| Layer | What |
| --- | --- |
| Shared client (`@proptech/api-client`) | `createCustomerApi`, which sends the bearer token: consents, profile, companies, representatives, invitations and accept. `errorKey` and `errorKeyOf` are now **shared by web and mobile**, so both clients show the same Lao message for every refusal. `ApiError` keeps the API's reason. 204 responses are handled. Enterprise-form, role and level lists are defined once |
| Mobile screens (Expo Router) | `/profile`: consents, then name/phone/occupation. `/organizations`: list, registration form and a "Have an invitation code?" link. `/organizations/[id]`: details, representatives and invitations (role, validity, code shown once, **OS share sheet**, cancel). `/invitations/accept`. The Account screen links to all three in the account's language |
| Web | Uses the shared `errorKey` and constants. No behaviour change, proven by the full E2E suite |

## Rules enforced on mobile (and how they are proven)

| Rule | Proof | Mutant killed |
| --- | --- | --- |
| Profile fields locked until both consents are accepted | Screen test | ✓ (strengthened in-round, see below) |
| Only editable profile fields are sent (no self-escalation) | Screen test asserts the exact PUT body | ✓ |
| A claimant cannot invite | Screen test | ✓ |
| A cancelled code is removed from view | Screen test | ✓ |
| Non-members see the same not-found screen as for a missing company | Screen test | — |
| Wrong code → generic message; a forgiving-format code joins | Screen test | — |
| Duplicate registration explained in Lao | Screen test | — |

## Verification evidence

| Check | Result |
| --- | --- |
| Mobile jest (screens) | **21 passed** (+9 customer screens) |
| api-client vitest | **36 passed** (+17: customer client and the shared error mapping) |
| Web E2E (real API + PostGIS + Keycloak), after moving `errorKey` | **24/24**, no regression |
| **Live smoke** of the shared client against the real API with Keycloak tokens (temporary, not committed) | Pass. Covered: consents, profile, invitation create/list/cancel, claimant refused (`invitationOnlyVerified`), cancelled code refused (`errInvalidCode`), non-member 404, duplicate (`errDuplicate`) |
| Typecheck (4 workspaces) | Pass |
| Android / iOS bundles (`expo export`) | Pass (1,336 / 1,219 modules) |

### Defect found in-round

The first version of the "fields locked until consent" test passed even with the rule removed, because the empty name also disabled Save. The test now asserts that the input itself is locked, and the mutant fails it.

## Decisions

- **Codes are shared on mobile through the OS share sheet**, not the clipboard. No new native dependency is needed, and handing over a code is a deliberate act chosen by the user. The code is single use, expiring and cancellable, and the result is only CLAIMED.
- **Registered address stays web-only for now.** The mobile location picker is a full screen and not yet an embeddable form. The address is shown read-only on mobile.
- **Admin console stays web-only.** Admin work is desk work.

## Limitations

- Not yet run on a physical device or simulator (TCP-C1 device leg open). Proof is at the screen-test, bundle and live-API level.

## Next action

1. **Evidence upload (VS-4):** decisions and mandates reference stored documents instead of free text.
2. **E4 assets:** register a land-title asset (Sections 01–08), gated on an ACTIVE account and, for company-owned assets, a VERIFIED mandate.
3. Embeddable mobile location picker, so mobile can set the registered address.
