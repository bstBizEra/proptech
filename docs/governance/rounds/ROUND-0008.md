# Round 8 — Location Picker PoC on Web and Mobile (2026-10-28)

**Verdict: ADVANCED** · WP-0011 · TCP-C1 partially met (device run open)

## Trigger

Operator: "start the location picker PoC on web and mobile".

## Work executed

| Layer | Delivered |
| --- | --- |
| API | `GET /api/v1/reference/boundaries` (one FeatureCollection per map layer). `uvicorn` added. **OpenAPI 3.1 contract exported** to `contracts/openapi/openapi.json`, with a drift test |
| Monorepo | pnpm workspace with hoisted linker (Expo/Metro), exact versions, `auto-install-peers=false` |
| `packages/api-client` | Types generated from the contract (`openapi-typescript`), typed client (`openapi-fetch`) that maps HTTP failures to UI-actionable codes, and the **shared picker state machine** |
| `packages/i18n` | Lao-first catalogs, plus a name fallback that marks English-only names "(EN)" |
| `apps/web` | Next.js picker: cascading selects, village type-ahead, **MapLibre map pick**, GPS, suggestion card, confirm. Map-first layout on phones. `/api/v1` proxied (no CORS). No third-party tiles by default |
| `apps/mobile` | Expo Router screen with the same flow: native pickers, MapLibre RN `Map`/`Camera`/`GeoJSONSource`/`Layer`, `expo-location`. Location permission string explains the purpose |
| CI | New jobs: `clients` (frozen install, contract drift, typecheck, vitest + jest, web build, Android/iOS bundles) and `web-e2e` (PostGIS + API + web + Playwright) |

## Behaviour proven (same rules on both platforms, one implementation)

1. Changing a parent clears its children.
2. A map or GPS point produces a **suggestion**. The user's selection changes only on *Use this location*.
3. Confirm is locked while a suggestion is pending. A village is required unless the district has no village data; that case is recorded as `NO_VILLAGE_DATA`.
4. Points outside Laos produce the Lao message "ຈຸດນີ້ຢູ່ນອກ ສປປ ລາວ.". Stale responses from an earlier tap are ignored.

## Verification evidence

| Check | Result |
| --- | --- |
| API pytest (no DB / dedicated PostGIS DB) | 62 passed + DB module skipped / **81 passed** |
| `packages/*` vitest | **16 passed**: api-client 14 (picker reducer + client HTTP→failure mapping), i18n 2 |
| Mobile jest (real screen, native views stubbed, fake fetch) | **4/4** |
| Playwright on prod build + real API + PostGIS 17/3.6 | **8/8** (4 journeys × desktop and Pixel 7) |
| Typecheck (4 workspaces), web `next build`, `expo export` Android + iOS | PASS (Hermes bundles 2.8 MB / 2.6 MB; shared-code strings verified present) |
| OpenAPI → TS drift after regeneration | No diff |
| Visual | `docs/design/screens/location-picker-web-{desktop,mobile}.png`. Lao shaping is correct in Chromium |

### Defects found and fixed during the round (the purpose of a PoC)

1. **MapLibre 6 worker not emitted by the Next.js bundler.** The map never loaded in production builds. Fixed with a build-time worker copy and `setWorkerUrl`.
2. **Phone layout put the map below the form.** Tapping the map required a long scroll. Now map-first, and the suggestion scrolls into view.
3. **Village dropdown had an empty label** (WCAG). It now has a visually hidden label on web and mobile.
4. **pnpm auto-installed RN 0.88 peers next to RN 0.86.** Disabled, and peers pinned.
5. **DB tests depended on an empty database** but were run against the dev DB. The requirement is now documented, and a dedicated test DB is used. CI already isolates jobs.

## Decisions

- **Expo SDK 57**, not 58. SDK 58's module map pins `react-native 0.88.0-rc.4`, a release candidate. Revisit once SDK 58 ships stable RN.
- Optional peers `react-native-gesture-handler` / `react-native-reanimated` of Expo Router are not installed: drawer navigation is unused. Add them when a drawer or animation is needed.

## Limitations (honest)

- The native app has **not run on a device or simulator**. This environment has no Android emulator or macOS. Native MapLibre rendering, GPS on hardware and native Lao shaping are therefore unproven. That is the open half of TCP-C1/C3.
- The village dropdown shows only synthetic test villages locally. Real village data is still blocked on EF-12.
- Lao UI strings need a native-speaker review.

## Measurement

| Metric | Before | After |
| --- | --- | --- |
| Client platforms with a working location flow | 0 | web (desktop and mobile web) + mobile (bundled, screen-tested) |
| Tests | 81 (API) | 81 API + 16 shared + 4 mobile + 8 E2E = **109** |
| CI jobs | 2 | 4 |
| Shared vs duplicated picker logic | — | 1 implementation, 2 consumers |

## Next action

1. **Device leg of TCP-C1** on an Android emulator and an iOS simulator: `pnpm --filter @proptech/mobile android|ios` with `EXPO_PUBLIC_API_URL` set. CI option: an EAS build or a macOS runner. This needs the operator's EAS/Apple accounts, or a self-hosted runner.
2. **WP-0006 C-2 identity leg:** OIDC + PKCE on web and mobile, so the confirmed location can be saved to a profile or asset (VS-3).
3. **VS-1:** title-capture tables referencing `reference.admin_village`.
