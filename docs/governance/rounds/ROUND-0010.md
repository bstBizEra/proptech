# Round 10 — Profiles Slice: Company Profiles (2026-10-28)

**Verdict: ADVANCED** · WP-0013 · RN-0003 · VS-3 started (company-first)

## Delivered

| Layer | What |
| --- | --- |
| Research | **RN-0003**: Enterprise Law (Amended) **No. 74/NA** (2022, in force 30 Mar 2023) gives the 9 enterprise forms plus one "other registered organization" bucket. Identifiers: the enterprise registration certificate / enterprise code, and the **TIN (12 digits)** |
| DB (migration 0004) | `customer.party / person / organization / address / representative_mandate / consent / verification_decision`. Key constraints: composite FKs for party type; **unique normalised registration number**; TIN 12-digit check; the **address hierarchy enforced by composite FKs** (district in province, village in district); one live mandate per person and organization; append-only decisions |
| API | `GET/POST /consents`; `GET/PUT /profile`, `/profile/address`; `POST/GET /organizations`; `GET/PATCH /organizations/{id}`; `PUT …/registered-address`; `GET …/representatives`; admin: `GET /admin/mandates`, `POST /admin/mandates/{id}/decision`, `POST /admin/parties/{id}/verification-level` |
| Web | `/profile` (consent + personal details); `/organizations` (my companies + registration form with Lao enterprise-form labels); `/organizations/[id]` (details, edit, representatives, **registered address through the embedded location picker**); header navigation |

## Rules enforced (and how they are proven)

| Rule | Proof |
| --- | --- |
| Consent before profile (FR-REG-01); wrong version refused | DB test |
| No self-escalation: unknown fields rejected on every edit (FR-PRO-03) | 5 parametrised DB tests |
| Company registration only by an ACTIVE account with a profile; the creator's mandate starts **CLAIMED** | DB + E2E |
| Same registration number in any format is a duplicate. The 409 reveals nothing, and the attempt is audited as a fraud signal | 4 format variants, DB + E2E |
| Concurrent duplicate submissions get a clean 409, not a 500 | Race test |
| Non-members get **404** everywhere (no existence leak) | DB + E2E |
| Representatives list never exposes phone or ID data | DB test |
| Address hierarchy enforced by the database; a district with village data requires a village | DB tests |
| Admin decisions need evidence; append-only; **an admin cannot decide their own mandate or organization**; illegal transitions return 409 | DB tests |
| Registration number and form lock after verification; names stay editable | DB test |

**Mutation testing.** Each control was disabled and its test re-run:

| Control removed | Result |
| --- | --- |
| Membership check | **Test failed** |
| Separation of duties | **Test failed** |
| Duplicate pre-check | **Test failed**. This also revealed the race defect below |

## Verification evidence

| Check | Result |
| --- | --- |
| API pytest, no DB / dedicated PostgreSQL | 84 + 3 skipped / **139 passed** (+24 profiles) |
| Migration 0004 | Upgrade, downgrade to 0003 and re-upgrade; offline render |
| Playwright (real API + PostGIS + Keycloak) | **18/18** (8 location, 7 identity, 3 company). Company spec **re-run green against existing data** |
| Typecheck (4 workspaces), web build | PASS |

### Defects found and fixed in-round

1. **Race on duplicate registration.** Concurrent submissions both passed the pre-check, and the loser got a 500. The insert is now in a savepoint and the unique violation maps to 409, for both create and edit. Regression test added.
2. **Editing an existing profile always failed.** The page sent back read-only fields, which the anti-escalation rule rejected. Found only by re-running E2E with existing data. The form now sends only editable fields.
3. **The consent checkbox gave no feedback until the server answered.** It now updates optimistically and reverts on failure.

## Decisions

- Mandate bootstrap: the creator **claims** authority (status `CLAIMED`). Profile editing is allowed in that state. Institutional actions (asset ownership on behalf of the company, valuations) will require `VERIFIED`, which only an admin can grant, with evidence.
- Enterprise code: validated as non-empty and unique, **not** by pattern, until its official format is confirmed (EF-14). A wrong pattern would block real companies.

## Open external facts (new)

- **EF-13:** legal texts of the Terms and Privacy documents. Versions `DRAFT-2026-10-28` are recorded, so re-consent is automatic when the texts land.
- **EF-14:** official format of the enterprise code, and whether it equals the TIN for new registrations.

## Next action

1. **Admin review console** (web) for CLAIMED mandates, plus a privacy-safe **invite-a-representative** flow.
2. **Mobile** profile and company screens on the same API.
3. **Evidence upload (VS-4)**, so decisions reference stored documents instead of free-text references.
4. Then **E4 assets**, gated on an ACTIVE account and, for company-owned assets, a VERIFIED mandate.
